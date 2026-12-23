
"""Read-only Workbench field-presence audit. No exports, writes, or gameplay claims."""
import argparse, collections, json, re
from pathlib import Path
from urllib.request import urlopen

ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('--expect-build',required=True)
ap.add_argument('--launcher',type=Path,help='Optional installed Launcher root, read only')
args=ap.parse_args()
url='http://127.0.0.1:4200/_offline/wotv-record-workbench/data'
def read():
    with urlopen(url,timeout=25) as reply:
        if reply.headers.get('x-workshop-local-revision')!=args.expect_build:
            raise RuntimeError('Local Workbench build changed or does not match.')
        return json.load(reply)
model=read()
TABLES=('Unit','Job','JobLvTbl','JobMaterialItem','UnitAbilityBoard','Skill','SkillExc','Buff',
        'BuffCustomCondition','Artifact','UnitExStarSkill','UnitExStarSkillSet','UnitExStarReincarnation')
def normalized(path):
    return '.'.join('[]' if type(x) is int else str(x) for x in path)
def leaves(raw,path=()):
    if isinstance(raw,dict):
        for k,v in raw.items():
            yield from leaves(v,(*path,k))
    elif isinstance(raw,list):
        if not raw: yield normalized(path)
        for i,v in enumerate(raw):
            yield from leaves(v,(*path,i))
    else: yield normalized(path)
def count(rows):
    a=collections.Counter()
    for r in rows:a.update(set(leaves(r)))
    return a
print('# Desktop Workbench native field inventory\n')
print(f"Local build {args.expect_build}; catalog {model['revision']}. Scope name: fields/record presence, not verified parity.\n")
print('Declared fields are candidates for scoped controls. They are not proof of saved edits, runtime use, or native validation. Runtime-only controls and raw derived display require separate acceptance evidence. Unmapped means unclassified, not unsupported.\n')
print('| Table | Native rows | Workbench rows | Native path families | Scoped raw path families | Declared exact path families |')
print('|---|---:|---:|---:|---:|---:|')
details=[]
for table in TABLES:
    scope=[r for r in model['records'].values() if r['table']==table]
    declared=collections.Counter()
    for r in scope:declared.update(set(normalized(f['path']) for f in r.get('fields',())))
    visible=count([r['raw'] for r in scope])
    orig=collections.Counter()
    n='—'
    if args.launcher is not None:
        src=args.launcher/'offline/extracted/masterparam'/f'{table}.json'
        if src.is_file():
            rows=json.loads(src.read_bytes())['items']
            n=len(rows); orig=count(rows)
    print(f'| {table} | {n} | {len(scope)} | {len(orig) if n!="—" else n} | {len(visible)} | {len(declared)} |')
    evidence=collections.Counter()
    entries=[]
    for family in sorted(set(orig)|set(visible)|set(declared)):
        buck=('declared preview candidate' if declared[family] else 'scope/raw only; semantics unclassified' if visible[family] else 'native outside scoped raw')
        evidence[buck]+=1
        entries.append((family,str(orig[family]) if n!='—' else '—',visible[family],declared[family],buck))
    details.append((table,entries))
for table,entries in details:
    if not entries:continue
    print(f'\n## {table}\n\n| Field path | Native rows | Scoped raw | Declared | Inventory status |\n|---|---:|---:|---:|---|')
    for family,n,r,d,buck in entries:
        print(f'| {family.replace("|", "&#124;")} | {n} | {r} | {d} | {buck} |')
if read()['revision']!=model['revision']:
    raise RuntimeError('Catalog revision changed while calculating.')
