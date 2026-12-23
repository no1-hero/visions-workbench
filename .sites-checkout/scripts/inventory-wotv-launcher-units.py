"""Inventory native Launcher Unit rows; does not enable editing or assess ownership."""
import argparse
import collections
import csv
import hashlib
import json
import re
from pathlib import Path

from urllib.request import urlopen

WORKBENCH='http://127.0.0.1:4200/_offline/wotv-record-workbench/data'
MASTER='offline/extracted/masterparam/'
FIELDS=('unit_id','launcher_label','record_class','element_codes','job_ids','unit_board_id',
        'native_limit_skill_id','trust_record_id','dream_record_id','status_tier_count',
        'missing_native_links','workbench_write_scope','ownership_in_game')

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--launcher',required=True,type=Path)
    p.add_argument('--csv',required=True,type=Path,help='New output CSV outside the Launcher root.')
    p.add_argument('--expect-build',help='Assert the exact running Workbench build.')
    a=p.parse_args()
    root=a.launcher.resolve(strict=True)
    if root.name.casefold()!='tactician launcher':
        raise ValueError('Expected the Tactician Launcher root')
    dest=a.csv.resolve()
    if dest==root or root in dest.parents or dest.suffix.lower()!='.csv':
        raise ValueError('Expected a new CSV outside Launcher')
    fingerprints={}
    def read(rel):
        source=(root/rel).resolve(strict=True)
        if root not in source.parents:raise ValueError('Source escaped Launcher')
        data=source.read_bytes()
        fingerprints[rel]=hashlib.sha256(data).hexdigest()
        return data.decode('utf-8-sig')
    def table(name):
        value=json.loads(read(MASTER+name+'.json'))
        rows=value.get('items') if isinstance(value,dict) else value
        if not isinstance(rows,list):raise ValueError('Not a native table: '+name)
        out={}
        for row in rows:
            if not isinstance(row,dict) or not isinstance(row.get('iname'),str):continue
            k=row['iname']
            if k in out and out[k]!=row:raise ValueError('Conflicting '+name+' '+k)
            out[k]=row
        return out
    def read_served():
        with urlopen(WORKBENCH,timeout=25) as response:
            return json.load(response),response.headers.get('x-workshop-local-revision')
    served,build=read_served()
    if a.expect_build and build!=a.expect_build:
        raise ValueError(f'Expected build {a.expect_build}, got {build}')
    new_ids={r['id'] for r in served['units']}
    existing={r['id']:r for r in served['existingTests']}
    assert len(new_ids)==len(served['units']) and len(existing)==len(served['existingTests'])
    assert not new_ids.intersection(existing)
    units=table('Unit')
    refs={k:table(k) for k in ('UnitAbilityBoard','Job','Skill','Artifact','UnitExStar','UnitExStarSkillSet','UnitExStarLvup','UnitExStarReincarnation')}
    names=json.loads(read('offline/content/names.json'))['units']
    version=read('offline/content/published_version').strip()
    def strings(values):
        if isinstance(values,str):return [values] if values else []
        if isinstance(values,list):return [x for x in values if isinstance(x,str) and x]
        return []
    def q(row,key):
        return row[key] if isinstance(row.get(key),str) else ''
    counts=collections.Counter()
    coverage=collections.Counter()
    output=[]
    for i,row in sorted(units.items()):
        item=names.get(i)
        name=item.get('name','') if isinstance(item,dict) else ''
        if not isinstance(name,str):name=''
        is_test=bool(re.search(r'\(TEST\)\s*$',name,re.I))
        is_custom=bool(re.search(r'\(Custom\)\s*$',name,re.I))
        board=i if i in refs['UnitAbilityBoard'] else ''
        jobs=list(dict.fromkeys(strings(row.get('jobsets'))+
            [entry['m'] for entry in (row.get('ccsets') or []) if isinstance(entry,dict) and isinstance(entry.get('m'),str) and entry['m']]))
        lb=q(row,'limit');trust=q(row,'trust')
        ex=row.get('ex_star') if isinstance(row.get('ex_star'),dict) else {}
        dream=q(ex,'id')
        missing=[k+':'+x for k,xs in [('Job',jobs),('Skill',strings(lb)),('Artifact',strings(trust)),
                  ('UnitExStar',strings(dream)),('UnitExStarSkillSet',strings(q(ex,'skill_set_id'))),
                  ('UnitExStarLvup',strings(q(ex,'lvup_item_id'))),('UnitExStarReincarnation',strings(q(ex,'re_id')))]
                 for x in xs if x not in refs[k]]
        if not board:missing.append('UnitAbilityBoard:'+i)
        category=('Explicit TEST label' if is_test else 'Explicit Custom label' if is_custom else
                  'Launcher label; board present' if name and board else
                  'Launcher label; no matching board' if name else 'No verified Launcher label; board present' if board
                  else 'No verified Launcher label; no matching board')
        if i in existing:
            assert is_test and board,(i,name,board)
            fields=existing[i].get('stats') or existing[i]['hp']
            supported=sorted({f.get('label','HP') for f in fields})
            assert fields and all(row['status'][f['tier']][f.get('stat','hp')]==f['before'] for f in fields),i
            coverage_value='Existing TEST raw base stats: '+', '.join(supported)
            scope='Existing TEST editing'
        elif i in new_ids:
            assert name and board and not is_test and not is_custom,i
            assert served['records']['Unit:'+i]['raw']==row,i
            coverage_value='New isolated TEST-copy workflow'
            scope='New TEST editing'
        elif name and board:
            coverage_value='Reference only; not enabled for writing in this Workbench build'
            scope='Named reference only'
        else:
            reason=', '.join(part for part,missing_part in [('no verified Launcher name',not name),('no exact board',not board)] if missing_part)
            coverage_value='Excluded from authoring: '+reason
            scope='Excluded from authoring'
        if name.startswith(('=','+','-','@','\t','\r')):name="'"+name
        counts[category]+=1;coverage[scope]+=1
        output.append({'unit_id':i,'launcher_label':name,'record_class':category,
         'element_codes':';'.join(str(n) for n in row.get('elem',[]) if type(n) is int),
         'job_ids':';'.join(jobs),'unit_board_id':board,'native_limit_skill_id':lb,
         'trust_record_id':trust,'dream_record_id':dream,'status_tier_count':len(row.get('status') or []),
         'missing_native_links':';'.join(missing),'workbench_write_scope':coverage_value,
         'ownership_in_game':'Not inferred from master records'})
    assert new_ids<=units.keys() and existing.keys()<=units.keys()
    for rel in (MASTER+'Unit.json',MASTER+'UnitAbilityBoard.json','offline/content/names.json'):
        assert fingerprints[rel]==served['files'][rel]['sha256'],rel
    fresh,end=read_served()
    assert end==build and fresh['revision']==served['revision'],(build,end)
    for rel,digest in fingerprints.items():
        if hashlib.sha256((root/rel).read_bytes()).hexdigest()!=digest:
            raise ValueError('Launcher source changed during inventory: '+rel)
    with dest.open('x',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=FIELDS);w.writeheader();w.writerows(output)
    with dest.open(encoding='utf-8-sig',newline='') as f:
        result=list(csv.DictReader(f))
    assert len(result)==len(output)==len(set(x['unit_id'] for x in result))
    aerith=next(x for x in result if x['unit_id']=='UN_FF7_P_AERT')
    assert 'JB_LW_MKN_WATER' in aerith['job_ids'].split(';') and aerith['dream_record_id']=='UES_FF7_AERT'
    assert served['records']['Unit:UN_FF7_P_AERT']['raw']['ex_star']['id']==aerith['dream_record_id']
    print(json.dumps({'build':build,'revision':served['revision'],'version':version,'total':len(output),'classification':dict(counts),
                      'editor_scope':dict(coverage),'sources':fingerprints},ensure_ascii=True,indent=2))
if __name__=='__main__':main()
