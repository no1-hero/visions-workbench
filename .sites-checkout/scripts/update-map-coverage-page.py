"""Build the public Map Browser coverage snapshot from a completed roster audit.

Usage: python scripts/update-map-coverage-page.py AUDIT.json [--source LABEL]
Rows are deduplicated by resolved action, and raw archive IDs stay out of the deliverable.
"""
import argparse
import collections
import datetime
import gzip
import json
import pathlib
import re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('audit', type=pathlib.Path)
parser.add_argument('--source', default='Staged Workshop audit')
args = parser.parse_args()
target = pathlib.Path('worker/map-coverage-page-data.json')
load = lambda n: json.load(gzip.open('worker/api-data/' + n + '.json.gz'))
audit = json.loads(args.audit.read_text())
summary = audit['summary']
actions = {r['id']: r for r in audit['actions']}
if len(actions) != summary['actions'] or summary['resolved'] != summary['configs'] or not actions:
    raise SystemExit('The full roster audit is incomplete; keeping the prior public snapshot.')
units, ability, subjobs = load('units'), load('abilities'), load('subjob-sources')
jobs = collections.defaultdict(set)
place = collections.defaultdict(set)
secondary = collections.defaultdict(set)
representative = {}
def job_name(row):
    name = row.get('name', '').strip()
    return name if name and name != row.get('id') and not name.startswith('JB_') else 'Unnamed job'
def label(name):
    return 'Unnamed archived action' if not name or re.match(r'^(SK|BUFF|SKE)_', name) else name
for uid, unit in units.items():
    for row in unit['jobs']:
        jobs[job_name(row)].add(re.sub(r'\s*\(TEST\)\s*$', '', unit['name'], flags=re.I).casefold())
    by_job = unit.get('abilityJobIndices', {})
    resolved = unit.get('resolvedAbilityIds', {})
    main = unit.get('formationAbilityIds', {})
    base_ids = set(unit.get('abilityIds', [])) | set(resolved) | set(main.get('mainActives', []))
    for base in sorted(base_ids):
        ID = resolved.get(base, base)
        if ID not in actions:
            continue
        representative.setdefault(ID, unit['name'])
        if base == main.get('limit') or ability.get(base, {}).get('data', {}).get('type') != 1:
            continue
        indexes = set(subjobs.get(uid, {}).get(base, []))
        if by_job.get(base):
            indexes.add(by_job[base])
        for idx in indexes:
            if 1 <= idx <= len(unit['jobs']):
                name = job_name(unit['jobs'][idx - 1])
                place[ID].add(name)
                if idx > 1:
                    secondary[ID].add(name)
other = 'Limit Bursts, normal attacks & other sources'
names = sorted({n for v in place.values() for n in v}, key=str.casefold)+[other]
ids = {n:i for i,n in enumerate(names)}
# The base action and initial variant of Steal are outside simulator scope.
# Match exact archive IDs, not strings like Steal Time or Steal Heart.
excluded_ids = {'SK_LW_THI_M_1', 'SK_LW_THI_M_1_INIT'}
raw_status = lambda r: 2 if not r['eligible'] else 1 if r['partial'] else 0
assert sum(raw_status(r)==2 for r in actions.values())==summary['alwaysBlocked']
assert sum(raw_status(r)==1 for r in actions.values())==summary['partlyModeled']
records = [[label(row['name']),3 if ID in excluded_ids else raw_status(row),
            sorted(ids[n] for n in place.get(ID,{other})),
            sorted(ids[n] for n in secondary.get(ID,[])),
            representative.get(ID) or next((units[x]['name'] for x in row['examples'] if x in units), '')]
           for ID,row in sorted(actions.items(),key=lambda kv:(kv[1]['name'].casefold(),kv[0]))]
count = collections.Counter(r[1] for r in records)
assert count[3] == len(actions.keys() & excluded_ids)
assert sum(count.values()) == summary['actions']
families=[[name,int(len(jobs[name])>1),*(sum(i in r[2] and r[1]==s for r in records) for s in (2,1,0))]
          for i,name in enumerate(names)]
open_families=sum((b+p)>0 for _,_,b,p,_ in families[:-1])
shared_open=sum(shared and (b+p)>0 for _,shared,b,p,_ in families[:-1])
checkpoint={'source':args.source,'auditedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
 'totals':[len(records)-count[3],count[2],count[1],summary['smokePassed'],summary['smokeCases']],
 'exclusions':count[3],
 'openFamilies':open_families,'sharedOpen':shared_open,'families':families,'actions':records}
old=json.loads(target.read_text()) if target.exists() else {}
if all(old.get(k)==checkpoint[k] for k in ('totals','exclusions','families','actions','source')):
    print('Coverage unchanged; prior snapshot remains.'); raise SystemExit(0)
history=list(old.get('history',[]))
if old.get('totals'):history.insert(0,[old['auditedAt'],old['totals'][1],old['totals'][2],old['openFamilies'],old['sharedOpen'],'exclusions' in old])
checkpoint['history']=history[:12]
target.write_text(json.dumps(checkpoint,ensure_ascii=False,separators=(',',':'))+'\n')
print(f"Wrote {len(actions)-count[3]:,} in-scope actions and {count[3]} exclusions; {open_families} open job families ({shared_open} shared).")
