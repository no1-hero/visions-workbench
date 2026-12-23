"""Export the party builder's supplemental data from the extracted verified archive."""
import json,gzip,hashlib,sys
from pathlib import Path
p=Path(sys.argv[1])
def load(n):return json.loads((p/(n+'.json')).read_text(encoding='utf-8-sig'))
def table(n):return {x['iname']:x for x in load('tables/'+n)}
u=table('Unit'); j=table('Job'); names=load('text/UnitName')
esp={}
allowed=('hp','mp','ap','atk','def','mag','mnd','dex','spd','luk','hit','avd','crt','crta')
for key in table('NetherBeastAbilityBoard'):
 if key not in u or u[key].get('type')!=1:continue
 root=u[key]
 variants=[]
 for rank,i in enumerate([key]+root.get('nb_awake_id',[])):
  x=u.get(i,{}); stats=x.get('status',[])
  if stats:variants.append({'label':str(rank+1)+'-star max','stats':{k:v for k,v in stats[-1].items() if k in allowed}})
 esp[key]={'id':key,'name':names.get(key) or key,'cost':root.get('cost'),'variants':variants}
v=table('VisionCard')
conditions=table('VisionCardLimitedCondition')
gearConditions=table('ArtifactPassivesCondition')
buffs=table('Buff')
skills=table('Skill')
def consts(record):
 if not record:return []
 out=[]
 for bid in dict.fromkeys(record.get('s_buffs',[])+record.get('t_buffs',[])):
  b=buffs.get(bid)
  if not b:continue
  cond=any(b.get(k) for k in ('conds','continues','turn','turns'))
  for k,t in b.items():
   if not k.startswith('type') or not k[4:].isdigit():continue
   i=k[4:]; val=b.get('val'+i+'1',b.get('val'+i))
   out.append([t,b.get('calc'+i),val,bool(cond or b.get('id'+i) or b.get('tag'+i)),bid])
 return out
ar=table('Artifact')
cards={}
for cid,c in v.items():
 entries=[]
 for row in c.get('card_buffs',[]):
  stats=[]
  for key in ('card_skill','add_card_skill_buff_awake','add_card_skill_buff_lvmax'):
   stats.extend(consts(skills.get(row.get(key))))
  entries.append([row.get('cnds_iname') or '',stats])
 cards[cid]=entries
gear={}
for aid,item in ar.items():
 if not item.get('status'):continue
 tiers=[x for x in ('skl1','skl2','skl3','skl4','skl5','skl6') if item.get(x)]
 if not tiers:continue
 variants=[]
 for n in (tiers[0],tiers[-1]):
  out=[]
  for sid in item[n]:
   rec=skills.get(sid)
   if not rec:continue
   out.append([sid,consts(rec),rec.get('t_buffs',[])])
  variants.append(out)
 if any(variants):gear[aid]=variants
data={'espers':esp,'gearConditions':gearConditions,'cardConditions':conditions,'subBuff':load('tables/VisionCardSubBuff'),'subStatus':load('tables/VisionCardSubStatus'),'unitMeta':{k:[x.get('birth'),x.get('jobsets',[])[0] if x.get('jobsets') else None] for k,x in u.items() if k.startswith('UN_') and '_P_' in k},'jobs':{k:x.get('equips',[]) for k,x in j.items()},'cards':cards,'gear':gear,'sha256':hashlib.sha256((p/'wotv-data-tables.zip').read_bytes()).hexdigest()}
Path('worker/api-data/team-rules.json.gz').write_bytes(gzip.compress(json.dumps(data,ensure_ascii=True,separators=(',',':')).encode(),mtime=0))
