"""Read-only audit, optionally creating a new per-Artifact Formation classification CSV."""
import argparse,csv,json,re
from collections import Counter
from pathlib import Path
from urllib.request import urlopen
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--launcher',required=True,type=Path)
p.add_argument('--csv',type=Path)
a=p.parse_args()
root=a.launcher.resolve(strict=True)
assert root.name.casefold()=='tactician launcher'
master=root/'offline/extracted/masterparam'
def load(path):return json.loads(path.read_text(encoding='utf-8-sig'))
names=load(root/'offline/content/names.json')['artifacts']
with urlopen('http://127.0.0.1:4200/_offline/wotv-record-workbench/data',timeout=20) as res:
 build=res.headers.get('x-workshop-local-revision');d=json.load(res)
items={x['iname']:x for x in load(master/'Artifact.json')['items']}
conds={x['iname']:x for x in load(master/'ArtifactEquipCondition.json')['items']}
assert set(d['formationEquipment'])<=set(items)
def name_ok(name,key):
 return bool(name and name!=key and re.search('[A-Za-z]',name) and not re.search(r'[\u3040-\u30ff\u3400-\u9fff]|\b(?:dummy|test only)\b',name,re.I))
rows=[]
for k,r in sorted(items.items()):
 n=names.get(k,{}).get('name','');typ=r.get('type');trust=bool(r.get('trust')); gear={0:'Weapon',1:'Armor',2:'Accessory'}.get(typ,'Other native type')
 c=conds.get(r.get('equip'));indexed=d['formationEquipment'].get(k)
 if indexed:
  assert indexed['type']==typ and indexed['trust']==trust and indexed['eligible']
  reason='Pickable for at least one current TEST roster unit'
 elif not name_ok(n,k):reason='No qualifying English name'
 elif typ not in (0,1,2):reason='Not a supported weapon/armor/accessory type'
 elif not r.get('cat') or not r.get('status') or not r.get('asset') or not isinstance(r['status'][-1],dict):reason='Missing class, stat tier or asset'
 elif r.get('equip') and (not c or set(c)-{'iname','jobs','units','sex'}):reason='Equip condition outside supported rules'
 else:reason='No proven eligible unit in current TEST roster'
 tiers=len(r.get('status') or [])
 rows.append({'artifact_id':k,'launcher_name':n if name_ok(n,k) else '', 'class':gear,'native_type':typ,
   'is_tmr':int(trust),'tier_count':tiers,'equip_condition':r.get('equip',''),'disposition':reason,
   'eligible_roster_count':len(indexed['eligible']) if indexed else 0,
   'launcher_fingerprint':d['revision']})
if a.csv:
 dest=a.csv.resolve()
 assert root!=dest and root not in dest.parents
 with dest.open('x',encoding='utf-8',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
 with dest.open(encoding='utf-8',newline='') as f:
  check=list(csv.DictReader(f))
 assert len(check)==len({x['artifact_id'] for x in check})==len(items)
print(json.dumps({'build':build,'native_items':len(items),'classes':dict(Counter(r['class'] for r in rows)),
 'tmr':sum(r['is_tmr'] for r in rows),'dispositions':dict(Counter(r['disposition'] for r in rows))},indent=2))
