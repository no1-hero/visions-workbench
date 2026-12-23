from pathlib import Path
import json,urllib.request,urllib.parse,urllib.error,re,collections,hashlib
root='http://127.0.0.1:4200/_offline/wotv-record-workbench'
res=urllib.request.urlopen(root+'/data')
build=res.headers['x-workshop-local-revision']
model=json.load(res)
assert model['revision']=='311aa900413fdc832e8cb5300ed0ac3ca6e8f6deb332d210fc414f7caa579793'
for table in ['Skill','Buff']:
 b=(Path('../../../../Tactician Launcher/offline/extracted/masterparam')/(table+'.json')).read_bytes()
 src={x['iname']:x for x in json.loads(b)['items']}
 records=[r for r in model['records'].values() if r['table']==table]
 assert all(r['raw']==src[r['id']] for r in records)
 print(table,len(records),hashlib.sha256(b).hexdigest())
def get(skill='SK_FF7_EC_BART_C_02B',invalid=False,**args):
 uid=next(u['id'] for u in model['units'] if 'Skill:'+skill in u['records'])
 q=urllib.parse.urlencode(dict(unit=uid,id=skill,revision=model['revision'],**{k:json.dumps(v) if isinstance(v,dict) else v for k,v in args.items()}))
 try:r=urllib.request.urlopen(root+'/ability-detail?'+q)
 except urllib.error.HTTPError as e:
  assert invalid and e.code==422;return
 assert not invalid and r.headers['x-workshop-local-revision']==build
 html=json.load(r)['aim']
 if 'targetingTemplate' in args:
  g=next(t['geometry'] for t in model['targetingTemplates'] if t['id']==args['targetingTemplate'])
  scope='cast' if g.get('range_s')==100 else {90:'unknown',100:'effect'}.get(g.get('eff_s'))
  if scope:
   assert 'data-scope-diagram="'+scope+'"' in html,(g,html[:180])
   if scope=='cast' and g.get('eff_l'):assert ('Diamond radius 2' if g['eff_s']==1 else 'Plus radius 1') in html
 grid=re.search('data-grid-radius="([0-9]+)"',html)
 if not grid:return {}
 n=int(grid[1]);cells=re.findall('<span class="tile-(.*?)"></span>',html)
 assert len(cells)==(n*2+1)**2
 return {(i%(2*n+1)-n,i//(2*n+1)-n):v for i,v in enumerate(cells)}
def check(grid,cast,area):
 assert grid
 for (x,y),v in grid.items():
  expected='caster' if not x and not y else 'effect' if area(x,y) else 'range' if cast(abs(x),abs(y)) else 'empty'
  assert v==expected,(x,y,v,expected)
check(get(),lambda x,y:1<=x+y<=3,lambda x,y:(x,y)==(0,-3))
check(get('SK_FF7_EC_AERT_C_01B'),lambda x,y:min(x,y)==0 and x+y<=4,lambda x,y:(x,y)==(0,-4))
# Combine a witnessed minimum with the editor's piercing toggle. The diagonal
# step (1,1) is one step along a ray, even though its Manhattan distance is two.
minimum_template=next(t['id'] for t in model['targetingTemplates']
                      if t['geometry']==dict(range_s=1,range_l=3,range_m=2,range_h=2))
for shape in [0,1]:
 grid=get('SK_FF7_EC_AERT_C_01B',targetingTemplate=minimum_template,
          geometry={'line':1,'pierce':1},rawTargeting={'range_s':shape})
 check(grid,lambda x,y:2<=max(x,y)<=3 and (not min(x,y) or shape==1 and x==y),
       lambda x,y:x==0 and -3<=y<=-2)
for shape in [0,1,2,10]:
 check(get(geometry={'range_m':2},rawTargeting={'range_s':shape}),lambda x,y:2<=max(x,y)<=3 and min(x,y)<=1 if shape==2 else 2<=x+y<=3 and (shape==1 or not min(x,y)),lambda x,y:x==0 and (-3<=y<=-2 if shape==10 else y==-3))
for code,radius in [(0,1),(1,2),(2,1),(3,1),(5,2),(6,2)]:
 def area(x,y):
  a,b=abs(x),abs(y+3)
  return {0:not min(a,b) and a+b<=radius,1:a+b<=radius,2:max(a,b)<=radius,3:not b and a<=radius,5:a==b<=radius,6:max(a,b)<=1 or a==b==2}[code]
 check(get(geometry={'range_m':2},rawTargeting={'eff_s':code,'eff_l':radius,'range_s':0}),lambda x,y:not min(x,y) and 2<=x+y<=3,area)
for code in [11,13,14,100,99]:assert not get(rawTargeting={'range_s':code})
get(rawTargeting={'range_l':0},invalid=True)
get(geometry={'range_m':2,'range_l':1},invalid=True)
assert not get(rawTargeting={'eff_s':100})
groups=collections.Counter()
for t in model['targetingTemplates']:
 g=t['geometry'];code=g.get('range_s',0);e=g.get('eff_s',0);radius=g.get('range_l',0)
 directional=code in (10,11,13,14) and not g.get('eff_l',0)
 # A native directional damage sweep and an ally cast pattern are not the same effect.
 cells=get('SK_FF7_EC_AERT_C_01B' if directional else 'SK_LB_FF7_AERT',targetingTemplate=t['id'])
 groups[code,bool(cells)]+=1
 if code==100 or e in (90,100):assert not cells
 elif radius:
  assert cells,g
  if directional:
   w=g.get('range_w',1)
   footprint={(x,-i) for i in range(1,radius+1) for x in range(-radius,radius+1) if {10:abs(x)<w,11:abs(x)==1,13:abs(x)<i,14:abs(x)==0 or i==radius and abs(x)==1}[code]}
   assert {k for k,v in cells.items() if v=='effect'}==footprint,g
print('PASS',build,len(model['targetingTemplates']),groups)
