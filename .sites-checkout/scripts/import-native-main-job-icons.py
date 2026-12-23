"""Import original game job icons by Job.mdl, without a group-icon fallback."""
from collections import defaultdict
import gzip
import io
import json
from pathlib import Path
import re
import sys
from zipfile import ZipFile
from PIL import Image

tables_path, art_path = sys.argv[1:3]
worker = Path("worker")
units = json.loads(gzip.decompress((worker/"api-data/units.json.gz").read_bytes()))
main_jobs = {u["jobs"][0]["id"] for u in units.values() if u.get("jobs")}
with ZipFile(tables_path) as table:
    job_records = {r["iname"]: r for r in json.loads(table.read("tables/Job.json"))}
mapped = {}
with ZipFile(art_path) as art:
    by_model = defaultdict(list)
    for n in art.namelist():
        match = re.fullmatch(r"unit/[^/]+/job/([a-z0-9_]+)/icon/\1\.webp", n, re.I)
        if match:
            by_model[match[1].lower()].append(n)
    for jid in sorted(main_jobs):
        model = str(job_records.get(jid, {}).get("mdl", "")).lower()
        paths = by_model[model]
        if not paths:
            continue
        blobs = {art.read(n) for n in paths}
        if len(blobs) != 1:
            print("Conflicting source asset, skipped:", jid, model)
            continue
        name = "native-job-" + model.replace("_", "-") + ".webp"
        im = Image.open(io.BytesIO(blobs.pop())).convert("RGBA")
        im.thumbnail((32, 32), Image.Resampling.LANCZOS)
        im.save(worker/"art"/name, "WEBP", lossless=True)
        mapped[jid] = name
(worker/"native-main-job-art.json").write_text(json.dumps(mapped, indent=2, sort_keys=True)+"\n")
print("Mapped", len(mapped), "of", len(main_jobs), "main job records;",
      len(set(mapped.values())), "distinct game icons")
