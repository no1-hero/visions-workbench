"""Trace Vision Card mastery links and content scope in the server archive."""
import json,sys,zipfile,hashlib
from pathlib import Path
p=Path(sys.argv[1])
with zipfile.ZipFile(p) as z:
 def rows(name): return json.loads(z.read('tables/'+name+'.json'))
 cards=rows('VisionCard')
 mastery={r['iname']:r for r in rows('VisionCardMastery')}
 conditions={r['iname']:r for r in rows('VisionCardLimitedCondition')}
 buffs={r['iname']:r for r in rows('Buff')}
 groups={n:[] for n in (1,2,3)}
 seen=set()
 for card in cards:
  mid=card.get('mastery_id')
  if not mid:continue
  master=mastery[mid]; cond=conditions[master['limited_cond_id']]
  assert set(cond)=={'iname','scope'} and cond['scope'] in groups
  eligible=[r for r in master['masteries'] if r.get('is_lv_max')==1]
  for row in eligible:
   bid=row['effect_id']
   if (cond['scope'],bid) in seen:continue
   seen.add((cond['scope'],bid))
   buff=buffs[bid]
   groups[cond['scope']].append([card['iname'],mid,bid,row['awake'],buff])
 assert sum(map(len,groups.values()))==len([c for c in cards if c.get('mastery_id')])
Path('worker/vision-mastery-data.json').write_text(json.dumps({'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'modes':groups},separators=(',',':'))+'\n')
