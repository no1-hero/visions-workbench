"""Project the equipped job indices for resolved subjob abilities from UnitAbilityBoard."""
import gzip
import json
import sys
from pathlib import Path
from zipfile import ZipFile

with ZipFile(sys.argv[1]) as archive:
    boards = {row["iname"]: row["panels"] for row in json.loads(archive.read("tables/UnitAbilityBoard.json"))}
root = Path("worker/api-data")
units, skills = (json.loads(gzip.decompress((root / f"{key}.json.gz").read_bytes())) for key in ("units", "abilities"))
result = {}
for uid, unit in units.items():
    sources = {}
    for panel in boards.get(uid, []):
        base, job = panel.get("value"), panel.get("get_job")
        if not isinstance(base, str) or not isinstance(job, int) or not 1 <= job <= len(unit["jobs"]):
            continue
        skill = unit["resolvedAbilityIds"].get(base)
        if skills.get(skill, {}).get("data", {}).get("slot") == 2:
            sources.setdefault(skill, set()).add(job)
    if sources:
        result[uid] = {skill: sorted(jobs) for skill, jobs in sorted(sources.items())}
(root / "subjob-sources.json.gz").write_bytes(gzip.compress(json.dumps(result, separators=(",", ":"), sort_keys=True).encode(), mtime=0))
print(f"{sum(len(m) for m in result.values())} resolved subjob abilities across {len(result)} units")
