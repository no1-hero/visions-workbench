"""Private Workbench stdin adapter. Export only; never writes into Launcher."""
import copy
import io
import json
import re
import runpy
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

PACKAGER = runpy.run_path(str(Path(__file__).with_name("package-wotv-edit-pack.py")))
CHECKER = PACKAGER["CHECKER"]
MAX_BODY = 6_000_000
MAX_META = 36_000
HASH = re.compile(r"[0-9a-f]{64}\Z")
BOARD_COST = "offline/extracted/masterparam/UnitMaterialItem.json"
MASTER = CHECKER["MASTER"]
# These display-only reads happen after the draft revision is computed.
POST_REVISION = {
    MASTER + "Line.json", MASTER + "UnitExStarUnlockTbl.json", MASTER + "UnitExStarRandom.json",
    "offline/server/server.py", MASTER + "ArtifactPassivesCondition.json",
    MASTER + "ArtifactEquipCondition.json",
}
# New records of these tables may be written from scratch, with no source row.
FROM_SCRATCH = {"Skill", "Buff", "SkillExc", "BuffCustomCondition"}


def fail(code, message, **details):
    print(json.dumps(dict(error=message, **details), ensure_ascii=True))
    return code


def game_update_notice(pinned, baseline, sources, rows):
    """Empty when the game data is what the Workbench was built from. After a
    game update, compare the source records this pack uses with today's."""
    drift = [path for path, expected in pinned.items()
             if (path.startswith(MASTER) or path in ("offline/content/names.json", "offline/content/published_version"))
             and baseline.files.get(path) != expected]
    if not drift:
        return ""
    if not isinstance(sources, dict):
        raise RuntimeError("The game was updated after this Workbench was built. Reload the page and export again.")
    changed, unknown = [], []
    for table, name in sorted({(r["table"], r["copy_of"]) for r in rows if r.get("copy_of")}):
        now = baseline.rows.get((table, name))
        if now is None:
            raise RuntimeError("The game no longer has " + table + " " + name + ", which this pack copies.")
        before = sources.get(table + ":" + name)
        if not isinstance(before, dict):
            unknown.append(table + " " + name)
        elif not CHECKER["exact"](before, now):
            changed.append(table + " " + name)
    def listed(items):
        return ", ".join(items[:12]) + (" and " + str(len(items) - 12) + " more" if len(items) > 12 else "")
    text = "The game was updated after this Workbench was built. The pack was checked against the current game data."
    if changed:
        text += " These source records have changed, and the TEST copies still have the older values: " + listed(changed) + "."
    if unknown:
        text += " These source records could not be compared: " + listed(unknown) + "."
    return text


def valid_hash(value):
    return isinstance(value, str) and HASH.fullmatch(value)


def native_table(pack, baseline, table):
    # Re-read the exact Launcher file, not a projected Workbench catalog.
    path=MASTER+table+".json"
    payload=baseline.read(path)
    envelope=CHECKER["decode"](payload)
    items=envelope.get("items") if isinstance(envelope,dict) else None
    if not isinstance(items,list):
        raise ValueError("Unknown native table envelope.")
    indexed={}
    repeated=set()
    for row in items:
        name=row["iname"]
        if name in indexed:
            repeated.add(name)
        indexed[name]=row
    # Preserve the native sequence verbatim as data, including unrelated
    # duplicate rows. Do not choose an arbitrary duplicate for an edited ID.
    for change in pack["changes"]:
        if change["table"]!=table:
            continue
        if change["iname"] in repeated:
            raise ValueError("Edited native identity is ambiguous.")
        row=indexed[change["iname"]]
        field,_=CHECKER["field_at"](row,change["field"])
        CHECKER["set_field"](row,field,change["after"])
    for proposal in pack["new_rows"]:
        if proposal["table"]!=table:
            continue
        if proposal["copy_of"] in repeated or proposal["iname"] in indexed:
            raise ValueError("Copied native identity is ambiguous.")
        original=baseline.rows[(table,proposal["copy_of"])]
        additions={k:v for k,v in proposal.items() if k not in ("table","copy_of")}
        items.append({**original,**additions})
    return json.dumps(envelope,ensure_ascii=False,allow_nan=False,separators=(",",":")).encode("utf-8")


