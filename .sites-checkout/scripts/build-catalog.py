"""Build the site roster from a WOTV data-table export."""
import json
import sys
from html import unescape
from pathlib import Path
from zipfile import ZipFile

ELEMENTS = {1: "Fire", 2: "Ice", 3: "Wind", 4: "Earth",
            5: "Lightning", 6: "Water", 7: "Light", 8: "Dark"}
RARITIES = ["N", "R", "SR", "MR", "UR"]
STATS = {"hp": "HP", "mp": "TP", "ap": "AP", "atk": "ATK", "def": "DEF",
         "mag": "MAG", "mnd": "SPR", "dex": "DEX", "spd": "AGI",
         "luk": "LUCK", "mov": "Move", "jmp": "Jump", "dmax": "Damage cap"}

def read(archive, name):
    return json.loads(archive.read(name + ".json"))

def indexed(archive, name):
    return {row["iname"]: row for row in read(archive, "tables/" + name)}

def catalog(archive):
    names = read(archive, "text/UnitName")
    jobs = read(archive, "text/JobName")
    skill_names = read(archive, "text/SkillName")
    skill_descriptions = read(archive, "text/SkillExpr")
    boards = indexed(archive, "UnitAbilityBoard")
    skills = indexed(archive, "Skill")
    buff_names = read(archive, "text/BuffName")
    for unit in read(archive, "tables/Unit"):
        identifier = unit["iname"]
        if unit["type"] != 0 or identifier.startswith("UN_LW_TU_"):
            continue
        title = names.get(identifier) or identifier
        job_names = [jobs.get(job) or job for job in unit.get("jobsets", [])]
        elements = [ELEMENTS.get(element, str(element)) for element in unit.get("elem", [])]
        category = " · ".join([*elements, RARITIES[unit["rare"]], f'Cost {unit["cost"]}'])
        sections = [f"Unit ID: {identifier}"]
        if job_names:
            sections.append("Jobs: " + " / ".join(job_names))
        stat_lines = [
            f"Tier {index}: " + " · ".join(f"{label} {tier[key]}" for key, label in STATS.items() if key in tier)
            for index, tier in enumerate(unit.get("status", []), 1)
        ]
        if stat_lines:
            sections.append("Unit table stats by tier\n" + "\n".join(stat_lines))
        panel_keys = [panel.get("value") for panel in boards.get(identifier, {}).get("panels", [])]
        special_keys = [unit.get("limit"), *unit.get("mstskl", [])]
        skill_lines = []
        for key in dict.fromkeys([*special_keys, *panel_keys]):
            if key not in skills:
                continue
            skill = skills[key]
            effects = dict.fromkeys(
                buff_names[effect] for field in ("s_buffs", "t_buffs")
                for effect in skill.get(field, []) if buff_names.get(effect)
            )
            line = skill_names.get(key) or key
            if skill_descriptions.get(key):
                description = skill_descriptions[key].replace("<br>", "\n").replace("<nobr>", "").replace("</nobr>", "")
                line += "\n" + unescape(description)
            if effects:
                line += "\nNamed effects: " + ", ".join(effects)
            skill_lines.append(line)
        if skill_lines:
            sections.append("Limit burst, master abilities & ability-board skills\n\n" + "\n\n".join(skill_lines))
        yield {
            "slug":identifier.lower().replace("_","-"), "kind":"unit", "title":title,
            "category":category, "summary":job_names[0] if job_names else "",
            "body":"\n\n".join(sections), "details":""
        }

if __name__ == "__main__":
    with ZipFile(sys.argv[1]) as archive:
        rows = sorted(catalog(archive), key=lambda row: (row["title"].casefold(), row["slug"]))
    Path("worker/roster.json").write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Built {len(rows)} unit profiles.")
