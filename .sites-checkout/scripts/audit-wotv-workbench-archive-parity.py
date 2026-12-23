"""Read-only parity inventory for the served local Workbench and pinned Launcher."""
import argparse, collections, hashlib, json
from pathlib import Path
from urllib.request import urlopen

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--launcher',required=True,type=Path)
p.add_argument('--expect-build')
a=p.parse_args()
launcher=a.launcher.resolve(strict=True)
assert launcher.name.casefold()=='tactician launcher'
master=launcher/'offline'/'extracted'/'masterparam'
url='http://127.0.0.1:4200/_offline/wotv-record-workbench'
def get(route):
 with urlopen(url+route,timeout=30) as response:
  return response.read(),response.headers.get('x-workshop-local-revision')
raw,build=get('/data')
if a.expect_build:assert build==a.expect_build,(build,a.expect_build)
d=json.loads(raw)
for f,v in d['files'].items():
 fp=(launcher/f).resolve(strict=True)
 assert launcher in fp.parents
 assert hashlib.sha256(fp.read_bytes()).hexdigest()==v['sha256'],f
def archive(table):
 v=json.loads((master/(table+'.json')).read_text(encoding='utf-8-sig'))
 rows=v.get('items') if isinstance(v,dict) else v
 exact={}
 for row in rows:
  if not isinstance(row,dict) or not isinstance(row.get('iname'),str):continue
  k=row['iname']
  assert k not in exact or exact[k]==row,(table,k)
  exact[k]=row
 return len(rows),exact
records=collections.defaultdict(dict)
for k,r in d['records'].items():
 assert k==r['table']+':'+r['id']
 records[r['table']][r['id']]=r['raw']
native={};summary=[]
for table,view in sorted(records.items()):
 count,exact=archive(table);native[table]=exact
 mismatch=[k for k,v in view.items() if exact.get(k)!=v]
 summary.append([table,count,len(exact),len(view),len(mismatch)])
 assert not mismatch,(table,mismatch[:5])
artifact=native['Artifact']
eq=d['formationEquipment']
assert set(eq)<=set(artifact)
unit=native['Unit'];new={u['id'] for u in d['units']}
existing=d['existingTests']
old={r['id'] for r in existing}
assert len(old)==len(existing)
existing_field_coverage=collections.Counter()
for profile in existing:
 for field in profile.get('stats') or profile['hp']:
  stat=field.get('stat','hp')
  assert unit[profile['id']]['status'][field['tier']][stat]==field['before'],(profile['id'],field)
  existing_field_coverage[stat]+=1
assert old<=set(unit) and new<=set(unit) and not(old&new)
builder=Path('worker/wotv-record-workbench-local.js')
with builder.open(encoding='utf-8') as f:
 line=next(line for line in f if line.startswith('function readWorkbenchCatalog(){') and 'JSON.parse(' in line)
 catalog=json.loads(json.loads(line.split('JSON.parse(',1)[1].rsplit(');',1)[0]))
catalog_counts={}
for table,key in [('Skill','skills'),('Buff','buffs')]:
 rows=catalog[key]
 assert len(rows)==len({r[0] for r in rows})==len(native[table])
 assert all(native[table][r[0]]==r[6] for r in rows)
 groups=catalog[key[:-1]+'Groups']
 flat=[m for _,members in groups for m in members]
 assert sorted(flat)==list(range(len(rows)))
 catalog_counts[table]={'exact':len(rows),'groups':len(groups),'english_name':sum(bool(r[1]) for r in rows),'english_description':sum(bool(r[2]) for r in rows)}
 if table=='Buff':
  catalog_counts[table]['missing_english_name_with_decoder_label']=sum(not r[1] and bool(r[4]) for r in rows)
  catalog_counts[table]['missing_english_name_with_named_parent_only']=sum(not r[1] and not r[4] and any(catalog['skills'][i][1] for i,_ in r[3]) for r in rows)
  catalog_counts[table]['no_name_label_or_named_parent']=sum(not r[1] and not r[4] and not any(catalog['skills'][i][1] for i,_ in r[3]) for r in rows)
 _,end=get('/app.js');assert end==build,(build,end)
print(json.dumps({'build':build,'revision':d['revision'],
 'launcher_version':(launcher/'offline'/'content'/'published_version').read_text(encoding='utf-8-sig').strip(),
 'verified_inputs':len(d['files']),'archive_json_files':len(list(master.glob('*.json'))),
 'scoped_raw_rows':sum(len(v) for v in records.values()),'scoped_by_table':summary,
 'catalog':catalog_counts,'equipment':{'native':len(artifact),'formation_index':len(eq),'outside_formation_index':len(set(artifact)-set(eq))},
 'units':{'native':len(unit),'new_test_path':len(new),'existing_test_raw_stats':len(old),'existing_test_tier_fields':dict(existing_field_coverage),'not_enabled':len(set(unit)-new-old)},
 'source_mismatches':sum(row[-1] for row in summary)},indent=2))
