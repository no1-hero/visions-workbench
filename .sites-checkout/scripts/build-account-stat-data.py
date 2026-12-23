"""Trace guild levels and the eight parallel rank-60 records from Buff."""
import hashlib,json,re,sys,zipfile
from pathlib import Path
p=Path(sys.argv[1])
with zipfile.ZipFile(p) as z:
 buffs={r['iname']:r for r in json.loads(z.read('tables/Buff.json'))}
statues={}
for id,buff in buffs.items():
 m=re.fullmatch(r'BUFF_GSE_(SNAKE|COW|GIRAFFE|LION|HUNT)_LV(\d+)',id)
 if m:
  statue,level=m.groups()
  statues.setdefault(statue,{})[level]=buff
assert all(set(v)=={str(n) for n in range(1,11)} for v in statues.values())
# Match only the effects visible on the rank-60 Light client capture.
# The collection/rank-to-skill tree itself is not provided in this archive.
light_names=[*(x+'_17' for x in ('HP','TP','AP','ATK','MAG','DEX','LUK')), 'ELEM_16','SP_25','CRT_15','MKL_5','CRIAVOI_10','REACTSTP_10',
 'SLASHPIERCE_5','SPEARPIERCE_5','BLOWPIERCE_5','SHOTPIERCE_5','MAGICPIERCE_5']
elements=('FIRE','ICE','WIND','SOIL','THUNDER','WATER','SHINE','DARK')
mastery60={str(i):[buffs['BUFF_MRE_'+elem+'_'+name] for name in light_names] for i,elem in enumerate(elements,1)}
# Light is the client-verified template; all eight families have identical
# suffixes and magnitudes, with the element-specific effect resolved by its record.
reference={key.removeprefix('BUFF_MRE_SHINE_') for key in buffs if key.startswith('BUFF_MRE_SHINE_')}
for elem in elements:
 prefix='BUFF_MRE_'+elem+'_'
 assert {key.removeprefix(prefix) for key in buffs if key.startswith(prefix)}==reference
 for name in light_names:
  source=buffs['BUFF_MRE_SHINE_'+name]
  for key in source:
   if key.startswith(('calc','val')):assert buffs[prefix+name][key]==source[key],(elem,name,key)

Path('worker/account-stat-data.json').write_text(json.dumps({'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'statues':statues,'mastery60':mastery60},separators=(',',':'))+'\n')
