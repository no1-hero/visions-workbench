"""Record distinct work windows and verified action transitions across the overnight passes."""
import collections
import json
import pathlib
import sys

ledger_path=pathlib.Path(sys.argv[1])
baseline=json.loads(pathlib.Path(sys.argv[2]).read_text())
after=json.loads(pathlib.Path(sys.argv[3]).read_text())
start_version,end_version,scheduled_at=sys.argv[4:7]
manual_scope=sys.argv[7] if len(sys.argv)>7 else None
full_review='--all' in sys.argv[8:]
ledger=json.loads(ledger_path.read_text()) if ledger_path.exists() else {'passes':[]}
if any(x['scheduledAt']==scheduled_at for x in ledger['passes']):
    raise SystemExit('This run already has a ledger entry.')
processed={action['id'] for run in ledger['passes'] if not run.get('fullReview') for action in run['batch']}
all_prev={r['id']:r for r in baseline['actions']}
all_after={r['id']:r for r in after['actions']}
def state(action):
    return 'blocked' if not action['eligible'] else 'partial' if action['partial'] else 'modeled'
def description(action):
    return action.get('partialReasons') if state(action)=='partial' else action.get('blockerReasons') if state(action)=='blocked' else None
incomplete=[act for act in baseline['actions'] if state(act)!='modeled']
components=baseline.get('unverifiedComponents',{})
def score(act):
    rows=components.get(act['id'],[])
    if manual_scope and 'CT' in manual_scope:
        return max((4 if x['effect']=='CT' else 3 if x['phase']=='before-damage' and 'Piercing Rate' in x['effect'] else 1 for x in rows), default=1)
    if manual_scope:
        return 3 if any(x['phase']=='on-hit' and x['effect'] in ('Poison','Sleep','Slow','Stun','Immobilize','Disable','Doom') for x in rows) else 1
    if any(x['effect']=='Doom' for x in rows):return 4
    if any(x['phase'] in ('before-damage','on-hit') and x['effect'] in ('DEF','SPR','Area Attack Res','Unit Attack Res','AGI','Slash Res','Pierce Res','Ice Res') for x in rows):return 3
    if any(x['phase'] in ('before-damage','on-hit') for x in rows):return 2
    return 1
pending=[a for a in incomplete if a['id'] not in processed]
window=sorted(incomplete,key=lambda x:x['id']) if full_review else sorted(pending or incomplete,key=lambda x:(-score(x),x['id']))[:100]
def entry(row):
    nxt=all_after.get(row['id'])
    result={'id':row['id'],'name':row['name'],'before':state(row),'after':state(nxt) if nxt else 'not-audited'}
    if nxt and state(nxt)!='modeled':
        result['remaining']=description(nxt) or [c['effect'] for c in after.get('unverifiedComponents',{}).get(row['id'],[])[:5]]
    return result
batch=list(map(entry,window))
touched={row['id'] for row in window}
effect_deltas=[entry(row) for row in incomplete if row['id'] in all_after and state(all_after[row['id']])!=state(row)]
regressions=[{'id':old['id'],'name':old['name'],'after':state(all_after[old['id']])} for old in baseline['actions'] if state(old)=='modeled' and old['id'] in all_after and state(all_after[old['id']])!='modeled']
scope=('deterministic pre-hit and on-hit stat debuffs; timed Doom with Courage and Reraise'
       if not ledger['passes'] else manual_scope or 'shared audited components')
run={'run':len(ledger['passes'])+1,'scheduledAt':scheduled_at,'from':start_version,'to':end_version,'scope':scope,
     'beforeCounts':{k:baseline['summary'][k] for k in ('alwaysBlocked','partlyModeled','actions')},
     'afterCounts':{k:after['summary'][k] for k in ('alwaysBlocked','partlyModeled','actions','smokePassed','smokeBlocked')},
     'batchOutcome':dict(collections.Counter(row['after'] for row in batch)),
     'batch':batch,'extraFamilyTransitions':[row for row in effect_deltas if row['id'] not in touched],
     'regressions':regressions}
if manual_scope:run['trigger']='manual'
if full_review:run['fullReview']=True
ledger['passes'].append(run)
ledger_path.parent.mkdir(parents=True,exist_ok=True)
# Keep one record per line without repeating indentation for every action.
# The source host limits each uncompressed Git object to 32 MiB.
rendered='{\n  "passes": [\n    '+',\n    '.join(json.dumps(item,separators=(',',':'),ensure_ascii=False) for item in ledger['passes'])+'\n  ]\n}\n'
if len(rendered.encode())>=30*1024*1024:
    raise SystemExit('Compact parity ledger is nearing the Git object limit. Preserve the audit and shard the ledger before committing.')
ledger_path.write_text(rendered)

print(json.dumps({k:v for k,v in run.items() if k not in ('batch','extraFamilyTransitions','regressions')}))
print('Batch rows',len(batch),'additional family transitions',len(run['extraFamilyTransitions']),'regressions',len(regressions))