TEXT = {t + suffix: t for t in ("Skill", "Unit", "Buff", "Job") for suffix in ("Name", "Expr")}
TEXT.update({"Artifact" + suffix: "Artifact" for suffix in ("Name", "Expr", "Flvr")})
IDENTITY = re.compile(r"[A-Za-z0-9_]{1,160}\Z")
MOD_ROOT = "data/offline-server/mods/"


def offline_bundle(pack, text, baseline, used, launcher, record_graph=None, notice=""):
    if not isinstance(text, dict) or not set(text).issubset(TEXT) or not used:
        raise ValueError("Invalid Offline text or table payload.")
    targets = {(r["table"], r["iname"]) for r in pack["new_rows"]}
    files = {}
    for table, values in sorted(text.items()):
        if not isinstance(values, dict) or not values:
            raise ValueError("Expected nonempty English text maps.")
        for key, value in values.items():
            if not IDENTITY.fullmatch(key) or (TEXT[table], key) not in targets or not isinstance(value, str) or not value.strip() or len(value) > 12000:
                raise ValueError("English key is not a string on a copied TEST record in this pack.")
        files[MOD_ROOT+"text/"+table+".json"] = json.dumps(values, ensure_ascii=False, allow_nan=False, sort_keys=True).encode("utf-8")
    for path in sorted(used):
        table = Path(path).stem
        if record_graph is None:
            files[MOD_ROOT+"masterparam/"+table+".json"] = native_table(pack, baseline, table)
        else:
            envelope=CHECKER["decode"](native_table({**pack,"new_rows":[]},baseline,table))
            existing={row.get("iname") for row in envelope["items"]}
            for entry in record_graph:
                if entry["table"]!=table:continue
                if entry["iname"] in existing:raise ValueError("Graph would overwrite an existing record.")
                envelope["items"].append(entry["raw"])
                existing.add(entry["iname"])
            files[MOD_ROOT+"masterparam/"+table+".json"]=json.dumps(envelope,ensure_ascii=False,allow_nan=False,separators=(",",":")).encode("utf-8")
    readme = ("Extract into the Tactician Launcher root, then restart updated Offline mode.\n"
              "Offline builds the game param and English text from the mods files in this ZIP.\n"
              "The ZIP by itself is not loaded; extract its contents. Online mode is unchanged.\n")
    files["README.txt"] = (readme + (notice + "\n" if notice else "")).encode()
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=4) as archive:
        for name, payload in sorted(files.items()):
            archive.writestr(name, payload)
    result = out.getvalue()
    with zipfile.ZipFile(io.BytesIO(result)) as archive:
        if set(archive.namelist()) != set(files) or any(archive.read(k) != v for k, v in files.items()):
            raise ValueError("The archive does not match the validated table and text payload.")
    launcher = Path(launcher)
    checker = launcher / "offline/server/check_mods.py"
    python = launcher / "offline/python/python.exe"
    if not checker.is_file() or not python.is_file():
        raise RuntimeError("Update Offline: the Launcher mod checker is not installed.")
    with tempfile.TemporaryDirectory(prefix="workbench-offline-check-") as directory:
        path = Path(directory) / "pack.zip"
        path.write_bytes(result)
        checked = subprocess.run([str(python), "-I", "-B", str(checker), str(path), "--base", str(launcher / "offline/extracted/masterparam")],
                                 cwd=directory, capture_output=True, encoding="utf-8", errors="replace", timeout=35)
        if checked.returncode != 0:
            errors = [line for line in checked.stdout.splitlines() if line.startswith("ERROR")]
            raise RuntimeError("Launcher checker rejected this ZIP: " + " ".join(errors[:5] or checked.stdout.splitlines()[:2])[:1200])
    return result


