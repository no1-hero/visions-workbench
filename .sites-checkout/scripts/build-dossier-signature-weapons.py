
"""Build only evidence-backed weapon associations for the Unit Browser."""
import argparse,gzip,json,re
from collections import defaultdict
from pathlib import Path

def build(launcher,archive):
    native=launcher/'offline/extracted/masterparam'
    def load(name):
        data=json.loads((native/(name+'.json')).read_bytes())
        return {r['iname']:r for r in data['items']}
    units,skills,artifacts,equip=(load(t) for t in ('Unit','Skill','Artifact','ArtifactEquipCondition'))
    with gzip.open(archive,'rt',encoding='utf-8') as f:gear=json.load(f)
    def model_only(k):
        record=gear.get(k,{})
        return bool(record.get('displayModelOnly') or re.search(r'\bspecific\b|^\s*(cosmetic\s*:|for\s+\S)',record.get('name',''),re.I))
    def family(key):
        # Normal equipment ranks share the base family; do not strip
        # character variants when their preceding ID is not a real item.
        return key[:-2] if re.search(r'_[1-6]$',key) and key[:-2] in gear and key[:-2] in artifacts else key
    cosmetic={k:r for k,r in artifacts.items() if r.get('type')==0 and r.get('asset') and model_only(k)}
    generic={r['asset'] for k,r in artifacts.items() if k.endswith('_INIT') and r.get('asset')}
    families=defaultdict(set)
    for k,r in artifacts.items():
        if r.get('type')==0 and r.get('asset') and k in gear and not model_only(k) and not r.get('trust'):
            families[r['asset']].add(family(k))
    matches={}
    holds=[]
    for unit,r in units.items():
        found=re.fullmatch(r'UN_([A-Z0-9]+)_P_([A-Z0-9_]+)',unit)
        if not found or r.get('type')!=0:continue
        series,code=found.groups()
        models={}
        default=skills.get(r.get('atkskl'),{}).get('def_wep')
        if default in cosmetic:models[default]='normal-attack model'
        for mid in cosmetic:
            stem=re.sub(r'_[1-6]$','',mid)
            if stem.endswith('_'+series+'_'+code):models.setdefault(mid,'exact owner model')
            elif series!='LW' and stem.endswith('_LW_'+code):models.setdefault(mid,'legacy owner model')
        for mid,source in models.items():
            model=cosmetic[mid]
            asset=model['asset']
            if asset in generic:continue
            options=[]
            for fam in sorted(families[asset]):
                item=artifacts[fam]
                if not set(item.get('cat',[])).intersection(model.get('cat',[])):continue
                if source=='legacy owner model' and not fam.startswith('AF_'+series+'_'):continue
                condition=equip.get(item.get('equip'),{})
                if condition.get('units') and unit not in condition['units']:continue
                options.append(fam)
            if len(options)==1:
                matches.setdefault(unit,{})[options[0]]=[mid,asset,source]
            elif len(options)>1:holds.append([unit,mid,options])
    return {unit:{k:rows[k] for k in sorted(rows)} for unit,rows in sorted(matches.items())},sorted(holds)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--launcher',type=Path,required=True)
    p.add_argument('--archive',type=Path,default=Path('worker/api-data/equipment.json.gz'))
    p.add_argument('--out',type=Path,default=Path('worker/dossier-signature-weapons.json'))
    a=p.parse_args()
    matches,holds=build(a.launcher,a.archive)
    text={'units':matches,'ambiguous':holds}
    a.out.write_text(json.dumps(text,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    print(len(matches),'units;',sum(map(len,matches.values())),'matched families;',len(holds),'ambiguous sources held')

