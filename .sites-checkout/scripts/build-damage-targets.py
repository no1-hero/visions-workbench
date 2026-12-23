"""Create a calculator target index directly from the server export."""
from hashlib import sha256
import json
import csv
from io import BytesIO
from pathlib import Path
import re
import sys
from zipfile import ZipFile

source=Path(sys.argv[1])
with ZipFile(source) as archive:
    units=json.loads(archive.read("tables/Unit.json"))
    names=json.loads(archive.read("text/UnitName.json"))

fields=("hp","spd","luk","avd","crta","def","mnd","asl","api","abl","ash","ama","efi","eic","ewi","eea","eth","ewa","esh","eda","uar","aar","fai","pdr","mdr","tcr","ecr")
ailments=("cpo","cbl","csl","cmu","cpa","ccf","cch","cpe","cfr","csw","cst","stn","cdm","cda","cbe","cdo","cur","frz","cdh")
units_by_id={unit["iname"]:unit for unit in units}
reuse=len(sys.argv)>2 and sys.argv[2]=="--reuse-portraits"
portraits={row["id"]:row["icon"] for row in json.loads(Path("worker/damage-targets.json").read_text())["enemies"] if row.get("icon")} if reuse else {}
art=ZipFile(sys.argv[2]) if len(sys.argv)>2 and not reuse else None
if art:
    from PIL import Image
    index={row["iname"]:row for row in csv.DictReader(art.read("index.csv").decode("utf-8-sig").splitlines()) if row["kind"] in ("unit","esper")}
    files_by_picture={}
    for path in art.namelist():
        match=re.fullmatch(r"unit/[^/]+/unit/([a-z0-9_]+)/icon/\1\.webp",path)
        if match: files_by_picture[match[1]]=path
    exported={}

def portrait(unit):
    if not art: return portraits.get(unit["iname"])
    for row in (unit,units_by_id.get(unit.get("base_unit_iname"),{})):
        entry=index.get(row.get("iname"),{})
        files=entry.get("files","").split()
        picture=entry.get("picture_id","")
        path=next((file for file in files if Path(file).name==picture+".webp"),None) or next((file for file in files if file.endswith("_m.webp")),None)
        path=path or files_by_picture.get(row.get("charaId","").lower())
        if not path: continue
        if path not in exported:
            icon=Image.open(BytesIO(art.read(path))).convert("RGBA")
            icon.thumbnail((96,96),Image.Resampling.LANCZOS)
            name="damage-enemy-"+sha256(path.encode()).hexdigest()[:16]+".webp"
            icon.save(Path("worker/art")/name,format="WEBP",quality=80,method=6)
            exported[path]=name
        return exported[path]
    return None

rows=[]
for unit in units:
    if unit["type"] not in (7,8):
        continue
    uid=unit["iname"]
    name=names.get(uid) or names.get(unit.get("base_unit_iname")) or uid
    name=re.sub(r"<[^>]*>","",name).strip() or uid
    tiers=[{key:stats[key] for key in fields+ailments if type(stats.get(key)) in (int,float)} for stats in unit.get("status",[])]
    for tier in tiers:
        if "cdh" in tier: tier["insta"]=tier.pop("cdh")
    item={"id":uid,"name":name,"tiers":tiers,"element":next(iter(unit.get("elem") or []),0),"species":unit.get("species",[])}
    icon=portrait(unit)
    if icon: item["icon"]=icon
    rows.append(item)
rows.sort(key=lambda row:(row["name"].casefold(),row["id"]))
payload={"source":{"table":"Unit","sha256":sha256(source.read_bytes()).hexdigest()},"enemies":rows}
Path("worker/damage-targets.json").write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":"))+"\n")
print(f"Indexed {len(rows)} enemy and boss records; {sum('icon' in r for r in rows)} with portraits.")