def export_issue(error, pack):
    at = str(error.get("at", ""))[:160]
    detail = str(error.get("detail", ""))[:700]
    data = dict(code=str(error.get("code", ""))[:64], at=at, detail=detail)
    point = re.fullmatch(r"(changes|new_rows|text)\[(\d+)\]", at)
    if point:
        group, i = point[1], int(point[2])
        rows = pack[group]
        if i < len(rows) and isinstance(rows[i], dict):
            row = rows[i]
            for k in ("table", "iname", "field"):
                if isinstance(row.get(k), str):
                    data[k] = row[k][:160]
    field = re.match(r"([A-Za-z]+):([A-Za-z0-9_]+)\.([A-Za-z0-9_.\[\]]+)(?:[:=])", detail)
    if field:
        data.update(table=field[1], iname=field[2], field=field[3])
    return data


def prune_unattached_graph(raw_graph,pack,text,baseline):
    """Project only attached new rows; never edit a draft, source, or existing row."""
    if not isinstance(raw_graph,list) or any(not isinstance(x,dict) or set(x)!={"table","iname","copy_of","raw"} or not isinstance(x["raw"],dict) or not isinstance(x["iname"],str) or not isinstance(x["table"],str) for x in raw_graph):
        return raw_graph,pack,text
    new={(x["table"],x["iname"]):x["raw"] for x in raw_graph}
    # Do not turn malformed/duplicate/overwriting requests into success by pruning.
    if len(new)!=len(raw_graph) or set(new)&set(baseline.rows) or {(x.get("table"),x.get("iname")) for x in pack["new_rows"]}!=set(new):
        return raw_graph,pack,text
    if any(x["raw"].get("iname")!=x["iname"] or x["copy_of"] is not None and (x["table"],x["copy_of"]) not in baseline.rows for x in raw_graph):
        return raw_graph,pack,text
    combined={**baseline.rows,**new};affected=set(new)
    for change in pack["changes"]:
        if not isinstance(change,dict):return raw_graph,pack,text
        key=(change.get("table"),change.get("iname"))
        if key not in baseline.rows:return raw_graph,pack,text
        try:
            path,before=CHECKER["field_at"](baseline.rows[key],change["field"])
            if not CHECKER["exact"](before,change["before"]):return raw_graph,pack,text
            if key not in affected:combined[key]=copy.deepcopy(baseline.rows[key])
            CHECKER["set_field"](combined[key],path,change["after"]);affected.add(key)
        except (ValueError,TypeError,KeyError):return raw_graph,pack,text
    graph={**baseline.base_graph,**baseline.graph(combined,affected)}
    # Preserve explicit standalone item roots as well as actual unit roots.
    # Exact raw references to new inames are conservatively retained even if a
    # newer table schema is not indexed by the older graph utility.
    by_name={}
    for key in new:by_name.setdefault(key[1],set()).add(key)
    for key in affected:
        for path,value in CHECKER["leaves"](combined[key]):
            if isinstance(value,str):graph[key].update(by_name.get(value,set()))
    queue=[key for key in graph if key[0]=="Unit"]+[key for key in new if key[0]=="Artifact"]
    keep=set()
    while queue:
        key=queue.pop()
        if key in keep:continue
        keep.add(key);queue.extend(graph.get(key,set())-keep)
    removed=set(new)-keep
    if not removed:return raw_graph,pack,text
    filtered=[x for x in raw_graph if (x["table"],x["iname"]) not in removed]
    result={**pack,"new_rows":[x for x in pack["new_rows"] if (x["table"],x["iname"]) not in removed]}
    if isinstance(text,dict):
        text={table:{k:v for k,v in values.items() if (TEXT.get(table),k) not in removed} if isinstance(values,dict) else values for table,values in text.items()}
        text={table:values for table,values in text.items() if values}
    return filtered,result,text


