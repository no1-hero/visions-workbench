"""Export archive links needed for player-facing ability and Master Ability reports."""
import gzip,hashlib,json,sys
from pathlib import Path
from zipfile import ZipFile
source=Path(sys.argv[1])
with ZipFile(source) as z:
 def table(n):
    return {r['iname']:r for r in json.loads(z.read('tables/'+n+'.json'))}
 units,skills,buffs,extras=map(table,('Unit','Skill','Buff','SkillExc'))
 ids=skills.keys()
 def buffs_for(s):
    return [*s.get('s_buffs',[]),*s.get('t_buffs',[])]
 used={b for n in ids for b in buffs_for(skills[n]) if b in buffs}
 linked={v for b in used for k,v in buffs[b].items() if k.startswith('id') and isinstance(v,str)}
 extra={key:{k:v for k,v in extras[key].items() if k.startswith('reduce_dmg_dist_')} for key in sorted(linked&extras.keys())}
 triggered={key:[{k:v for k,v in buffs[b].items() if k=='iname' or k.startswith(('type','calc','val','turn','conds','tag','id'))} for b in buffs_for(skills[key]) if b in buffs] for key in sorted(linked&skills.keys())}
 # Follow linked buff IDs even when no skill directly owns the row.
 # Keep recipient and timing fields; the report, not this projection, labels them.
 seen=set()
 pending=list(used)
 activation={}
 for key in ids:
    if not key.startswith('SK_MA_'): continue
    direct=set(buffs_for(skills[key]))
    for strength in skills[key].get('strength',[]):
       rule=extras.get(strength.get('exc'),{})
       if not rule.get('strcnd'): continue
       for target in rule.get('targetBuff',[]):
          bid=target.get('iname')
          if bid in direct:
             activation.setdefault(key,{}).setdefault(bid,[]).append(rule['strcnd'])
 linked_buffs={}
 while pending:
    b=pending.pop()
    if b in seen or b not in buffs: continue
    seen.add(b)
    for key,ref in buffs[b].items():
       if not key.startswith('id') or not isinstance(ref,str): continue
       if ref in extras:
          extra[ref]={k:v for k,v in extras[ref].items() if k.startswith('reduce_dmg_dist_')}
       if ref in buffs:
          linked_buffs[ref]={'data':{k:v for k,v in buffs[ref].items() if k!='iname'}}
          pending.append(ref)
       if ref in skills:
          pending.extend(buffs_for(skills[ref]))
 out={'activation':activation,'linkedBuffs':linked_buffs,'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'distance':{k:v for k,v in extra.items() if v},'triggered':triggered}
 Path('worker/api-data/mastery-links.json.gz').write_bytes(gzip.compress(json.dumps(out,sort_keys=True,separators=(',',':')).encode(),mtime=0))
