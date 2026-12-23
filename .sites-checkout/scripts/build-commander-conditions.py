"""Join the public JP Commander table with exact skill records in the server export.

Usage: python3 scripts/build-commander-conditions.py UnitCommander.json UnitCondition.json
"""
import hashlib
import json
import sys
from pathlib import Path

def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))['items']

commander_path, condition_path = sys.argv[1:]
local = json.loads(Path('worker/commander-data.json').read_text())
job_groups = json.loads(Path('worker/job-groups.json').read_text())['labels']
conditions = {row['iname']: row for row in read(condition_path)}

def condition(ref):
    if not ref:
        return {'all': True}
    row = conditions[ref]
    assert set(row) <= {'iname', 'elem', 'main_vcjcg_iname'}, row
    assert 'elem' in row or 'main_vcjcg_iname' in row, row
    scope = {}
    if 'elem' in row:
        assert row['elem'] and all(n in range(1,9) for n in row['elem']), row
        scope['elementIds'] = row['elem']
    if 'main_vcjcg_iname' in row:
        scope['jobGroups'] = [x.removeprefix('VC_JCGRP_') for x in row['main_vcjcg_iname']]
        assert scope['jobGroups'] and all(x in job_groups for x in scope['jobGroups']), row
    return scope

out = {}
for row in read(commander_path):
    uid = row['iname']
    if uid not in local['profiles']:
        continue
    server = local['profiles'][uid]
    groups = {}
    for p in row['party_ability']:
        match = [g for g,v in server['groups'].items()
                 if (v['base']['id'],v['enhanced']['id']) == (p['skl_iname'],p['ex_skl_iname'])]
        assert len(match) == 1, (uid,p)
        groups[match[0]] = condition(p.get('cond_iname'))
    assert set(groups) == set(server['groups']), uid
    assert len(row['ability']) == 1, uid
    active = row['ability'][0]
    assert (server['actions']['base']['id'], server['actions']['enhanced']['id']) == (
        active['skl_iname'], active['ex_skl_iname']), uid
    out[uid] = {'groups': groups, 'action': condition(active.get('cond_iname')), 'jpMode':row['target_scope']}

commit_sources = [{
    'url': 'https://raw.githubusercontent.com/bismark1221/wotv-jp-assets/master/data/'+name,
    'sha256': hashlib.sha256(Path(path).read_bytes()).hexdigest()
} for name,path in [('UnitCommander.json',commander_path),('UnitCondition.json',condition_path)]]
Path('worker/commander-conditions.json').write_text(json.dumps({
    'source': commit_sources, 'serverSourceSha256':local['sha256'], 'profiles':out
},separators=(',',':'))+'\n')
print(len(out), 'exactly matched profiles;', sum(len(x['groups']) for x in out.values()), 'Commander Effect panels')
