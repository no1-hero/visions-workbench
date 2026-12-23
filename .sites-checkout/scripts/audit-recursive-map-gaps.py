"""Group incomplete Map Browser actions by their reachable archive signatures.

Run from the repository with a roster audit and the private raw-table directory.
Presence of a signature is a work candidate, not proof that it caused a gap.
"""
import collections
import gzip
import json
import pathlib
import re
import sys

audit, raw = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
actions = json.loads(audit.read_text())['actions']
source_tables = ['Skill', 'Buff', 'SkillExc', 'BuffCustomCondition']
index = {}
for table in source_tables:
    for row in json.loads((raw / (table+'.json')).read_text()):
        if 'iname' in row:
            index[row['iname']] = (table, row)

families = {
    509:'Granted on-hit payloads', 559:'Timed linked payloads',
    512:'Follow-up attacks', 514:'Conditional triggers', 515:'After-revive triggers',
    516:'KO triggers', 564:'Turn/action event triggers',
    526:'Auras', 113:'Courage',104:'Reraise', 81:'Regen',
    183:'Attack/non-attack cast-time modifiers',184:'Attack/non-attack cast-time modifiers',
    190:'AP gain/cost modifiers',316:'AP gain/cost modifiers',
    364:'Proximity mitigation',365:'Proximity mitigation',532:'Wider-area mitigation',533:'Wider-area mitigation',
    142:'Buff/debuff removal', 83:'AP Auto-Restore', 112:'Quicken',
}
pat = re.compile(r'^(?:SK(?:E)?|[A-Z]*BUFF|BUFF)[_A-Z0-9]+$')
def references(value):
    if isinstance(value,str):
        if pat.fullmatch(value):
            yield value
    elif isinstance(value,list):
        for child in value:
            yield from references(child)
    elif isinstance(value,dict):
        for k,child in value.items():
            if k!='iname':
                yield from references(child)
def graph(root):
    seen = set()
    stack = [root]
    while stack:
        key=stack.pop()
        if key in seen:
            continue
        seen.add(key)
        item=index.get(key)
        if not item:
            yield ('missing',key,{})
            continue
        table,row=item
        yield table,key,row
        stack.extend(set(references(row))-seen)

public = json.load(gzip.open('worker/api-data/abilities.json.gz'))
units = json.load(gzip.open('worker/api-data/units.json.gz'))
def unit_name(key):
    u=units.get(key,{})
    return u.get('name') or u.get('nameEn') or ''
candidates = collections.defaultdict(dict)
missing = collections.defaultdict(set)
not_in_raw=[]
totals=collections.Counter()
for action in actions:
    if action['eligible'] and not action['partial']:
        continue
    stage='partial' if action['eligible'] else 'blocked'
    totals[stage]+=1
    aid=action['id']
    if aid not in index:
        not_in_raw.append(aid)
    sample=next((n for k in action['examples'] if (n:=unit_name(k))),None)
    evidence = collections.defaultdict(set)
    for table,key,row in graph(aid):
        if table=='missing':
            if key!=aid and key not in public:
                missing[key].add(aid)
            continue
        if table=='Skill' and row.get('pierce'):
            evidence['Piercing and line targeting'].add(('archive',None,None))
        if table=='Skill' and (row.get('move') or row.get('kback')):
            evidence['Forced movement and relocation'].add(('archive',None,None))
        if table=='SkillExc' and (row.get('serialSkill') or row.get('add_skill')):
            evidence['Sequences / added actions'].add(('archive',None,None))
        if table!='Buff':
            continue
        for k,t in row.items():
            if not re.fullmatch(r'type\d+',k):
                continue
            pos=k[4:]
            calc=row.get('calc'+pos)
            fam=families.get(t)
            if t in (95,517,518) and calc==31:
                fam='Buff/debuff removal'
            if t in (104,113) and calc==31:
                fam='Buff/debuff removal'
            if t in (84,85,86,87,88,89,90,91,92,96,97,98,99,100,101,102,502,549) and calc==30:
                fam='Status applications'
            if fam:
                evidence[fam].add((t,calc,row.get('timing')))
    for fam,sig in evidence.items():
        candidates[fam][aid]={'name':action['name'],'unit':sample,'stage':stage,'signatures':sorted(sig,key=str)}
totals_out = {}
for fam,rows in sorted(candidates.items(),key=lambda item:-len(item[1])):
    counts=collections.Counter(v['stage'] for v in rows.values())
    totals_out[fam]={'blocked':counts['blocked'],'partial':counts['partial'],'actions':list(rows.values())}
result={'coverage':dict(totals),'missingArchiveRoots':len(not_in_raw),'unresolvedReferencedRecords':len(missing),'families':totals_out}
if len(sys.argv)>3:
    pathlib.Path(sys.argv[3]).write_text(json.dumps(result,indent=2))
print(json.dumps({**result,'families':{k:{x:y for x,y in v.items() if x!='actions'} for k,v in totals_out.items()}},indent=2))
