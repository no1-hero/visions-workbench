"""Exact native parent -> SkillExc.add_skill -> additional action templates."""
from collections import defaultdict

def native_additional_action_templates(rows, graph, families, all_text):
    templates = {}
    direct_parents = defaultdict(list)
    for uid, unit in rows["Unit"].items():
        if unit.get("type") != 0:
            continue
        for field in ("atkskl", "limit"):
            if unit.get(field) in rows["Skill"]:
                direct_parents[unit[field]].append([uid, field])
        for panel in rows["UnitAbilityBoard"].get(uid, {}).get("panels", []):
            if panel.get("panel_effect_type") == 1 and panel.get("value") in rows["Skill"]:
                direct_parents[panel["value"]].append([uid, panel["panel_id"]])
    by_child = {source: entry for entry in families if entry[5].get("atk_base")==104 for source in entry[6]["sources"]}
    for exc_id, extension in rows["SkillExc"].items():
        child_id = extension.get("add_skill")
        if not child_id or child_id not in by_child or child_id not in rows["Skill"]:
            continue
        child = rows["Skill"][child_id]
        # The current native additional action is a standalone numerical child
        # with no further Buff/SkillExc dependencies. Never omit future edges.
        if graph["Skill",child_id][0] or graph["Skill",child_id][1]:
            continue
        for parent_id,owners in direct_parents.items():
            parent = rows["Skill"][parent_id]
            for strength in parent.get("strength",[]):
                if strength.get("exc") != exc_id:
                    continue
                role={k:parent.get(k) for k in ("type","slot","timing","eff_type","target")}
                key=parent_id+":"+exc_id
                if key in templates:raise ValueError("Ambiguous native additional action parent")
                templates[key]={"sourceParent":parent_id,"sourceOwners":owners,"context":role,"parentStrength":strength,
                  "extension":extension,"child":child,"range":by_child[child_id][6]["range"],
                  "name":all_text.get("SkillName",{}).get(child_id) or child_id,
                  "description":all_text.get("SkillExpr",{}).get(child_id) or ""}
    # Reserve exact existing native IDs matching the deterministic private pattern.
    reserved=[k for t in ("Skill","SkillExc") for k in rows[t] if k.endswith("_EXTRA1")]
    return {"templates":templates,"reserved":sorted(reserved)}
