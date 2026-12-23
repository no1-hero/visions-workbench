"""Count incomplete Map Browser action families with unique main jobs removed."""
import collections
import gzip
import json
import pathlib
import re
import sys

units = json.load(gzip.open('worker/api-data/units.json.gz'))
subjobs = json.load(gzip.open('worker/api-data/subjob-sources.json.gz'))
abilities = json.load(gzip.open('worker/api-data/abilities.json.gz'))
audit = json.loads(pathlib.Path(sys.argv[1]).read_text())
incomplete = {a['id']: 'partial' if a['eligible'] else 'blocked'
              for a in audit['actions'] if not a['eligible'] or a['partial']}
def family(job):
    return job.get('name', '').strip() or job['id']
def identity(unit):
    # TEST and original forms are not two independent users of a main job.
    return re.sub(r'\s*\(TEST\)\s*$', '', unit['name'], flags=re.I).casefold()
members = collections.defaultdict(set)
for unit in units.values():
    for job in unit['jobs']:
        members[family(job)].add(identity(unit))
shared = collections.defaultdict(set)
secondary = collections.defaultdict(set)
for uid, u in units.items():
    source = subjobs.get(uid, {})
    resolved = u.get('resolvedAbilityIds', {})
    job_indices = u.get('abilityJobIndices', {})
    ids = set(u.get('abilityIds', [])) | set(u.get('formationAbilityIds', {}).get('mainActives', [])) | set(resolved)
    for base in ids:
        action = resolved.get(base, base)
        if action not in incomplete or abilities.get(base, {}).get('data', {}).get('type') != 1:
            continue
        if u.get('formationAbilityIds', {}).get('limit') == base:
            continue
        placements = set(source.get(base, []))
        if job_indices.get(base):
            placements.add(job_indices[base])
        for index in placements:
            if not 1 <= index <= len(u['jobs']):
                continue
            name = family(u['jobs'][index - 1])
            if len(members[name]) < 2:
                continue
            shared[name].add(action)
            if index > 1:
                secondary[name].add(action)
def report(groups):
    actions = set().union(*groups.values())
    return {'families':len(groups),'actions':len(actions), 'blocked':sum(incomplete[i]=='blocked' for i in actions),
        'partial':sum(incomplete[i]=='partial' for i in actions),'by_family':{
          k:{'open':len(v),'blocked':sum(incomplete[i]=='blocked' for i in v),'partial':sum(incomplete[i]=='partial' for i in v)}
          for k,v in sorted(groups.items(),key=lambda x:(-len(x[1]),x[0]))}}
print(json.dumps({'shared_jobs':report(shared),'strictly_secondary_slots':report(secondary)},indent=2))
