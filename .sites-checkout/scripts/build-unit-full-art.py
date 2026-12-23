"""Build exact, full-resolution dossier art from Orphen's indexed art archive."""
import csv
import io
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

from PIL import Image

ROOT = Path("worker")
APPROVED = {"un-lw-p-mont-10", "un-lw-p-strn-10"}
MIN_MAJOR_AXIS = 1024


def encode(task):
    archive_name, path = task
    with ZipFile(archive_name) as archive, archive.open(path) as entry, Image.open(entry) as image:
        if image.format != "WEBP" or max(image.size) < MIN_MAJOR_AXIS:
            return None
        rgba = image.convert("RGBA")
        if rgba.getchannel("A").getbbox() is None:
            return None
        buffer = io.BytesIO()
        rgba.save(buffer, format="AVIF", quality=41, subsampling="4:4:4", speed=6, max_threads=1)
        return image.size, buffer.getvalue()


def main(archive_name):
    roster = json.loads((ROOT / "roster.json").read_text())
    visuals = json.loads((ROOT / "visuals.json").read_text())
    manifest = {}
    matches = {}
    with ZipFile(archive_name) as archive, archive.open("index.csv") as index:
        rows = {}
        for row in csv.DictReader(io.TextIOWrapper(index, encoding="utf-8-sig")):
            if row["kind"] != "unit":
                continue
            if row["iname"] in rows:
                raise ValueError("Duplicate unit record: " + row["iname"])
            rows[row["iname"]] = row
    for page in roster:
        slug = page["slug"]
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
            raise ValueError("Unexpected unit slug: " + slug)
        row = rows.get(slug.upper().replace("-", "_"))
        if not row:
            continue
        picture = row["picture_id"]
        if slug in APPROVED:
            asset = visuals[slug]["fullArt"]
            with Image.open(ROOT / "art" / asset) as image:
                if max(image.size) < MIN_MAJOR_AXIS:
                    raise ValueError("Approved illustration is too small: " + slug)
                manifest[slug] = dict(asset=asset, pictureId=picture, width=image.width,
                                      height=image.height, source="approved-custom")
            continue
        paths = [PurePosixPath(p) for p in row["files"].split()]
        exact = [p for p in paths if len(p.parts) == 6 and
                 p.parts[0] == "unit" and p.parts[2] == "unit" and
                 p.parts[4] == "icon" and p.name == picture + ".webp"]
        primary = [p for p in exact if p.parts[1] in {"lapis", "collabo"}]
        candidates = primary or exact
        direct = [p for p in candidates if p.parts[3] == picture]
        candidates = direct or candidates
        if len(candidates) > 1:
            raise ValueError(f"Ambiguous illustration for {slug}: {candidates}")
        if candidates:
            matches.setdefault(str(candidates[0]), []).append((slug, picture))
    total = 0
    produced = 0
    with ProcessPoolExecutor(max_workers=6) as pool:
        for path, encoded in zip(matches, pool.map(encode, ((archive_name, p) for p in matches))):
            if not encoded:
                continue
            (width, height), payload = encoded
            asset = "unit-full-" + matches[path][0][0] + ".avif"
            (ROOT / "art" / asset).write_bytes(payload)
            for slug, picture in matches[path]:
                manifest[slug] = dict(asset=asset, pictureId=picture, width=width, height=height,
                                      source="verified-archive", archivePath=path)
            produced += 1
            total += len(payload)
    (ROOT / "unit-full-art.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
    print(f"{len(manifest)}/{len(roster)} exact unit art mappings, {produced} new art assets, {total:,} bytes.")


if __name__ == "__main__":
    main(sys.argv[1])
