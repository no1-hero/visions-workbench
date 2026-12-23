"""Census native Workbench domains against exact field declarations; never edits drafts or Launcher."""
import argparse
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
from urllib.request import urlopen

ROOT = 'http://127.0.0.1:4200/_offline/wotv-record-workbench'
DOMAINS = {
    'abilities and effects': 'Skill Buff BuffCustomCondition SkillExc',
    'units and jobs': 'Unit Job JobList JobLvTbl JobMaterialItem UnitAbilityBoard Line UnitClassChangeCondition UnitMaterialItem UnitAwakeRecipe',
    'dream': 'UnitExStar UnitExStarSkillSet UnitExStarSkill UnitExStarLvup UnitExStarReincarnation UnitExStarRandom UnitExStarUnlockTbl UnitExStarMaterialItem',
    'equipment': 'Artifact ArtifactEquipCondition ArtifactPassivesCondition ArtifactSeriesBonus ArtifactAwake ArtifactRandLot ArtifactRecipe ArtifactRankTbl ArtifactStatusCoefficient',
    'adjacent records': 'VisionCard VisionCardLimitedCondition VisionCardJobConditionGroup VisionCardSubBuff Summon Esper Materia MateriaAttachSkill MateriaAttachStatus',
}
CAST = ('type','slot','timing','eff_type','target','selfsel','range_s','range_l','range_h','range_m','range_w','eff_s','eff_l','eff_h','eff_w')
OPTIONAL = ('barrier','bbrk','kback','move','ctbreak','csbrk','replace','strength','reflec','react_d_det','s_buffs','t_buffs','serialSkill','eff_dst','atk_rev')
def get(route, build):
    with urlopen(ROOT+route, timeout=30) as res:
        if res.headers.get('x-workshop-local-revision') != build:
            raise ValueError('Served build changed or does not match --expect-build')
        return res.read()

def leaves(value, at=()):
    if isinstance(value, dict) and value:
        for k,v in sorted(value.items()):
            yield from leaves(v, at+(k,))
    elif isinstance(value,list) and value:
        for i,v in enumerate(value):
            yield from leaves(v, at+(i,))
    else:
        yield at

def norm(path):
    return '.'.join(str(k) if not isinstance(k,int) else '[]' for k in path).replace('.[]','[]')

def ranked(groups):
    return sorted(groups.values(), key=lambda row:(-row['native'], repr(row['key'])))

def count(groups, key, exemplar, scoped):
    key = tuple(key)
    row = groups.setdefault(key, {'key':key,'native':0,'indexed':0,'witness':exemplar,'indexed_witness':None})
    row['native']+=1
    row['indexed']+=scoped
    if scoped and not row['indexed_witness']:
        row['indexed_witness']=exemplar

def main():
    arg=argparse.ArgumentParser(description=__doc__)
    arg.add_argument('--launcher', type=Path, required=True)
    arg.add_argument('--expect-build',required=True)
    args=arg.parse_args()
    archive=args.launcher/'offline'/'extracted'/'masterparam'
    model=json.loads(get('/data',args.expect_build))
    script_hash=hashlib.sha256(get('/app.js',args.expect_build)).hexdigest()
    out={'build':args.expect_build,'source_revision':model['revision'],'launcher_version':model['launcherVersion'],
         'served_script_sha256':script_hash,'domains':DOMAINS,'tables':{},
         'archive_table_files':sorted(p.stem for p in archive.glob('*.json')),
         'limitations':'Exact field declaration != reachable UI, permitted write, round-trip/export, or in-game proof. Synthetic and browser-registered fields are reported separately.'}
    cast, mechanics, pairs={},{},{}
    for table in sorted({t for ts in DOMAINS.values() for t in ts.split()}):
        path=archive/(table+'.json')
        if not path.is_file():
            out['tables'][table]={'state':'no table at this path'}
            continue
        blob=path.read_bytes()
        raw=json.loads(blob.decode('utf-8-sig'))
        rs=raw.get('items') if isinstance(raw,dict) else raw
        if not isinstance(rs,list):
            out['tables'][table]={'state':'unknown native table envelope','archive_keys':sorted(raw) if isinstance(raw,dict) else []}
            continue
        identity={'Line':'line_id','UnitExStarUnlockTbl':'count'}.get(table,'iname')
        unique={}
        without=0
        for x in rs:
            if not isinstance(x,dict) or not isinstance(x.get(identity),str if identity=='iname' else int):
                without+=1
                continue
            id_=str(x[identity])
            if id_ in unique and unique[id_]!=x:
                raise ValueError('Conflicting duplicate '+table+':'+id_)
            unique[id_]=x
        paths=defaultdict(lambda: {'native_records':0,'indexed_records':0,'exact_declared_records':0,'witness':None,'indexed_gap':None})
        declared=Counter()
        indexed=0
        for id_,x in unique.items():
            hit=model['records'].get(table+':'+id_)
            if hit and hit['raw']!=x:
                raise ValueError('Source differs from served record '+table+':'+id_)
            indexed+=bool(hit)
            ds={tuple(f['path']) for f in hit['fields']} if hit else set()
            declared.update({norm(p) for p in ds})
            native_paths=defaultdict(set)
            for p in leaves(x):
                if p and p!=('iname',):
                    native_paths[norm(p)].add(p)
            for family,actual in native_paths.items():
                row=paths[family]
                row['native_records']+=1
                row['indexed_records']+=bool(hit)
                row['exact_declared_records']+=bool(actual & ds)
                if row['witness'] is None:
                    row['witness']=id_
                if hit and not actual <= ds and row['indexed_gap'] is None:
                    row['indexed_gap']={'id':id_,'path':next(iter(sorted(actual-ds,key=repr)))}
            if table=='Skill':
                count(cast,[x.get(k) for k in CAST],id_,bool(hit))
                count(mechanics,[k for k in OPTIONAL if k in x],id_,bool(hit))
            if table=='Buff':
                for i in range(1,9):
                    if 'type'+str(i) in x:
                        count(pairs,[x['type'+str(i)],x.get('calc'+str(i))],id_,bool(hit))
        out['tables'][table]={'sha256':hashlib.sha256(blob).hexdigest(),'array_rows':len(rs),
            'unique_records':len(unique),'identity_field':identity,'without_indexed_identity':without,'indexed_records':indexed,
            'native_leaf_families':dict(sorted(paths.items())),'declared_field_families':dict(sorted(declared.items()))}
    out['skill_cast_tuple_fields']=CAST
    out['skill_cast_tuples']=ranked(cast)
    out['skill_optional_mechanic_combinations']=ranked(mechanics)
    out['buff_type_calc_lane_counts']=ranked(pairs)
    out['generated_exact_presets']={'protective_familiar_cast':model.get('protectiveFamiliarCastPresets',{})}
    get('/data',args.expect_build)
    print(json.dumps(out,indent=2,ensure_ascii=True))

if __name__=='__main__':
    main()

