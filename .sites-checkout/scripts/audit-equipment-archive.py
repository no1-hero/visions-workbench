"""Compare Workshop equipment fields with the immutable December 6 export."""
import gzip
import hashlib
import json
from pathlib import Path
import sys
from zipfile import ZipFile

root = Path(__file__).resolve().parent.parent
source = json.loads((root / "worker/api-source.json").read_text())
archive = Path(sys.argv[1])
assert hashlib.sha256(archive.read_bytes()).hexdigest() == source["sourceSha256"]
with ZipFile(archive) as files:
    def table(name):
        return {row["iname"]: row for row in json.loads(files.read(f"tables/{name}.json"))}
    raw, skills, buffs = (table(name) for name in ("Artifact", "Skill", "Buff"))
with gzip.open(root / "worker/api-data/equipment.json.gz") as data:
    projected = json.load(data)
assert raw.keys() == projected.keys()
fields = ("type", "cat", "rare", "cap", "status", "equip", "rtype", "randr", "randa",
          "passives_condition", "trust", *(f"skl{i}" for i in range(1, 7)))
mismatches = [(key, field) for key, row in raw.items() for field in fields
              if row.get(field) != projected[key]["data"].get(field)]
assert not mismatches, mismatches[:20]
print(f"{len(raw):,} equipment rows match archive stats, roll fields, and passive links.")

with gzip.open(root / "worker/api-data/team-rules.json.gz") as data:
    rules = json.load(data)["gear"]

def joined_rows(skill):
    effect_ids = dict.fromkeys(skill.get("s_buffs", []) + skill.get("t_buffs", []))
    for bid in effect_ids:
        buff = buffs.get(bid, {})
        for key, stat in buff.items():
            if not key.startswith("type") or not key[4:].isdigit():
                continue
            suffix = key[4:]
            calc = buff.get("calc" + suffix)
            amount = buff.get("val" + suffix + "1", buff.get("val" + suffix))
            conditional = any(buff.get(name) for name in
                              ("conds", "continues", "turn", "turns", "id" + suffix, "tag" + suffix))
            yield [stat, calc, amount, conditional, bid]

expected = {}
for item_id, row in raw.items():
    tiers = [row[f"skl{i}"] for i in range(1, 7) if row.get(f"skl{i}")]
    if not row.get("status") or not tiers:
        continue
    entries = [
        [[sid, list(joined_rows(skills[sid])), skills[sid].get("t_buffs", [])]
         for sid in tier if sid in skills]
        for tier in (tiers[0], tiers[-1])
    ]
    if any(entries):
        expected[item_id] = entries
assert rules.keys() == expected.keys()
mismatches = [item_id for item_id in rules if rules[item_id] != expected[item_id]]
assert not mismatches, mismatches[:20]
print(f"{len(rules):,} equipment passive records match joined skill/buff amounts and conditions.")
