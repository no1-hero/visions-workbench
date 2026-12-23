"""Match supplied unit portraits to server IDs and prepare optimized site assets."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile
from PIL import Image

upload, portraits = map(Path, sys.argv[1:3])
recovered = Path(sys.argv[3]) if len(sys.argv)>3 else None
assets = Path("worker/art")
assets.mkdir(exist_ok=True)
read = lambda path: json.loads(path.read_text())
roster = read(Path("worker/roster.json"))
with ZipFile(upload / "wotv-data-tables.zip") as archive:
    server = {row["iname"]: row for row in json.loads(archive.read("tables/Unit.json"))}

ancillary = {}
for filename in ("_.forListing.json", "Wotv-Calc Units.json"):
    for row in read(upload / filename)["units"]:
        ancillary[row["dataId"]] = row

# Vision Card art shares some filenames with unit art. Require a unit-side match.
card_images = {
    row.get("image", "").lower() for row in read(upload / "Wotv-Calc VCs.json")["cards"]
    if isinstance(row.get("image"), str)
}
custom = {
    "UN_LW_P_MONT_10": ("Leonis", "Mont, Guardian of Leonis"),
    "UN_LW_P_STRN_10": ("Leonis", "Sterne, the Lion's Blade"),
    "UN_FF15_P_GLDS": ("Final Fantasy XV", "Gladiolus"),
    "UN_FF15_P_IGNS": ("Final Fantasy XV", "Ignis"),
    "UN_FF15_P_NCTT": ("Final Fantasy XV", "Noctis (TEST)"),
    "UN_FF15_P_PRMT": ("Final Fantasy XV", "Prompto (TEST)"),
    "UN_FF15_P_ARNT": ("Final Fantasy XV", "Aranea (TEST)"),
    **{key: ("Final Fantasy XV", None) for key in ("UN_FF15_P_NCTS", "UN_FF15_P_PRMP", "UN_FF15_P_ARNA")},
    **{key: ("Persona 5", None) for key in ("UN_PRS5_P_JOKR", "UN_PRS5_P_QUEN", "UN_PRS5_P_VOLT")},
    "UN_FF1_P_WROL": ("Final Fantasy", None),
}
banners = {}
prepared = set()
verified_portraits = {
    "UN_LW_P_MONT_10": "lapsmont_03",
    "UN_LW_P_STRN_10": "lapsstrn_02",
    "UN_ADSN_P_ADSN": "adsnadsn",
    "UN_LW_P_ESTR": "lapsestr",
    "UN_LW_P_RSNC_01": "lapsrsnc_01",
    "UN_LW_P_SLVE": "lapsslve",
    "UN_TOMB_P_LARA": "tomblara",
}
large = {"lapsmont_03","lapsstrn_02","prs5jokr","prs5quen","prs5volt","ff01wrol","ff15arna","ff15ncts","ff15prmp"}
for page in roster:
    identifier = page["slug"].upper().replace("-", "_")
    meta = ancillary.get(identifier, {})
    raw = server[identifier]
    verified = verified_portraits.get(identifier)
    name = verified or str(meta.get("image") or raw.get("charaId") or "").lower()
    file = portraits / (name + "_card.webp")
    if not file.is_file() and verified and recovered:
        file = recovered / (name+".webp")
    group, title = custom.get(identifier, ("", None))
    if file.is_file() and (verified or meta or name not in card_images or identifier in custom):
        target = name + ".webp"
        if target not in prepared:
            with Image.open(file) as portrait:
                side = 132 if name in large else 98
                portrait.thumbnail((side, side), Image.Resampling.LANCZOS)
                portrait.save(assets / target, "WEBP", quality=68 if name in large else 57, method=2)
            prepared.add(target)
    else:
        target = ""
    row = {"art":target,"group":group,"title":title}
    if target or group:
        banners[page["slug"]] = row
for badge in upload.glob("*_32.webp"):
    (assets / badge.name).write_bytes(badge.read_bytes())
Path("worker/visuals.json").write_text(json.dumps(banners, ensure_ascii=False, separators=(",", ":")) + "\n")
print(sum(bool(row["art"]) for row in banners.values()), "portraits matched")
print("Custom units without a supplied portrait:", [key for key,row in banners.items() if row["group"] and not row["art"]])
