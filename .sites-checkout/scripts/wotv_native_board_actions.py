"""Source-backed direct player board ability imports, with native graph proof.

This is a server-only index. It does not add donors to a unit's learned kit
or change any source rows. Replacement carriers remain distinct from
standalone actions because their replacement targets must be reachable.
"""
from collections import defaultdict, deque
import re

RECORD_TABLES = frozenset({"Skill", "Buff", "SkillExc", "BuffCustomCondition"})

def native_board_action_index(rows, graph, record_factory, existing_records=None):
    owners = defaultdict(set)
    for uid, unit in rows["Unit"].items():
        if unit.get("type") != 0:
            continue
        for panel in rows["UnitAbilityBoard"].get(uid, {}).get("panels", []):
            sid = panel.get("value")
            if panel.get("panel_effect_type") == 1 and sid in rows["Skill"]:
                owners[sid].add(uid)

    records = dict(existing_records or {})
    actions = {}
    needed = set()
    for sid, owner_ids in sorted(owners.items()):
        raw = rows["Skill"][sid]
        pending = deque([("Skill", sid)])
        seen, missing = set(), set()
        while pending:
            table, ident = pending.popleft()
            if (table, ident) in seen:
                continue
            seen.add((table, ident))
            linked, absent = graph[table, ident]
            missing.update((table, ident, str(p), str(ref)) for p, ref in absent)
            for kind, child in linked:
                if kind in RECORD_TABLES:
                    pending.append((kind, child))
        # The root acquisition path decides if this is a playable action or an
        # upgrade carrier. Do not silently drop either from the search index.
        # Actual standalone imports require a complete source closure.
        actions[sid] = {
            "slot": raw.get("slot"), "type": raw.get("type"),
            "owners": sorted(owner_ids), "carrier": bool(raw.get("replace")),
            "missing": sorted(missing),
            "records": sorted(t + ":" + k for t, k in seen),
        }
        needed.update(seen)

    new_records = {}
    for table, ident in sorted(needed):
        key = table + ":" + ident
        if key in records:
            if records[key]["raw"] != rows[table][ident]:
                raise ValueError("Existing lazy record drift: " + key)
            continue
        record = record_factory(table, ident)
        if record["table"] != table or record["id"] != ident or record["raw"] != rows[table][ident]:
            raise ValueError("Native board action identity mismatch: " + key)
        record["copySuffixBlocks"] = []
        new_records[key] = record
    prefixes = defaultdict(set)
    for record in new_records.values():
        prefixes[record["table"]].add(record["id"])
    for table, ids in prefixes.items():
        known = set(rows[table])
        if table == "Buff":
            known.update(rows["BuffCustomCondition"])
        for ident in known:
            for match in re.finditer(r"(?=[1-9][0-9]*$)", ident):
                prefix = ident[:match.start()]
                if prefix in ids:
                    new_records[table + ":" + prefix]["copySuffixBlocks"].append(ident)
    for record in new_records.values():
        record["copySuffixBlocks"].sort()
    records.update(new_records)
    return actions, records
