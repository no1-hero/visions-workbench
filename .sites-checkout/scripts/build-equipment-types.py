"""Join Bismark's JP ArtifactRandLot export to the server's Grow/Artifact tables."""
import hashlib
import json
from pathlib import Path
import sys
from zipfile import ZipFile

archive, lot_file = map(Path, sys.argv[1:3])
labels = dict(zip(("VIT", "ASS", "MAG", "AIM", "DOD", "CRI", "SLD", "BAR"),
                  ("Vital", "Assault", "Magic", "Aim", "Dodge", "Critical", "Shield", "Barrier")))
supported = {f"AFGROW_{key}_50": value for key, value in labels.items()}
keys = set("hp mp ap atk def mag mnd hit dex spd avd crt crta luk mov jmp".split())
with ZipFile(archive) as z:
    grows = {row["type"]: row for row in json.loads(z.read("tables/Grow.json"))}
    artifacts = json.loads(z.read("tables/Artifact.json"))
rates = {grow: {k: 100 + v for k, v in grows[grow]["curve"][-1].items() if k in keys and v}
         for grow in supported}
lot_keys = {item.get("rtype") for item in artifacts if item.get("status") and item.get("type", -1) >= 0}
rows = json.loads(lot_file.read_text(encoding="utf-8-sig"))["items"]
lots = {}
for row in rows:
    types = list(dict.fromkeys(value for lot in row["lot"] for key, value in lot.items()
                               if key.startswith("grow") and value))
    # No partial lists or invented type for generic/trust records.
    if row["iname"] in lot_keys and types and all(t in supported for t in types):
        lots[row["iname"]] = types
sha = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
out = {"archiveSha256": sha(archive), "lotSha256": sha(lot_file),
       "lotSource": "https://github.com/bismark1221/wotv-jp-assets/blob/master/data/ArtifactRandLot.json",
       "types": [{"id": key, "label": supported[key], "rates": rates[key]} for key in supported],
       "lots": lots}
Path("worker/equipment-types.json").write_text(json.dumps(out, separators=(",", ":"))+"\n")
print(f"{len(lots)} matched roll groups, {sum(len(types)>1 for types in lots.values())} with multiple types.")
