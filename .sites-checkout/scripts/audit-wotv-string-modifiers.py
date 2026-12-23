"""Cross-reference pinned native English strings with same-type exact numeric modifiers."""
import argparse, collections, csv, hashlib, json, re
from pathlib import Path
from urllib.request import urlopen

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--launcher',required=True,type=Path)
p.add_argument('--csv',type=Path)
arg=p.parse_args()
launcher=arg.launcher.resolve(strict=True)
assert launcher.name.casefold()=='tactician launcher'
root='http://127.0.0.1:4200/_offline/wotv-record-workbench'
with urlopen(root+'/data',timeout=25) as res:
 build=res.headers.get('x-workshop-local-revision')
 data=json.load(res)
for rel,item in data['files'].items():
 f=(launcher/rel).resolve()
 assert launcher in f.parents and hashlib.sha256(f.read_bytes()).hexdigest()==item['sha256'],rel
with Path('worker/wotv-record-workbench-local.js').open(encoding='utf-8') as f:
 line=next(l for l in f if l.startswith('function readWorkbenchCatalog(){'))
catalog=json.loads(json.loads(line.split('JSON.parse(',1)[1].rsplit(');',1)[0]))
native={}
for table in ('Skill','Buff'):
 f=launcher/'offline'/'extracted'/'masterparam'/(table+'.json')
 native[table]={r['iname']:r for r in json.loads(f.read_text(encoding='utf-8-sig'))['items']}
for key,table in [('skills','Skill'),('buffs','Buff')]:
 assert len(catalog[key])==len(native[table])
 assert all(native[table][r[0]]==r[6] for r in catalog[key])
buff=native['Buff']
heal_label=re.compile(r'\b(?:restore|recover|heal)\w*\s+(?:own\s+|target.s\s+)?HP\s*\(\s*(S|M|L|XL)\s*\)',re.I)
damage_xl=re.compile(r'\bdeals?\b[^.&;]{0,100}?\b(?:dmg|damage)\s*\(\s*XL\s*\)',re.I)
def unconditional(b,j):
 return not (b.get('turn') or b.get('conds') or b.get('continues') or b.get('chktgt') or b.get('timing')!=2 or b.get('rate',100)!=100 or b.get('id'+str(j)))
ledger=[];xl_spellings=0
for id,name,desc,_,_,_,skill in catalog['skills']:
 xl_spellings+=bool(re.search(r'\bXL\b|extra.large',name+' '+desc,re.I))
 matches=list(heal_label.finditer(desc))
 if len(matches)==1 and skill.get('type') in (1,7,8) and skill.get('eff_type') in (4,10) and skill.get('timing')==0 and skill.get('atk_type')==2 and not skill.get('eff_dst') and skill.get('target') in (0,2,10,12):
  hp=[]
  for lane in ('s_buffs','t_buffs'):
   for bid in dict.fromkeys(skill.get(lane,[])):
    b=buff[bid]
    for j in range(1,9):
     if b.get('type'+str(j))==1 and b.get('calc'+str(j)) in (10,11,12):hp.append((lane,bid,b,j))
  if len(hp)==1:
   lane,bid,b,j=hp[0]
   a,z=b.get('val'+str(j)),b.get('val'+str(j)+'1')
   if b.get('calc'+str(j))==12 and unconditional(b,j) and not(skill.get('target')!=0 and lane=='s_buffs') and all(type(v) is int and v>0 for v in (a,z)):
    match=matches[0]
    ledger.append(dict(category='Direct MAG healing',native_type=1,native_calc=12,qualifier=match[1].upper(),exact_clause=match[0],ability_id=id,ability_name=name,source_table='Buff',source_id=bid,source_lane=lane,raw_initial=a,raw_max=z,modifier_initial=a,modifier_max=z,field_initial='val'+str(j),field_max='val'+str(j)+'1'))
 # Issue a separate attack comparison only when the Workbench's native damage-
 # offset guard applies; no attack value is borrowed for restoration.
 hits=list(damage_xl.finditer(desc))
 a,z=skill.get('eff_val'),skill.get('eff_val1')
 if len(hits)==1 and skill.get('eff_type') in (2,3) and not skill.get('eff_dst') and skill.get('atk_det',0)>0 and all(type(v) is int and v>-100 for v in (a,z)):
  ledger.append(dict(category='Damage power offset',native_type=skill['eff_type'],native_calc='',qualifier='XL',exact_clause=hits[0][0],ability_id=id,ability_name=name,source_table='Skill',source_id=id,source_lane='',raw_initial=a,raw_max=z,modifier_initial=100+a,modifier_max=100+z,field_initial='eff_val',field_max='eff_val1'))
aerith=[r for r in ledger if r['ability_id']=='SK_LB_FF7_AERT' and r['category']=='Direct MAG healing']
assert len(aerith)==1 and (aerith[0]['qualifier'],aerith[0]['raw_initial'],aerith[0]['raw_max'])==('L',280,310)
with urlopen(root+'/app.js',timeout=25) as res:assert res.headers.get('x-workshop-local-revision')==build
if arg.csv:
 dest=arg.csv.resolve()
 assert launcher not in dest.parents
 with dest.open('x',encoding='utf-8',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(ledger[0]));w.writeheader();w.writerows(ledger)
 with dest.open(encoding='utf-8',newline='') as f:
  assert len(list(csv.DictReader(f)))==len(ledger)
h=collections.defaultdict(collections.Counter)
for r in ledger:h[r['category']+' '+r['qualifier']][str((r['modifier_initial'],r['modifier_max']))]+=1
print(json.dumps({'build':build,'fingerprint':data['revision'],'literal_xl_skill_strings':xl_spellings,'accepted_by_kind':h,'case':aerith[0]},indent=2))
