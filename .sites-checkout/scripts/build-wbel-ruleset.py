import ast, collections, gzip, json, pathlib, re, sys, unicodedata
base=pathlib.Path.cwd()
elements=['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark']
tabs=['WBEL Units Cost Sheet','Banned Units']
def norm(s):
 return re.sub(r'[^a-z0-9]+','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
def load_input(path):
 if path.lower().endswith('.json'):
  return json.loads(pathlib.Path(path).read_text(encoding='utf-8'))
 import openpyxl
 w=openpyxl.load_workbook(path,data_only=True,read_only=True)
 return {tab:list(w[tab].values) for tab in tabs}
def main(path, aliases):
 inputs=load_input(path)
 units=json.load(gzip.open(base/'worker/api-data/units.json.gz','rt',encoding='utf-8'))
 index=collections.defaultdict(list)
 for id,u in units.items():
  if u.get('elementIds'): index[(norm(u['name']),u['elementIds'][0])].append(id)
 by=collections.defaultdict(list); missing=[]
 for tab in tabs:
  header=list(inputs[tab][1])
  assert header[:6]==['Name','Element','Group','Cost','Tiers','Role'] and header[6] in ('Eligible','Comment'),(tab,header)
  explicit=header[6]=='Eligible'
  for lineno, values in enumerate(inputs[tab][2:],3):
   name,element,group,cost,tier,role,flag=(list(values)+[None]*7)[:7]
   if not name:continue
   assert element in elements,(tab,lineno,name)
   assert tier in (None,'','Tier-1','Tier-2','Tier-3'),(tab,lineno,tier)
   assert cost in (None,'') or str(cost).isdigit(),(tab,lineno,cost)
   assert not explicit or flag in ('Yes','No'),(tab,lineno,flag)
   eligible=flag=='Yes' if explicit else tab==tabs[0]
   ids=index[(norm(name),elements.index(element)+1)]
   if not ids and name in aliases:
    alias=aliases[name]
    assert units[alias]['elementIds'][0]==elements.index(element)+1
    ids=[alias]
   if len(ids)!=1:
    missing.append((tab,lineno,name,element,ids));continue
   by[ids[0]].append((tab,lineno,dict(cost=int(cost) if cost not in (None,'') else None,eligible=eligible,tier=int(tier[-1]) if tier else None)))
 result={}
 for id,source in by.items():
  entries=[r[2] for r in source]
  if id=='UN_FFT_P_RAMZ' and {(t,r['cost'],r['eligible'],r['tier']) for t,_,r in source}=={
    (tabs[0],130,True,1),(tabs[1],140,False,None)}:
   # Latest direct TO ruling relayed by Hero; applies only to this exact conflict.
   result[id]=next(r for t,_,r in source if t==tabs[0]);continue
  result[id]={k:entries[0][k] if all(r[k]==entries[0][k] for r in entries) else None for k in ('cost','eligible','tier')}
  if any(r!=entries[0] for r in entries): print('Conflicting worksheet values:',id,source,file=sys.stderr)
 if missing: raise ValueError(f'Unmatched worksheet rows: {missing!r}')
 print(json.dumps(result,ensure_ascii=False,sort_keys=True,indent=2))
 print('Synced',len(result),'units,',sum(x['eligible'] is True for x in result.values()),'allowed,',sum(x['eligible'] is False for x in result.values()),'banned',file=sys.stderr)

aliases={
 'Oldoa the Tactician':'UN_LW_P_ORDR_01','Volke':'UN_LW_P_VOLK','Sadali Chrystea':'UN_LW_P_SDLE','Abbot':'UN_LW_P_ABOT',
 'Reisz':'UN_MN03_P_RIES','Volke of the Benevolent Fist':'UN_LW_P_VOLK_01','Elsirelle of Blazing Blossoms':'UN_LW_P_ELSR_02',
 'Christmas Exia':'UN_LW_P_EXIA_02','Alaya of the Silver Waves':'UN_LW_P_ALIA_03','Jayden the Wanderer of Rainbow Light':'UN_LW_P_JEDN_04',
 'Bell':'UN_LW_P_BELL','Glaciela, Sea Priestess':'UN_LW_P_GRSR_04',"Lu'Cia of the Martial Bow":'UN_LW_P_LUCA_02',
 'Garrousa, Devoured by a Cursed Blade':'UN_LW_P_GRZA_01','Summer Amnelis':'UN_LW_P_AMNR_01','Halloween Salire':'UN_LW_P_THLA_02',
 'Summer Melnia':'UN_LW_P_MLNA_02','Little Leela of Keen Eyes':'UN_LW_P_RYER_03','Aldore King Rain':'UN_LW_P_RAIN_01',
 'Frei (Valkyrie Profile)':'UN_VKPF_P_FREY','Ignis (FFXV)':'UN_FF15_P_IGNS','Ignis (FFVII)':'UN_FF15_P_IGNS','Freya (Valkyrie Profile)':'UN_VKPF_P_FREY','Rufus (FFVII)':'UN_FF7R_P_RFUS','Oldoa, Knight of the Serpent Soul':'UN_LW_P_ORDR_03',
 'Zack (FFVII)':'UN_FF7R_P_ZACK','Lenneth (Valkyrie Profile)':'UN_VKPF_P_LNTH','Moore, Guardian of Astrology':'UN_LW_P_MORE_02'
}
main(sys.argv[1],aliases)
