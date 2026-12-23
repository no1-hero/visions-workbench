"""Native player-reachable scaling families: exact shapes and raw rank evidence."""
from collections import defaultdict, deque
import json

SPECIAL_BASES = frozenset({52, 53, 56, 60, 100, 102, 104})
SCALE_KEYS = ("atk_base", "atk_type", "atk_rev", "atk_det", "eff_type", "eff_dst",
              "atk_formula", "atk_formula_t1", "atk_formula_t2", "atk_formula_t3")
GRAPH_TABLES = frozenset({"Skill", "Buff", "SkillExc", "BuffCustomCondition"})

def native_special_calculation_families(rows, graph, roots, all_text):
    roots = set(roots)
    for artifact in rows.get('Artifact', {}).values():
        if artifact.get('type') in (0, 1, 2) and artifact.get('equip'):
            roots.update(artifact.get('skl6') or [])
    seen = set()
    pending = deque(("Skill", sid) for sid in roots if sid in rows["Skill"])
    while pending:
        table, sid = pending.popleft()
        if (table, sid) in seen:
            continue
        seen.add((table, sid))
        pending.extend((kind, ident) for kind, ident in graph[table, sid][0] if kind in GRAPH_TABLES)
    grouped = defaultdict(list)
    for table, sid in sorted(seen):
        if table != "Skill":
            continue
        raw = rows[table][sid]
        if raw.get("atk_base") not in SPECIAL_BASES or raw.get("eff_type") not in (2, 3):
            continue
        if not all(type(raw.get(k)) is int for k in ("eff_val", "eff_val1")):
            continue
        shape = {k: raw[k] for k in SCALE_KEYS if k in raw}
        role = {k: raw.get(k) for k in ("type", "slot", "timing", "target")}
        key = json.dumps([role, shape], sort_keys=True, separators=(",", ":"))
        grouped[key].append((sid, raw["eff_val"], raw["eff_val1"]))
    entries = []
    for key, witnesses in sorted(grouped.items()):
        role, shape = json.loads(key)
        amounts = [v for _, first, maximum in witnesses for v in (first, maximum)]
        pairs = defaultdict(list)
        for sid, first, maximum in witnesses:
            pairs[first, maximum].append(sid)
        for (first, maximum), ids in sorted(pairs.items()):
            sid = ids[0]
            name = all_text.get("SkillName", {}).get(sid) or sid
            entries.append([role["type"], sid, name, first, maximum, shape,
                {**role, "range": [min(amounts), max(amounts)], "sources": ids,
                 "witnesses": witnesses,
                 "parentLinks": sorted([f"{kind}:{parent}" for (kind, parent), (links, _) in graph.items()
                     if ("Skill", sid) in links and kind in GRAPH_TABLES]) if shape["atk_base"] == 104 else []}])
    return entries
