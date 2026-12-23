"""Find all scoped shape/radius false blocks using exact native footprint witnesses."""
import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from urllib.error import HTTPError
from concurrent.futures import ThreadPoolExecutor

ROOT='http://127.0.0.1:4200/_offline/wotv-record-workbench'
PAIRS={
 'eff_s':('eff_l','eff_h',('range_s','range_l','range_m','range_h','range_w')),
 'range_s':('range_l','range_h',('eff_s','eff_l','eff_h','eff_w')),
}
ACTOR=('type','timing','target','selfsel')

def get(path, args):
    with urlopen(ROOT+path,timeout=25) as res:
        if res.headers.get('x-workshop-local-revision') != args.expect_build:
            raise RuntimeError('Served build changed during audit')
        return json.load(res)

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--launcher',type=Path,required=True)
    ap.add_argument('--expect-build',required=True)
    ap.add_argument('--check-served-previews',action='store_true')
    args=ap.parse_args()
    p=args.launcher/'offline/extracted/masterparam/Skill.json'
    source={row['iname']:row for row in json.loads(p.read_text(encoding='utf-8-sig'))['items']}
    model=get('/data',args)
    owners={r:u['id'] for u in model['units'] for r in u['records']}
    cases=[]
    counts=Counter()
    for shape,(radius,height,held) in PAIRS.items():
        family=defaultdict(list)
        for row in source.values():
            if all(isinstance(row.get(k),int) for k in (shape,radius)):
                family[tuple(row.get(k) for k in (*ACTOR,*held))].append(row)
        for k,r in model['records'].items():
            if r['table']!='Skill' or k not in owners:
                continue
            f={x['path'][0]:x for x in r['fields'] if len(x['path'])==1}
            x=r['raw']
            if x!=source[r['id']]:
                raise ValueError('Native row mismatch: '+r['id'])
            if shape not in f:
                continue
            counts[shape+' indexed selector']+=1
            seen=set()
            for w in family[tuple(x.get(k) for k in (*ACTOR,*held))]:
                a,d,h=(w.get(key) for key in (shape,radius,height))
                if h!=x.get(height) or (a,d) in seen or [a,d]==[x.get(shape),x.get(radius)]:
                    continue
                seen.add((a,d))
                patch={key:value for key,value in ((shape,a),(radius,d)) if x.get(key)!=value}
                supported=all(key in f and (value in f[key].get('choices',[]) if f[key].get('kind')=='choice' else
                    f[key].get('min',float('inf'))<=value<=f[key].get('max',-float('inf'))) for key,value in patch.items())
                old=f[shape]
                strict=a==x.get(shape) or a in old.get('byRadius',{}).get(str(d),[])
                status='accepted before' if strict and supported else 'old delivery gate false block' if supported else 'not offered by current field declarations'
                counts[status]+=1
                if status=='accepted before':
                    continue
                cases.append({'id':r['id'],'unit':owners[k],'status':status,'shape_field':shape,'patch':patch,
                    'witness':w['iname'],'receiver_delivery':x.get('eff_type'),'witness_delivery':w.get('eff_type'),
                    'shape_radius_height':[a,d,h]})
    def verify(case):
        q=urlencode({'unit':case['unit'],'id':case['id'],'revision':model['revision'],
            'geometry':json.dumps(case['patch'],separators=(',',':'))})
        try:
            data=get('/ability-detail?'+q,args)
            case['preview']='diagram' if 'ability-tile-grid' in data.get('aim','') else 'fields only'
        except HTTPError as error:
            if error.headers.get('x-workshop-local-revision') != args.expect_build:
                raise RuntimeError('Served build changed during audit') from error
            case['preview']='HTTP '+str(error.code)
            case['preview_reason']=error.read().decode('utf-8',errors='replace')[:180]
    if args.check_served_previews:
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(verify,(c for c in cases if c['status']=='old delivery gate false block')))
    print(json.dumps({'build':args.expect_build,'revision':model['revision'],'unique_source_skills':len(source),
        'counts':dict(counts),'cases':cases,'limits':'Native geometric witnesses are not authorization to export or in-game proof; only source and optional preview endpoint were checked.'},indent=2))
if __name__=='__main__':
    main()

