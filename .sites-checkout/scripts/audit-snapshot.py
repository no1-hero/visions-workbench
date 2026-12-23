"""Check the bundled reference snapshot and optionally fingerprint an original archive."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "worker"

def read_snapshot(name):
    with gzip.open(ROOT / "api-data" / f"{name}.json.gz", "rt", encoding="utf-8") as stream:
        return json.load(stream)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, nargs="?")
    args = parser.parse_args()
    tables = {name: read_snapshot(name) for name in (
        "units", "unit-pages", "abilities", "effects", "equipment", "vision-cards"
    )}
    units, abilities, effects = (tables[name] for name in ("units", "abilities", "effects"))
    curated = json.loads((ROOT / "unit-profiles.json").read_text(encoding="utf-8"))
    counts = Counter()
    for name, table in tables.items():
        if name in ("unit-pages", "effects"):
            continue
        for key, row in table.items():
            if row["id"] != key:
                raise ValueError(f"{name}: mismatched ID for {key}")
            if not row.get("name") or row["name"] == key:
                counts[f"{name}: records without localized names"] += 1

    for key, unit in units.items():
        slug = key.lower().replace("_", "-")
        if slug not in curated and slug not in tables["unit-pages"]:
            raise ValueError(f"Missing unit page for {key}")
        counts["unit ability resolution flags"] += len(unit["resolutionFlags"])
        counts["units without stat tiers"] += not unit["statsByTier"]
        counts["units without mapped jobs"] += not unit["jobs"]
        for skill in unit["resolvedAbilityIds"].values():
            if skill not in abilities:
                counts["missing resolved unit ability references"] += 1

    for ability in abilities.values():
        for keys in ability["effectIds"].values():
            counts["missing effect references"] += sum(key not in effects for key in keys)

    for kind in ("equipment", "vision-cards"):
        for item in tables[kind].values():
            counts[f"{kind}: records without stat tiers"] += not item["data"].get("status")
            counts[f"{kind}: missing ability references"] += sum(key not in abilities for key in item["abilityIds"])

    print(json.dumps({"coverage": {name: len(table) for name, table in tables.items()}, "findings": counts}, indent=2))
    if args.archive:
        digest = hashlib.sha256()
        with args.archive.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
        expected = json.loads((ROOT / "api-source.json").read_text(encoding="utf-8"))["sourceSha256"]
        if digest.hexdigest() != expected:
            parser.exit(1, f"Archive fingerprint differs from bundled snapshot: {digest.hexdigest()} (expected {expected})\n")
        print(f"Archive fingerprint verified: {expected}")

if __name__ == "__main__":
    main()