def graph_validate(raw_graph, pack, baseline, pinned):
    """Validate a complete native copied-record graph without widening original-record permissions."""
    if not isinstance(raw_graph,list) or not raw_graph or len(raw_graph)>CHECKER["MAX_ENTRIES"]:
        raise RuntimeError("Missing or oversized materialized TEST graph.")
    allowed=CHECKER["TABLES"]
    seen=set(); new={}; provenance={}; affected={}; canonical=[]; omitted=[]
    source_rows=baseline.rows
    for entry in raw_graph:
        if not isinstance(entry,dict) or set(entry)!={"table","copy_of","iname","raw"}:
            raise RuntimeError("Malformed materialized row.")
        t,source,n,raw=(entry[k] for k in ("table","copy_of","iname","raw"))
        scratch=source is None and t in FROM_SCRATCH
        if t not in allowed or not scratch and (not isinstance(source,str) or (t,source) not in source_rows):
            raise RuntimeError("A copied "+str(t)+" row has no approved native source.")
        if not isinstance(n,str) or not CHECKER["ID"].fullmatch(n) or not isinstance(raw,dict) or raw.get("iname")!=n:
            raise RuntimeError("Invalid materialized TEST identity.")
        key=t,n
        if key in seen or key in source_rows:
            raise RuntimeError("A TEST row would duplicate or overwrite an existing native record.")
        if MASTER+t+".json" not in pinned:raise RuntimeError("A graph table was not included in the pinned Tactician inputs.")
        seen.add(key);new[key]=raw;affected[key]="recordGraph"
        if not scratch:provenance[key]=(t,source)
        old={} if scratch else source_rows[t,source]
        if t=="Unit":
            suffix=n[len(source):] if n.startswith(source) else ""
            if not (CHECKER["CLONE_NAME"].search(n) or re.fullmatch(r"[1-9]\d*",suffix)):
                raise RuntimeError("A copied Unit must use an independent TEST identity.")
        # Every field must be established by at least one native row in the same table.
        extras=set(raw)-set(old)
        if extras:
            native_fields=set().union(*(row.keys() for (table,_),row in source_rows.items() if table==t))
            if not extras<=native_fields:raise RuntimeError("Unknown native fields in "+t+": "+", ".join(sorted(extras-native_fields)))
        # Numeric range and type/calc examples are observations, not legality constraints.
        # The actual checker runs on the finished ZIP, after ownership and link checks.
        diff={k:v for k,v in raw.items() if k!="iname" and (k not in old or not CHECKER["exact"](old[k],v))}
        missing=sorted(set(old)-set(raw))
        if missing:omitted.append({"table":t,"iname":n,"removed_fields":missing})
        canonical.append({"table":t,**({} if scratch else {"copy_of":source}),"iname":n,**diff})
    if {(x.get("table"),x.get("iname")) for x in pack["new_rows"]}!=set(new):raise RuntimeError("The materialized graph does not cover every proposed new record.")
    # This supplemental native table is append-only here. An owner gate must
    # belong to exactly one newly copied item and one independently copied unit.
    for (t,n),condition in new.items():
        if t != "ArtifactPassivesCondition":continue
        owners=condition.get("units")
        parents=[(key,item) for key,item in new.items() if key[0]=="Artifact" and n in (item.get("passives_condition") or [])]
        if len(parents)==1 and parents[0][1].get("trust")==1:
            # A TMR's own passive: it comes first at all five ranks and works for the listed units.
            key,item=parents[0]
            ranks=[item.get(f"skl{j}") or [] for j in range(1,6)]
            if set(condition)!={"iname","units"} or not isinstance(owners,list) or not owners or any(
                not isinstance(u,str) or ("Unit",u) not in new and ("Unit",u) not in source_rows for u in owners):
                raise RuntimeError("The new TMR passive needs a list of existing units.")
            if item["passives_condition"]!=[n] or any(len(rank)<2 or rank[0]!=ranks[0][0] for rank in ranks) or ("Skill",ranks[0][0]) not in new:
                raise RuntimeError("The new TMR passive must be the first ability at each rank.")
            continue
        if set(condition)!={"iname","units"} or not isinstance(owners,list) or len(owners)!=1 or not isinstance(owners[0],str) or (
            "Unit",owners[0]) not in new or len(parents)!=1:
            raise RuntimeError("Expected one TEST item and one TEST wearer for the new equipment passive gate.")
        key,item=parents[0]
        original=source_rows[provenance[key]]
        unit_original=provenance[("Unit",owners[0])][1]
        if item.get("trust")==1 or item.get("equip")!=original.get("equip") or (
            CHECKER["exact"](item["passives_condition"],[n]+(original.get("passives_condition") or [])) is False):
            raise RuntimeError("The TEST passive must leave original equipment restrictions and gates in order.")
        ranks=[item.get(f"skl{j}") for j in range(1,6)]
        if any(not isinstance(rank,list) or not rank for rank in ranks) or any(rank[0]!=ranks[0][0] for rank in ranks):
            raise RuntimeError("The TEST passive must be the first added grant at each native rank.")
        passive=new.get(("Skill",ranks[0][0]),{})
        links=passive.get("s_buffs") or []
        wrapper=new.get(("Buff",links[0]),{}) if len(links)==1 else {}
        child=new.get(("Skill",wrapper.get("id1")),{})
        if passive.get("type")!=6 or wrapper.get("type1")!=547 or wrapper.get("calc1")!=30 or not child:
            raise RuntimeError("Expected an owned non-damaging-action graph for the new passive gate.")
        if not unit_original or any(not new.get(("Buff",b)) for b in child.get("t_buffs",[])) or not child.get("t_buffs"):
            raise RuntimeError("Expected an owned payoff linked from the equipment trigger.")
    for (t,n),condition in new.items():
        if t != "ArtifactEquipCondition":continue
        if sum(key[0]=="Artifact" and item.get("equip")==n for key,item in new.items())!=1:
            raise RuntimeError("A new equip limit must belong to exactly one TEST item.")
        for field,table in (("units","Unit"),("jobs","Job")):
            for name in condition.get(field) or []:
                if (table,name) not in new and (table,name) not in source_rows:
                    raise RuntimeError("The new equip limit lists a "+table+" that does not exist: "+str(name))
    combined={**source_rows,**new};after_graph={**baseline.base_graph,**baseline.graph(combined,affected)}
    owners=baseline.owners(after_graph);allowed_units=set(baseline.scope)|{n for t,n in new if t=="Unit"}
    for key in new:
        reach=owners.get(key,set())
        # A new, currently unattached record is not a dangling link. Preserve
        # the authored row. Keep independent receiving-unit ownership and the
        # original-owner protection where real references exist.
        protected=reach-allowed_units
        if protected or len(reach)>1:
            raise RuntimeError("Workbench scope: new "+key[0]+" record has protected or multiple receiving-unit owners: "+key[1]+" ("+", ".join(sorted(reach))+")")
        if key[0]=="Unit" and ("UnitAbilityBoard",provenance[key][1]) in source_rows and ("UnitAbilityBoard",key[1]) not in new:
            raise RuntimeError("A new TEST Unit requires its own matching board.")
        errors=CHECKER["native_record_errors"](key[0],new[key],combined)
        if errors:raise RuntimeError(errors[0])
        if key[0]=="UnitAbilityBoard":
            original=source_rows[provenance[key]]
            if [p.get("panel_id") for p in original.get("panels",[])]!=[p.get("panel_id") for p in new[key].get("panels",[])]:
                raise RuntimeError("Copied board panel order differs from the native source.")
    if pack["changes"]:
        errors=CHECKER["validate"]({**pack,"new_rows":[],"text":[]},baseline,allow_native_tmr=True)
        if errors:raise RuntimeError("Existing TEST row changes did not validate: "+str(errors[0].get("detail","")))
    return {**pack,"new_rows":sorted(canonical,key=lambda x:(x["table"],x["iname"]))},omitted


