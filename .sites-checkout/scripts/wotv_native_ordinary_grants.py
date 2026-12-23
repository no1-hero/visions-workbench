"""Source-backed ordinary Artifact grants for the Workbench lazy editor index."""
from collections import defaultdict, deque
import re

GRANT_TABLES = frozenset({"Skill", "Buff", "SkillExc", "BuffCustomCondition"})


def native_ordinary_grant_groups(raw, skills, passive_conditions):
    """An Artifact grant binding is a native Skill ID plus its zero-based ordinal.

    Different ranks can grant different Skills at the same position. The same
    Skill can occupy more than one position. A condition at that position is
    preserved, never inferred from weapon name, tier, or effect wording.
    """
    groups = {}
    conditions = raw.get("passives_condition") or []
    for tier in range(1, 7):
        rank = raw.get("skl" + str(tier), [])
        if not isinstance(rank, list):
            raise ValueError("Invalid native Artifact rank: " + raw["iname"])
        for ordinal, grant in enumerate(rank):
            if grant not in skills:
                raise ValueError("Missing native Artifact Skill: " + str(grant))
            condition = conditions[ordinal] if ordinal < len(conditions) else None
            if condition and condition not in passive_conditions:
                raise ValueError("Missing native Artifact passive condition: " + str(condition))
            entry = groups.setdefault((grant, ordinal), {
                "grant": grant, "ordinal": ordinal, "condition": condition, "paths": []
            })
            entry["paths"].append(["skl" + str(tier), ordinal])
    return list(groups.values())


def native_ordinary_grant_index(artifact_records, rows, graph, passive_conditions, record_factory):
    """Build one shared immutable grant-record index, without enlarging startup data.

    The item's own fields are typed references to exact source entries. Its
    grantRecords array identifies the closure from those references. For a
    saved copy, the caller materializes separate TEST rows; this index only
    describes the existing native graph and cannot mutate those rows.
    """
    records = {}
    for artifact in artifact_records.values():
        raw = artifact["raw"]
        if raw.get("trust") == 1:
            raise ValueError("Expected an ordinary Artifact")
        groups = native_ordinary_grant_groups(raw, rows["Skill"], passive_conditions)
        artifact["grantGroups"] = groups
        todo = deque(("Skill", g["grant"]) for g in groups)
        visited = set()
        for group in groups:
            for path in group["paths"]:
                artifact["fields"].append({
                    "path": path, "name": "Rank " + path[0][3:] + " / grant " + str(path[1] + 1),
                    "before": group["grant"], "kind": "reference", "target": "Skill"
                })
        while todo:
            table, ident = todo.popleft()
            if (table, ident) in visited:
                continue
            visited.add((table, ident))
            key = table + ":" + ident
            if key not in records:
                record = record_factory(table, ident)
                if record["table"] != table or record["id"] != ident or record["raw"] != rows[table][ident]:
                    raise ValueError("Native grant factory identity mismatch: " + key)
                records[key] = record
            for kind, child in graph[table, ident][0]:
                if kind in GRANT_TABLES:
                    todo.append((kind, child))
        artifact["grantRecords"] = sorted(table + ":" + ident for table, ident in visited)
    # Reserve existing native suffixes, including Condition rows sharing Buff IDs.
    prefixes = defaultdict(set)
    for record in records.values():
        prefixes[record["table"]].add(record["id"])
        record["copySuffixBlocks"] = []
    for table, ids in prefixes.items():
        known = set(rows[table])
        if table == "Buff":
            known.update(rows["BuffCustomCondition"])
        for ident in known:
            for match in re.finditer(r"(?=[1-9][0-9]*$)", ident):
                prefix = ident[:match.start()]
                if prefix in ids:
                    records[table + ":" + prefix]["copySuffixBlocks"].append(ident)
    for record in records.values():
        record["copySuffixBlocks"].sort()
    return records
