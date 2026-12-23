"""Audit exact Launcher relationship lanes without modifying snapshots or granting write eligibility."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("--launcher", required=True, type=Path)
p.add_argument("--expect-build")
p.add_argument("--label-ledger", type=Path, help="Write a new UTF-8 JSONL ledger for missing direct English names")
a = p.parse_args()
launcher = a.launcher.resolve(strict=True)
assert launcher.name.casefold() == "tactician launcher"
master = launcher / "offline/extracted/masterparam"
root = "http://127.0.0.1:4200/_offline/wotv-record-workbench"


def served(route):
    with urlopen(root + route, timeout=30) as response:
        return json.load(response), response.headers.get("x-workshop-local-revision")


workbench, build = served("/data")
if a.expect_build:
    assert build == a.expect_build, (build, a.expect_build)


def native(table):
    file = master / (table + ".json")
    key = "offline/extracted/masterparam/" + file.name
    raw = file.read_bytes()
    assert hashlib.sha256(raw).hexdigest() == workbench["files"][key]["sha256"], key
    rows = json.loads(raw.decode("utf-8-sig"))["items"]
    result = {}
    for row in rows:
        k = row["iname"]
        assert result.get(k, row) == row, (table, k)
        result[k] = row
    return result


skills, buffs, conditions, extensions = map(native, ("Skill", "Buff", "BuffCustomCondition", "SkillExc"))
parent = defaultdict(dict)
direct_missing = []
counts = Counter()
for sid, row in skills.items():
    for lane, mask in (("s_buffs", 1), ("t_buffs", 2)):
        for kid in row.get(lane, []):
            counts[lane + "_placements"] += 1
            if kid in buffs:
                parent[kid][sid] = parent[kid].get(sid, 0) | mask
            else:
                direct_missing.append([sid, lane, kid])
counts["buffs_with_direct_skill"] = len(parent)
counts["buffs_without_direct_skill"] = len(buffs) - len(parent)
counts["skill_buff_pairs_seen_in_both_lanes"] = sum(x == 3 for ps in parent.values() for x in ps.values())

# A same-iname companion is a native convention, not permission to reshape it.
orphan = sorted(set(conditions) - set(buffs))
ext_incoming = defaultdict(list)
buff_incoming = defaultdict(list)
fromBuffExtension = defaultdict(list)
extension_missing = []
ext_counts = Counter()
for xid, row in extensions.items():
    for field, to, ids in (
        ("targetBuff", buffs, [v["iname"] for v in row.get("targetBuff", [])]),
        ("serialSkill", skills, row.get("serialSkill", [])),
        ("add_skill", skills, [row["add_skill"]] if row.get("add_skill") else []),
    ):
        for i, kid in enumerate(ids):
            ext_counts[field + "_placements"] += 1
            if kid not in to:
                extension_missing.append([xid, field, i, kid])
            elif field == "targetBuff":
                ext_incoming[kid].append((xid, i))

# Only exact table membership counts here. A matching ID is relationship
# evidence, not proof of what the opcode means or that the effect is active.
id_counts, id_shapes = Counter(), Counter()
for bid, row in buffs.items():
    for n in range(1, 9):
        k = "id" + str(n)
        kid = row.get(k)
        if not isinstance(kid, str):
            continue
        matches = tuple(name for name, table in
                        (("Buff", buffs), ("Skill", skills), ("SkillExc", extensions))
                        if kid in table)
        kind = "+".join(matches) if matches else "other_or_unresolved"
        id_counts[kind] += 1
        id_shapes[(kind, row.get("type" + str(n)), row.get("calc" + str(n)))] += 1
        if matches == ("Buff",):
            buff_incoming[kid].append((bid, k))
        if matches == ("SkillExc",):
            fromBuffExtension[kid].append((bid, k))
        if not matches and kid.startswith(("SKE_", "SK_", "BUFF_")):
            counts["unmatched_prefix_candidates"] += 1

# Inspect the same packed catalog used by the browser, while the served
# build is pinned before and after. Do not reuse the generator's index code.
builder = Path("worker/wotv-record-workbench-local.js")
with builder.open(encoding="utf-8") as f:
    line = next(line for line in f if line.startswith("function readWorkbenchCatalog(){") and "JSON.parse(" in line)
catalog = json.loads(json.loads(line.split("JSON.parse(", 1)[1].rsplit(");", 1)[0]))
assert catalog["conditions"] == conditions
assert catalog["distance"] == extensions
skill_rows = catalog["skills"]
assert len(skill_rows) == len(skills) and {r[0] for r in skill_rows} == set(skills)
assert len(catalog["buffs"]) == len(buffs) and {r[0] for r in catalog["buffs"]} == set(buffs)
fail = []
gap_context = Counter()
examples = {}
gap_ledger = {}
label_ledger = []
buff_rows = {row[0]: row for row in catalog["buffs"]}
for sid, name, description, _, _, _, raw in skill_rows:
    if name:
        continue
    linked = [{"field": lane, "slot": i, "table": "Buff", "id": bid,
               "label": buff_rows[bid][1] or buff_rows[bid][4]}
              for lane in ("s_buffs", "t_buffs") for i, bid in enumerate(raw.get(lane) or [])
              if bid in buff_rows]
    label_ledger.append({"table":"Skill", "id":sid, "english_description":description,
        "state":"english_description" if description else "linked_context" if linked else "no_label_in_checked_index_fields",
        "exact_links":linked})
for row in catalog["buffs"]:
    bid = row[0]
    seen = {skill_rows[i][0]: role for i, role in row[3]}
    if seen != parent.get(bid, {}) or len(seen) != len(row[3]):
        fail.append(bid)
    blank = not row[1] and not row[4] and not any(skill_rows[i][1] for i, _ in row[3])
    if not row[1]:
        direct = [{"table":"Skill", "id":skill_rows[i][0], "english_name":skill_rows[i][1], "lanes":mask} for i,mask in row[3]]
        witnesses = {"incoming_buff":sorted(buff_incoming.get(bid, [])), "incoming_extension":sorted(ext_incoming.get(bid, [])), "same_id_condition":bid in conditions}
        state = ("english_description" if row[2] else "decoder_label" if row[4] else
                 "linked_context" if direct or any(witnesses.values()) else "no_label_in_checked_index_fields")
        label_ledger.append({"table":"Buff", "id":bid, "state":state, "english_description":row[2],
            "decoder_label_not_localization":row[4], "direct_ability_links":direct, "native_witnesses":witnesses})
    if blank:
        evidence = {
            "unnamed_direct_skill": sorted(parent.get(bid, {})),
            "incoming_buff": sorted(buff_incoming.get(bid, [])),
            "incoming_extension": sorted(ext_incoming.get(bid, [])),
            "condition_companion": [bid] if bid in conditions else [],
        }
        gap_ledger[bid] = evidence
        types = [k for k, v in evidence.items() if v]
        gap_context.update(types)
        gap_context["any_context" if types else "none_in_these_lanes"] += 1
        for k in types:
            examples.setdefault(k, {"effect": bid, "witness": evidence[k][0]})
assert not fail, ("catalog reverse-index mismatch", fail[:25])
_, end = served("/data")
assert build == end, (build, end)
expected_missing = {(table, row[0]) for table,key in (("Skill","skills"),("Buff","buffs"))
                    for row in catalog[key] if not row[1]}
assert len(label_ledger) == len(expected_missing)
assert {(row["table"],row["id"]) for row in label_ledger} == expected_missing
label_summary = Counter(row["table"] + ":" + row["state"] for row in label_ledger)
if a.label_ledger:
    with a.label_ledger.open("x", encoding="utf-8", newline="\n") as f:
        for row in sorted(label_ledger, key=lambda r:(r["table"],r["id"])):
            f.write(json.dumps({"launcher_revision":workbench["revision"], **row}, ensure_ascii=False) + "\n")
print(json.dumps({
    "build": build,
    "revision": workbench["revision"],
    "typed_native_links": counts,
    "unresolved_direct_skill_buff_placements": direct_missing,
    "catalog_reverse_index_disagreements": len(fail),
    "same_id_buff_companions": len(conditions) - len(orphan),
    "condition_ids_without_buff": orphan,
    "required_extension_rows_exact": len(extensions),
    "extension_native_links": ext_counts,
    "unresolved_extension_targets": extension_missing,
    "buff_id_fields_by_target_membership": id_counts,
    "extensions_referenced_from_buff_id_lanes": len(fromBuffExtension),
    "blank_name_label_and_named_parent_total": len(gap_ledger),
    "blank_record_additional_context_overlapping": gap_context,
    "context_examples_not_translations": examples,
    "missing_direct_english_name_by_table_and_evidence": label_summary,
    "label_ledger_rows": len(label_ledger),
}, indent=2, sort_keys=True))