def graph_maintainer_zip(pack, record_graph, text, omitted, baseline, used, launcher, notice=""):
    # Validate actual native full tables using Orphen's current check_mods.py.
    # New-row copy_of diffs cannot encode removal of fields; preserve full rows
    # separately in a clearly labelled handoff rather than silently dropping them.
    offline_bundle(pack,text,baseline,used,launcher,record_graph)
    payload={**pack,"author":pack.get("author") or "Visions Workshop"}
    if notice:payload['notes']+=' '+notice
    if omitted:payload['notes']+=' Exact full rows and removed-field lists are in materialized-records.json; the copy_of delta alone cannot represent those field removals.'
    out=io.BytesIO()
    with zipfile.ZipFile(out,"w",compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr("edit-pack.json",json.dumps(payload,ensure_ascii=False,indent=2))
        if omitted or text:
            z.writestr("materialized-records.json",json.dumps({"records":record_graph,"removed_fields":omitted,"text":text},ensure_ascii=False,indent=2))
    return out.getvalue()


def command():
    try:
        metadata = sys.stdin.buffer.readline(MAX_META + 1)
        envelope = sys.stdin.buffer.read(MAX_BODY + 1)
        if not metadata.endswith(b"\n") or len(metadata) > MAX_META or len(envelope) > MAX_BODY:
            return fail(10, "Request exceeded the local size limit.")
        active = CHECKER["decode"](metadata)
        incoming = CHECKER["decode"](envelope)
        sources = incoming.pop("sources", None) if isinstance(incoming, dict) else None
        if not isinstance(incoming, dict) or set(incoming) not in ({"revision", "pack"}, {"revision", "pack", "nativeTable"}, {"revision", "pack", "nativeOnly"}, {"revision", "pack", "offlineText"}, {"revision","pack","offlineText","recordGraph"}, {"revision","pack","graphText","recordGraph"}) or not isinstance(incoming["pack"], dict):
            return fail(10, "Expected a Workbench revision and one edit-pack object.")
        if "nativeOnly" in incoming and incoming["nativeOnly"] is not True:
            return fail(10, "Native-only validation must be explicitly true.")
        bundle = "offlineText" in incoming
        record_graph=incoming.get("recordGraph")
        native_only=incoming.get("nativeOnly") is True
        table=incoming.get("nativeTable")
        if "nativeTable" in incoming and (not isinstance(table,str) or table not in CHECKER["EDIT"]|{"Artifact"}):
            return fail(10, "Expected an eligible edited native table.")
        revision = active.get("revision")
        if not valid_hash(revision) or incoming["revision"] != revision:
            return fail(11, "Workbench source revision changed. Refresh before trying again.")
        manifest = active.get("hashes")
        if not isinstance(manifest, dict) or not manifest or not all(valid_hash(v) for v in manifest.values()):
            return fail(13, "The active Workbench source manifest is unavailable.")
        if CHECKER["sha"](json.dumps({p: h for p, h in manifest.items() if p not in POST_REVISION}, sort_keys=True).encode()) != revision:
            return fail(13, "The active source manifest does not match the Workbench revision.")
        pack = incoming["pack"]
        for key in ("changes", "new_rows", "text"):
            if not isinstance(pack.get(key), list):
                return fail(10, "Edit-pack changes, new_rows and text must be arrays.")
        if pack["text"]:
            return fail(12, "English text export is held until an exact verified localization baseline is wired.")
        raw = json.dumps(pack, ensure_ascii=True, allow_nan=False, separators=(",", ":")).encode()
        if len(raw) > CHECKER["MAX_PACK"]:
            return fail(10, "Edit-pack JSON exceeds the local checker limit.")
        used = {MASTER + row["table"] + ".json" for key in ("changes", "new_rows") for row in pack[key]
                if isinstance(row, dict) and isinstance(row.get("table"), str)}
        if record_graph is not None and isinstance(record_graph,list):
            used|={MASTER+x["table"]+".json" for x in record_graph if isinstance(x,dict) and isinstance(x.get("table"),str)}
        if table and MASTER+table+".json" not in used:
            return fail(12, "Only files changed by this complete edit pack can be downloaded.")
        pinned = manifest
        if not used.issubset(pinned):
            return fail(12, "An edited table isn't pinned by the active Workbench snapshot.")
        for must in (MASTER + "Unit.json", "offline/content/names.json", "offline/content/published_version"):
            if must not in pinned:
                return fail(13, "Required native identity files are missing from the active snapshot.")
    except (ValueError, TypeError, RecursionError, KeyError):
        return fail(10, "Malformed or ambiguous Workbench request JSON.")
    try:
        baseline = CHECKER["Baseline"](sys.argv[1])
        if not baseline.files.get(BOARD_COST):
            return fail(13, "The Launcher has no board material table.")
        notice = game_update_notice(pinned, baseline, sources, [x for x in (record_graph or pack["new_rows"]) if isinstance(x, dict) and isinstance(x.get("table"), str) and isinstance(x.get("copy_of"), str)])
        if record_graph is not None:
            graph_text=incoming.get("offlineText" if bundle else "graphText",{})
            if not isinstance(graph_text,dict):raise RuntimeError('Invalid graph English text.')
            record_graph,pack,graph_text=prune_unattached_graph(record_graph,pack,graph_text,baseline)
            used={MASTER+x["table"]+".json" for key in ("changes","new_rows") for x in pack[key]}
            pack,omitted=graph_validate(record_graph,pack,baseline,pinned)
            if bundle:
                result=offline_bundle(pack,graph_text,baseline,used,sys.argv[1],record_graph,notice)
            else:
                result=graph_maintainer_zip(pack,record_graph,graph_text,omitted,baseline,used,sys.argv[1],notice)
            baseline.latest()
            if notice:sys.stderr.write(json.dumps({"notice":notice}))
            sys.stdout.buffer.write(result)
            return 0
        # Older delta-only export routes use the same pruning projection when
        # native source rows are available; malformed records go to validation unchanged.
        if pack["new_rows"] and all(isinstance(x,dict) and isinstance(x.get("table"),str) and isinstance(x.get("copy_of"),str) and isinstance(x.get("iname"),str) and (x["table"],x["copy_of"]) in baseline.rows for x in pack["new_rows"]):
            legacy_graph=[{k:x[k] for k in ("table","copy_of","iname")}|{"raw":{**baseline.rows[x["table"],x["copy_of"]],**{k:v for k,v in x.items() if k not in ("table","copy_of")}}} for x in pack["new_rows"]]
            _,pack,legacy_text=prune_unattached_graph(legacy_graph,pack,incoming.get("offlineText",{}),baseline)
            if bundle:incoming["offlineText"]=legacy_text
            used={MASTER+x["table"]+".json" for key in ("changes","new_rows") for x in pack[key]}
            raw=json.dumps(pack,ensure_ascii=True,allow_nan=False,separators=(",",":")).encode()
        if native_only or table or bundle:
            errors = CHECKER["validate"](pack, baseline, allow_native_tmr=True)
            result = b'{"nativeOnly":true}' if native_only else None
        else:
            result, errors = PACKAGER["build"](raw, baseline, baseline.fingerprint)
        if errors:
            # Do not emit unbounded error data from arbitrary draft values.
            return fail(12, "The local checker rejected this edit pack.",
                        errors=[export_issue(e, pack) for e in errors[:30]])
        if bundle:
            result = offline_bundle(pack, incoming["offlineText"], baseline, used, sys.argv[1], notice=notice)
        if table:
            path=MASTER+table+".json"
            result=native_table(pack,baseline,table)
        baseline.latest()
    except subprocess.TimeoutExpired:
        return fail(13, "The Launcher mod checker timed out.")
    except RuntimeError as exc:
        return fail(12, str(exc))
    except ValueError as exc:
        if str(exc) == "No proposed changes to package":
            return fail(12, "No proposed changes to package.")
        return fail(13, "The local checker could not verify the Tactician baseline.")
    except (KeyError, TypeError, OSError, RecursionError):
        return fail(13, "The live Tactician baseline could not be verified locally.")
    if notice:sys.stderr.write(json.dumps({"notice":notice}))
    sys.stdout.buffer.write(result)
    return 0


if __name__ == "__main__":
    sys.exit(command())

