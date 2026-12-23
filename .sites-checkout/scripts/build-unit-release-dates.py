"""Build a dates-only exact dataId join from the World/JP official WOTV-CALC JSON."""
import argparse
import gzip
import hashlib
import json
from datetime import datetime
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument("workshop_units_gz",type=Path)
p.add_argument("gl_json",type=Path)
p.add_argument("jp_json",type=Path)
p.add_argument("out",type=Path)
a=p.parse_args()
units=json.loads(gzip.decompress(a.workshop_units_gz.read_bytes()))
if not isinstance(units,dict):
    raise ValueError('Expected Workshop archive keyed by stable unit ID.')
data={}
sources={}
regional={}
invalid=[]
for region,path in [('gl',a.gl_json),('jp',a.jp_json)]:
    body=path.read_bytes()
    rows=json.loads(body)['units']
    regional[region]={}
    sources[region]={'url':f'https://wotv-calc.com/api/{region}/units/_.forListing.json','sha256':hashlib.sha256(body).hexdigest()}
    seen=set()
    for row in rows:
        stable=row['dataId']
        if stable in seen:
            raise ValueError(f'Duplicate {region} id: {stable}')
        seen.add(stable)
        if row.get('fromOtherVersion'):
            if row.get('releaseDate')!='Not available in this version' or row.get('updatedDate')!='Not available in this version':
                raise ValueError(f'Unexpected cross-version record: {stable}')
            continue
        def date(field):
            value=row.get(field)
            if value is None or value=='Not available in this version':
                return None
            if not isinstance(value,str):
                raise ValueError((region, stable, field, value))
            try:
                return datetime.strptime(value,'%d/%m/%Y').date().isoformat()
            except ValueError:
                invalid.append((region,stable,field,value))
                return None
        dates={'release':date('releaseDate'),'updated':date('updatedDate'),'slug':row['slug']}
        if dates['release'] and dates['updated'] and dates['updated']<dates['release']:
            print('Preserved without adjustment; source updated date predates release:',region,stable,dates)
        regional[region][stable]=dates
unmatched=[]
for stable in sorted(units):
    found={region:regional[region][stable] for region in ['gl','jp'] if stable in regional[region]}
    if found:
        data[stable]=found
    else:
        unmatched.append(stable)
if invalid:
    raise ValueError(invalid)
out={'sources':sources,'units':data}
a.out.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
print('Workshop archive:',len(units),'Exact matches:',len(data),'Both regions:',sum(len(r)==2 for r in data.values()),'JP-only:',sum(set(r)=={'jp'} for r in data.values()),'GL-only:',sum(set(r)=={'gl'} for r in data.values()),'Unmatched:',len(unmatched))
for x in unmatched:
    print(x,units[x]['name'])
print('Output:', a.out, 'sha256:', hashlib.sha256(a.out.read_bytes()).hexdigest())
