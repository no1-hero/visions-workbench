"""Inventory ability field families on the exact local Workbench build, without edits."""
import argparse,json
from collections import defaultdict
from urllib.request import urlopen

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--expect-build',required=True)
a=p.parse_args()
url='http://127.0.0.1:4200/_offline/wotv-record-workbench/data'
with urlopen(url,timeout=30) as r:
    assert r.headers.get('x-workshop-local-revision')==a.expect_build
    model=json.load(r)
# Classify display/verification boundaries; a match does not confer edit eligibility.
kinds={
 'target':'targeting', 'range_s':'cast geometry','range_m':'cast geometry','range_l':'cast geometry',
 'range_h':'cast geometry','range_w':'recorded shape parameter','range_mh':'recorded shape parameter',
 'eff_s':'area geometry','eff_l':'area geometry','eff_h':'area geometry',
 'cost_ap':'cost and use count','cost_mp':'cost and use count','count':'cost and use count',
 'hp_cost':'conditional HP cost','ct_spd1':'recorded cast speed',
 'combo_num':'multi-hit','combo_rate':'multi-hit','eff_rate1':'recorded effect rate','hit':'recorded hit adjustment',
 'eff_val':'potency','eff_val1':'potency','barrier':'typed barrier',
 's_buffs':'linked effect','t_buffs':'linked effect','replace':'ability version',
 '$trigger':'condition preset','$effect':'effect profile','$text':'localization',
 'turn':'duration','rate':'application rate','targetBuff':'distance link','serialSkill':'nested action',
 'reduce_dmg_dist_min':'distance threshold','reduce_dmg_dist_max':'distance threshold'
}
group=defaultdict(lambda:defaultdict(set))
source_rows=defaultdict(int)
names=defaultdict(lambda:defaultdict(set))
unknown=defaultdict(set)
tables=('Skill','Buff','SkillExc','BuffCustomCondition')
for r in model['records'].values():
    table=r['table']
    if table not in tables: continue
    source_rows[table]+=1
    for f in r.get('fields',[]):
        path=f['path']
        assert path
        family=kinds.get(path[0])
        if not family and table=='Buff':
            family='effect lane value' if path[0].startswith('val') else 'nested action' if path[0].startswith('id') else None
        if family:
            group[table][family].add(r['id'])
            names[table][family].add(path[0])
        else:
            unknown[table].add(path[0])
with urlopen(url,timeout=30) as r:
    assert r.headers.get('x-workshop-local-revision')==a.expect_build
print(json.dumps({
    'build':a.expect_build,'revision':model['revision'],'source_rows':source_rows,
    'families':{t:{groupname:{'records':len(ids),'fields':sorted(names[t][groupname])}
               for groupname,ids in sorted(groups.items())} for t,groups in group.items()},
    'additional_technical_fields_not_claimed_as_verified':{t:sorted(values) for t,values in unknown.items()}
},indent=2))
