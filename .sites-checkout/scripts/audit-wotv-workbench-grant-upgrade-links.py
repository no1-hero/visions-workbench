"""Read-only exact Launcher equipment grant and upgrade-link audit."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument("--launcher", type=Path, required=True)
ap.add_argument("--expect-build")
args = ap.parse_args()
launcher = args.launcher.resolve(strict=True)
assert launcher.name.casefold() == "tactician launcher"
root = "http://127.0.0.1:4200/_offline/wotv-record-workbench"


def get_data():
    with urlopen(root + "/data", timeout=30) as f:
        return json.load(f), f.headers["x-workshop-local-revision"]


data, build = get_data()
if args.expect_build:
    assert args.expect_build == build, (args.expect_build, build)

source_hashes = {}


def native(table):
    rel = "offline/extracted/masterparam/" + table + ".json"
    raw = (launcher / rel).read_bytes()
    checksum = hashlib.sha256(raw).hexdigest()
    source_hashes[table] = checksum
    if rel in data["files"]:
        assert data["files"][rel]["sha256"] == checksum, rel
    result = {}
    for row in json.loads(raw.decode("utf-8-sig"))["items"]:
        key = row["iname"]
        assert result.get(key, row) == row, (table, key)
        result[key] = row
    return result


artifact, skill, unit, passive, equip = map(native, (
    "Artifact", "Skill", "Unit", "ArtifactPassivesCondition", "ArtifactEquipCondition"
))
refs = defaultdict(list)
grant_counts = Counter()
grants_missing = []
guard_missing = []
for item_id, row in artifact.items():
    for i in range(1, 7):
        k = "skl" + str(i)
        for at, sid in enumerate(row.get(k, [])):
            assert isinstance(sid, str), (item_id, k, at)
            grant_counts[k] += 1
            if sid not in skill:
                grants_missing.append((item_id, k, at, sid))
            else:
                refs[sid].append((item_id, k, at))
    for field, ids, lookup in (
        ("passives_condition", row.get("passives_condition", []), passive),
        ("equip", [row["equip"]] if row.get("equip") else [], equip),
    ):
        for i, cid in enumerate(ids):
            grant_counts[field] += 1
            if cid not in lookup:
                guard_missing.append((item_id, field, i, cid))

upgrades = []
upgrade_missing = []
unique_pairs = set()
paired_owners = defaultdict(set)
for owner, row in skill.items():
    for idx, link in enumerate(row.get("replace", [])):
        before, after = link["skill_base"], link["skill_after"]
        upgrades.append((owner, idx, before, after))
        unique_pairs.add((before, after))
        paired_owners[(before, after)].add(owner)
        for field, sk in (("skill_base", before), ("skill_after", after)):
            if sk not in skill:
                upgrade_missing.append((owner, idx, field, sk))

# Independent exact address comparison, not just checking each referenced ID exists.
scoped = []
for u in data["units"]:
    uid = u["id"]
    tid = unit[uid]["trust"]
    assert u["tmr"] == tid and artifact[tid].get("trust"), (uid, tid)
    record = data["records"]["Artifact:" + tid]
    assert record["raw"] == artifact[tid]
    want = {(k, i, sid) for k in ("skl" + str(i) for i in range(1, 7))
            for i, sid in enumerate(artifact[tid].get(k, []))}
    got = {(f["path"][0], f["path"][1], f["before"]) for f in record["fields"]
           if f.get("target") == "Skill" and f.get("kind") == "reference" and len(f["path"]) == 2}
    assert want == got, (uid, tid, sorted(want - got), sorted(got - want))
    scoped.append({"unit": uid, "tmr": tid, "exact_grant_fields": len(want)})

scoped_pairs = [(owner, idx, before, after) for owner, idx, before, after in upgrades
                if "Skill:" + owner in data["records"]]
scoped_issues = []
for owner, idx, before, after in scoped_pairs:
    row = data["records"]["Skill:" + owner]
    assert row["raw"]["replace"][idx] == skill[owner]["replace"][idx]
    linkfields = {tuple(f["path"]): f["before"] for f in row["fields"]
                  if f.get("kind") == "reference" and f.get("target") == "Skill"}
    for key, val in (("skill_base", before), ("skill_after", after)):
        path = ("replace", idx, key)
        if linkfields.get(path) != val:
            scoped_issues.append((owner, idx, key, val, linkfields.get(path)))
_, end = get_data()
assert end == build, (end, build)
print(json.dumps({
    "build": build, "revision": data["revision"],
    "hashes": source_hashes,
    "artifact_records": len(artifact),
    "artifact_typed_field_placements": grant_counts,
    "distinct_ability_ids_granted_by_artifact": len(refs),
    "records_with_any_ability_grant": len({aid for links in refs.values() for aid, _, _ in links}),
    "artifact_grant_missing_count": len(grants_missing),
    "artifact_grant_missing_sample": grants_missing[:12],
    "artifact_condition_missing_count": len(guard_missing),
    "artifact_condition_missing_sample": guard_missing[:12],
    "scoped_unit_tmrs_exact": scoped,
    "native_upgrade_owners": len({owner for owner, _, _, _ in upgrades}),
    "native_upgrade_placements": len(upgrades),
    "native_upgrade_unique_pairs": len(unique_pairs),
    "native_upgrade_pairs_with_multiple_owners": sum(len(owners) > 1 for owners in paired_owners.values()),
    "native_upgrade_self_pairs": sum(before == after for _, _, before, after in upgrades),
    "native_upgrade_missing_count": len(upgrade_missing),
    "native_upgrade_missing_sample": upgrade_missing[:12],
    "scoped_upgrade_placements": len(scoped_pairs),
    "scoped_upgrade_field_gap_count": len(scoped_issues),
    "scoped_upgrade_field_gap_sample": scoped_issues[:15],
}, indent=2, sort_keys=True))

