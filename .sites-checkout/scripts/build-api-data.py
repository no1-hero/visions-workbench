"""Create the Workshop API snapshot from the supplied server export."""
import gzip
from ex_resolution import resolve_kit
import hashlib
import json
from pathlib import Path
import re
import sys
from zipfile import ZipFile

source = Path(sys.argv[1])
out = Path("worker/api-data")
out.mkdir(exist_ok=True)
with ZipFile(source) as archive:
    def load(name):
        return json.loads(archive.read(name + ".json"))

    def table(name):
        return {row["iname"]: row for row in load("tables/" + name)}

    def text(name):
        return load("text/" + name)

    def translated(row, names, descriptions):
        iname = row["iname"]
        return {"id": iname, "name": names.get(iname) or iname,
                "description": re.sub(r"</?nobr>", "", (descriptions.get(iname) or "").replace("<br>", "\n"))}

    def subset(row, keys):
        return {k: row[k] for k in keys if k in row}

    def save(name, value):
        raw = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()
        (out / (name + ".json.gz")).write_bytes(gzip.compress(raw, mtime=0))
        print(name, len(value), len(raw), (out / (name + ".json.gz")).stat().st_size)

    ids = {row["slug"].upper().replace("-", "_") for row in json.loads(Path("worker/roster.json").read_text())}
    source_units = table("Unit")
    boards = table("UnitAbilityBoard")
    skill_rows = table("Skill")
    skill_names, skill_desc = text("SkillName"), text("SkillExpr")
    job_names = text("JobName")
    dream_rows, dream_sets, dream_skills = map(table, ("UnitExStar","UnitExStarSkillSet","UnitExStarSkill"))
    visions = table("VisionCard")
    equipment = table("Artifact")
    buffs = table("Buff")
    conditions = table("BuffCustomCondition")
    names, descriptions = text("BuffName"), text("BuffExpr")
    unit_names, unit_descriptions = text("UnitName"), text("UnitExpr")
    unit_data = {}
    selected_skills = set()
    def skill_list(ids):
        ids = list(dict.fromkeys(i for i in ids if i in skill_rows))
        selected_skills.update(ids)
        return ids

    for iname in sorted(ids):
        row = source_units[iname]
        ex = row.get("ex_star", {})
        dream = dream_rows.get(ex.get("id"), {})
        skill_set = dream_sets.get(ex.get("skill_set_id"), {})
        dream_ids = skill_list(k for s in skill_set.get("skills", []) for k in dream_skills.get(s, {}).get("skills", []))
        panels = boards.get(iname, {}).get("panels", [])
        unit_data[iname] = {
            **translated(row, unit_names, unit_descriptions), "statsByTier":row.get("status", []),
            "jobs":[{"id":job, "name":job_names.get(job) or job} for job in row.get("jobsets",[])],
            "elementIds":row.get("elem", []), "rarityId":row.get("rare"), "cost":row.get("cost"),
            "characterId":row.get("charaId"), "animationId":row.get("anm_id"),
            "abilityIds":skill_list([row.get("atkskl"),row.get("limit"),*(panel.get("value") for panel in boards.get(iname, {}).get("panels", []))]),
            "abilityJobIndices": {p["value"]:p["get_job"] for p in panels
                if isinstance(p.get("value"),str) and p["value"] in skill_rows
                and p.get("panel_effect_type")==1 and p.get("get_job",0)>0},
            "formationAbilityIds": {
                "mainActives":skill_list(p.get("value") for p in boards.get(iname,{}).get("panels",[])
                    if p.get("get_job")==1 and p.get("panel_effect_type")==1
                    and skill_rows.get(p.get("value"),{}).get("type")==1
                    and skill_rows.get(p.get("value"),{}).get("slot")==1),
                "j25":skill_list(p.get("value") for p in boards.get(iname,{}).get("panels",[])
                    if p.get("get_job")==1 and p.get("panel_effect_type")==1 and p.get("need_level")==25
                    and skill_rows.get(p.get("value"),{}).get("type")==1),
                "limit":row.get("limit")
            },
            "masteryAbilityIds":skill_list(row.get("mstskl", [])),
            "dreamEnhancements": {"id":ex.get("id"), "statsByTier":dream.get("status", []),"abilityIds":dream_ids,
                                      "data":subset(dream,["randr","star_red","star_red_randrate","star_green","star_a"])} if ex else None
        }
    for unit in unit_data.values():
        resolved, flags = resolve_kit(unit, skill_rows)
        unit["resolvedAbilityIds"] = resolved
        unit["resolutionFlags"] = flags
        selected_skills.update(resolved.values())

    def references(value):
        if isinstance(value, str) and value in skill_rows:
            yield value
        if isinstance(value, list):
            for child in value:
                yield from references(child)
        if isinstance(value, dict):
            for child in value.values():
                yield from references(child)

    def items(rows, name_file, desc_file, fields):
        names, descriptions = text(name_file), text(desc_file)
        return {iname: {**translated(row,names,descriptions),
                        "data":subset(row,fields), "abilityIds":skill_list(references(row))}
                for iname,row in rows.items()}

    artifacts = items(equipment,"ArtifactName","ArtifactExpr",
                      ["type","cat","rare","cap","status","equip","rtype","randr","randa","passives_condition","trust","skl1","skl2","skl3","skl4","skl5","skl6"])
    # The exact playable Unit.trust reference is acquisition evidence. Keep
    # the original display string in `name` for provenance.
    for unit_id, unit in source_units.items():
        reward_id = unit.get("trust")
        if unit.get("type") != 0 or not unit_id.startswith("UN_") or reward_id not in artifacts:
            continue
        reward = artifacts[reward_id]
        reward.setdefault("trustRewardUnitIds", []).append(unit_id)
        if reward["name"].lower().startswith("cosmetic:"):
            reward["displayName"] = reward["name"].split(":", 1)[1].strip()
    # Display-model records share generic weapon-model stats. Require a Skill.def_wep
    # reference and exclude playable rewards, attachments with effects, and rolled gear.
    default_models = {row.get("def_wep") for row in skill_rows.values()}
    for iname, artifact in artifacts.items():
        raw = equipment[iname]
        if (iname in default_models and
                tuple(raw.get(key) for key in ("type","rtype","sell","hnum")) == (0,"AF_LOT_50",25000,10) and
                not any(raw.get(key) for key in ("randr","randa","passives_condition","trust")) and
                not artifact["abilityIds"] and not artifact.get("trustRewardUnitIds")):
            artifact["displayModelOnly"] = True
    cards = items(visions,"VisionCardName","VisionCardExpr",
                  ["type","rare","cost","status","card_buffs","self_buffs","mastery_id","ex_awake_item_id","first_bonus_unit","lvcap"])
    # Evocations are the actual unit attack records for playable Esper entries.
    # Include only the public Esper catalog's known IDs, not quest monsters.
    esper_catalog = json.loads(Path("worker/esper-catalog.json").read_text())["evocationById"]
    skill_list(source_units.get(iname, {}).get("atkskl") for iname in esper_catalog)
    # A displayed ability can point to a follow-up or a triggered skill through
    # a Buff row. Index those linked records instead of dropping their effects.
    pending = list(selected_skills)
    while pending:
        sid = pending.pop()
        row = skill_rows[sid]
        linked = set(references(row))
        for bid in (*row.get("s_buffs",[]), *row.get("t_buffs",[])):
            if bid in buffs:
                linked.update(references(buffs[bid]))
        discovered = linked - selected_skills
        pending.extend(discovered)
        selected_skills.update(discovered)
    abilities = {}
    effects = {}
    excluded = {"motnm","effnm","cam_dir","voice","sound","icon"}
    for sid in sorted(selected_skills):
        row = skill_rows[sid]
        buff_ids = {"self":row.get("s_buffs",[]),"target":row.get("t_buffs",[])}
        for bid in (*buff_ids["self"], *buff_ids["target"]):
            if bid in buffs:
                item = buffs[bid]
                effects[bid] = {**translated(item,names,descriptions),
                                "data":{k:v for k,v in item.items() if k!="iname"},
                                "conditions":conditions.get(bid)}
        abilities[sid] = {**translated(row,skill_names,skill_desc), "effectIds":buff_ids,
                          "data":{k:v for k,v in row.items() if k not in excluded and k not in ("iname","s_buffs","t_buffs")}}
    save("units",unit_data)
    save("abilities",abilities)
    save("effects",effects)
    save("equipment",artifacts)
    save("vision-cards",cards)
    header = archive.read("README.txt").decode("utf-8-sig").splitlines()[0]
    date = re.search(r"\d{4}-\d{2}-\d{2}", header)
    metadata = {"exportDate":date.group() if date else None, "source":source.name,
                "sourceSha256":hashlib.sha256(source.read_bytes()).hexdigest()}
    Path("worker/api-source.json").write_text(json.dumps(metadata,indent=2)+"\n")
