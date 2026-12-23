#!/usr/bin/env python3
"""Fail if Workshop's staged/hosted data does not match an approved game archive."""
import argparse
import gzip
import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
LIVE = 'https://visions-workshop.compassionatebush5.chatgpt.site/api/v1/revision'

def table(z, name):
    data = json.loads(z.read('tables/'+name+'.json'))
    return {r['iname']: r for r in data}

def cache(name):
    return json.loads(gzip.decompress((ROOT/'worker/api-data'/f'{name}.json.gz').read_bytes()))

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive', type=Path, help='Confirmed post-patch game-data ZIP, not a proposal.')
    p.add_argument('--baseline-findings', type=Path, help='Compare exact findings against a previously reviewed audit; known findings are reported, not erased.')
    p.add_argument('--live', action='store_true', help='Also compare the live site fingerprint.')
    p.add_argument('--require-quest-source', action='store_true', help='Fail if no quest data table was exported. Does not verify quest grants by itself.')
    args = p.parse_args()
    digest = hashlib.sha256(args.archive.read_bytes()).hexdigest()
    meta = json.loads((ROOT/'worker/api-source.json').read_text())
    local = meta.get('sourceSha256')
    errors = []
    if digest != local:
        errors.append(f'Staged fingerprint mismatch: archive {digest}; staged {local}')
    units, abilities, effects = (cache(k) for k in ('units','abilities','effects'))
    mismatch = []
    tested = 0
    board_tested = 0
    with ZipFile(args.archive) as z:
        quest_files = sorted(x for x in z.namelist() if re.fullmatch(r'tables/[^/]*quest[^/]*\.json',x,re.I))
        if args.require_quest_source and not quest_files:
            errors.append('Quest source missing; character Master Ability unlock parity is not verifiable.')
        unit_src, skills, buffs, boards = (table(z,k) for k in ('Unit','Skill','Buff','UnitAbilityBoard'))
        visited_skills, visited_buffs = set(),set()
        def refs(v):
            if isinstance(v,str):
                if v in skills or v in buffs:
                    yield v
            elif isinstance(v,list):
                for x in v: yield from refs(x)
            elif isinstance(v,dict):
                for x in v.values(): yield from refs(x)
        def skill(s):
            if s in visited_skills: return
            visited_skills.add(s)
            src = skills.get(s)
            got = abilities.get(s)
            if not src or not got:
                mismatch.append((s,'missing mastery or linked ability'))
                return
            expected = {'self':src.get('s_buffs', []),'target':src.get('t_buffs', [])}
            if expected != got.get('effectIds'):
                mismatch.append((s,'effect recipient or pointer'))
            if {k:v for k,v in src.items() if k not in {'iname','s_buffs','t_buffs','motnm','effnm','cam_dir','voice','sound','icon'}} != got.get('data'):
                mismatch.append((s,'ability mechanics or upgrade changed'))
            for b in refs({k:v for k,v in src.items() if k!='iname'}):
                visit(b)
        def buff(b):
            if b in visited_buffs: return
            visited_buffs.add(b)
            src = buffs.get(b)
            got = effects.get(b)
            if not src or not got:
                mismatch.append((b,'missing mastery or linked effect'))
                return
            data = {k:v for k,v in src.items() if k!='iname'}
            if data != got.get('data'):
                mismatch.append((b,'effect mechanics or conditions changed'))
            for v in refs(data): visit(v)
        def visit(key):
            if key in skills: skill(key)
            elif key in buffs: buff(key)
        for uid, record in units.items():
            archived = unit_src.get(uid)
            if not archived:
                mismatch.append((uid,'unit missing from approved archive'))
                continue
            expected = list(dict.fromkeys(archived.get('mstskl', [])))
            actual = record.get('masteryAbilityIds', [])
            tested += len(expected)
            if expected != actual:
                mismatch.append((uid,'mastery slots',expected,actual))
            for sid in expected: skill(sid)
            board = boards.get(uid, {}).get('panels', [])
            expected_j25 = list(dict.fromkeys(row['value'] for row in board
                if row.get('get_job') == 1 and row.get('panel_effect_type') == 1 and row.get('need_level') == 25
                and skills.get(row.get('value'),{}).get('type') == 1))
            actual_j25 = record.get('formationAbilityIds',{}).get('j25',[])
            board_tested += len(expected_j25)
            if expected_j25 != actual_j25:
                mismatch.append((uid,'J25 board grants',expected_j25,actual_j25))
    known = set()
    if args.baseline_findings:
        before = json.loads(args.baseline_findings.read_text())
        if not isinstance(before.get('findings'),list) or before.get('findingCount')!=len(before['findings']):
            p.error('baseline audit must contain all findings, not a partial excerpt')
        known = {json.dumps(row,sort_keys=True) for row in before['findings']}
    new_findings = [row for row in mismatch if json.dumps(row,sort_keys=True) not in known]
    if new_findings:
        errors.append(f'{len(new_findings)} new or unreviewed mastery, linked-record or J25 mismatches.')
    live_hash = None
    if args.live:
        try:
            with urlopen(LIVE,timeout=15) as response:
                live = json.load(response)
            live_hash = live.get('snapshot',{}).get('sourceSha256')
            if live_hash != digest:
                errors.append(f'Live-site data is not this archive: {live_hash}')
        except (OSError,ValueError) as exc:
            errors.append(f'Live revision could not be verified: {exc}')
    print(json.dumps(dict(archive=digest,staged=local,live=live_hash,units=len(units),masterySlots=tested,J25Slots=board_tested,
                          questTables=quest_files,findings=mismatch,findingCount=len(mismatch),newFindingCount=len(new_findings),errors=errors),indent=2))
    return int(bool(errors))

if __name__ == '__main__':
    sys.exit(main())
