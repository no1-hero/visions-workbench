"""Extract slot-10 Commander party effects and battle abilities from the archive."""
import hashlib,json,re,sys,zipfile
from pathlib import Path

p=Path(sys.argv[1])
with zipfile.ZipFile(p) as z:
 def read(name): return json.loads(z.read(name+'.json'))
 skills={r['iname']:r for r in read('tables/Skill')}
 buffs={r['iname']:r for r in read('tables/Buff')}
 units={r['iname'] for r in read('tables/Unit')}
 unit_names=read('text/UnitName')
 names,descs=read('text/SkillName'),read('text/SkillExpr')
 # The localized action record names its recipient jobs or elements. Parse
 # explicit targets only; party-passive group numbers do not carry this link.
 group_keys={
  'sword (red mage etc.)':'SWA','sword (warrior etc.)':'SWB','sword (knight etc.)':'SWC',
  'greatsword':'BSW','axe':'AXE','spear':'LAN','bow':'BOW','gun':'GUN','fists':'FIS',
  'dagger':'DAG','ninja blade':'NIN','katana':'KAT','staff (black mage etc.)':'RDA',
  'staff (devout etc.)':'RDB','rod (black mage etc.)':'RDA','rod (devout etc.)':'RDB',
  'mace':'MAC','glove':'GLO','gloves':'GLO','book':'BOK'
 }
 element_names=('Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark')
 group_alt='|'.join(re.escape(label) for label in sorted(group_keys,key=len,reverse=True))
 grp_pattern=re.compile(r'(?<![\w/])((?:'+group_alt+r')(?:/(?:'+group_alt+r'))*)-Equippable Main Job\b',re.I)
 elm_alt='|'.join(element_names)
 elm_pattern=re.compile(r'\b((?:'+elm_alt+r')(?:/(?:'+elm_alt+r'))*) unit (all(?:y|ies)|enem(?:y|ies))\b',re.I)
 def action_scope(description):
  group=grp_pattern.search(description)
  if group:
   tail=description[group.end():]
   if re.match(r'\s+enem(?:y|ies)\b',tail,re.I):side='enemy'
   elif re.match(r'\s+all(?:y|ies)\b',tail,re.I) or re.search(r'\ball(?:y|ies) with (?:an? )?$',description[:group.start()],re.I):side='ally'
   else:return None
   return {'side':side,'jobGroups':[group_keys[x.lower()] for x in group.group(1).split('/')]}
  elem=elm_pattern.search(description)
  if elem:return {'side':'enemy' if elem.group(2).lower().startswith('enem') else 'ally',
   'elementIds':[element_names.index(x.capitalize())+1 for x in elem.group(1).split('/')]}
  if re.search(r"\benemies[’']",description,re.I):return {'side':'enemy'}
  return None
 profiles={}
 for id,s in skills.items():
  m=re.fullmatch(r'SK_CMPA_([A-Z0-9]+)_(.+)_(\d+)(_EX)?',id)
  if not m: continue
  region,name,group,ex=m.groups()
  unit=f'UN_{region}_P_{name}'
  assert unit in units and (s['slot'],s['type'],s['target'])==(10,16,10),id
  profile=profiles.setdefault(unit,{'groups':{},'actions':{}})
  entry=profile['groups'].setdefault(group,{})
  entry['enhanced' if ex else 'base']={'id':id,'buffs':[buffs[k] for k in s.get('t_buffs',[])]}
 for unit,profile in profiles.items():
  stem=unit[3:].replace('_P_','_')
  for label,suffix in [('base',''),('enhanced','_EX')]:
   id='SK_CMA_'+stem+suffix
   if id in skills:
    s=skills[id]
    assert s['slot']==10 and s['type']==1,id
    description=descs.get(id,'')
    scope=action_scope(description)
    profile['actions'][label]={'id':id,'name':names.get(id,'Commander Ability'),'description':description}
    if scope:profile['actions'][label]['scope']=scope
  for group in profile['groups'].values():
   assert 'base' in group and 'enhanced' in group,unit
Path('worker/commander-data.json').write_text(json.dumps({'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'profiles':profiles,'names':{k:unit_names.get(k,k) for k in profiles}},ensure_ascii=False,separators=(',',':'))+'\n')
