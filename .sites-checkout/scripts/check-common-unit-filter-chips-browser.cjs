// Use the canonical local preview with Playwright and WORKSHOP_CHROMIUM.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const origin=process.env.WORKSHOP_ORIGIN||'http://127.0.0.1:4200';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const archive=JSON.parse(fs.readFileSync('worker/effects-guide-data.json'));
const cases=[
 ['offensive',['Guaranteed Hit','Reaction Block Rate'],[['UN_FF10_P_YUNA','Yuna',true],['UN_FF10_P_TIDU','Tidus',false]]],
 ['defensive',['Barrier','Protect','Shell'],[['UN_FF10_P_ARON','Auron',true],['UN_FF10_P_YUNA','Yuna',false]]],
 ['utility',['Haste','Quicken','Regen','AP Auto-Restore','Buff Turn Extension'],[['UN_FF10_P_YUNA','Yuna',true],['UN_FF4_P_KAIN','Kain',false]]]
];
const routes=['/units','/party-formation','/wbel/formation','/wbel/units'];
async function results(route,q,values){
 const query=new URLSearchParams({q,view:route.endsWith('formation')?'party-picks':'results'});
 if(route.endsWith('formation'))query.set('slot','unit');
 for(const val of values)query.append('kit-family',val);
 const res=await fetch(origin+route+'?'+query);assert.equal(res.status,200);
 const data=await res.json();
 return data.items?data.items.map(x=>x.id):[...new Set([...data.html.matchAll(/href="\/pages\/(un-[a-z0-9-]+)[?"#]/g)].map(m=>m[1].replace(/-/g,'_').toUpperCase()))];
}
async function dataChecks(){
 for(const [family,names,fixtures] of cases){
  const ids=new Set(archive.categories.flatMap(c=>c[1]).filter(row=>names.includes(row[0]))
   .flatMap(row=>row.at(-1).unitIndices??[]).map(code=>archive.unitIds[code]));
  for(const [id,name,expected] of fixtures){
   assert.equal(ids.has(id),expected,family+' independent join '+id);
   const relevant=await Promise.all(routes.map(route=>results(route,name,[family])));
   relevant.forEach((hits,i)=>assert.equal(hits.includes(id),expected,routes[i]+' '+family+' '+id));
  }
 }
 for(const route of routes){
   assert(!(await results(route,'Yuna',['defensive'])).includes('UN_FF10_P_YUNA'));
   assert((await results(route,'Yuna',['defensive','utility'])).includes('UN_FF10_P_YUNA'),route+' uses OR within chips');
   assert((await results(route,'Yuna',[])).includes('UN_FF10_P_YUNA'),route+' no filters means all');
 }
}
async function ui(b,route,width){
 const formation=route.endsWith('formation');
 const ctx=await b.newContext({viewport:{width,height:width===1920?1080:844},isMobile:width<600,hasTouch:width<600});
 try{
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  const response=await p.goto(origin+route+(formation?'?unit=UN_LW_P_MONT&p2-unit=UN_LW_P_BELL&p3-unit=UN_LW_P_BELS&mode=4':'?q=Yuna'));
  assert.equal(response.status(),200);
  if(formation)await p.locator('[data-party-formation-field="unit"]:visible').first().press('Enter');
  const scope=formation?p.locator('.party-pick-dialog[open]').first():p.locator('form[data-unit-filters]');
  const families=scope.locator('[data-unit-kit-families]');
  await families.waitFor().catch(async e=>{console.log(route,width,await p.locator('dialog[open]').evaluateAll(a=>a.map(x=>[x.className,x.querySelector('[data-party-unit-filters]')?.hidden,x.querySelector('[data-unit-kit-families]')?.getBoundingClientRect().toJSON()])),errors);throw e;});
  assert.equal(await families.locator('label').count(),3);
  assert((await families.locator('label>span').evaluateAll(list=>list.map(n=>n.getBoundingClientRect().height))).every(h=>h>=43.5),'Touch targets must be 44 px');
  const query=formation?scope.locator('[data-party-pick-query]'):scope.locator('[name=q]');
  const press=async name=>families.locator('label').filter({hasText:name}).click();
  const visibleResult=()=>formation ? scope.locator('[data-party-pick-grid] [data-party-pick-result]').filter({hasText:'Summoner of Spira'}).first() : p.locator('[data-roster-results] .roster-tile[href*="/pages/un-ff10-p-yuna?"]');
  await query.fill('Yuna');await visibleResult().waitFor().catch(async e=>{console.log(route,width,p.url(),errors,await p.locator('[data-roster-results], [data-party-pick-grid]:visible').first().innerText().then(t=>t.slice(0,400)).catch(()=>''));throw e;});
  await press('Defensive');await visibleResult().waitFor({state:'hidden'});
  await press('Utility');await visibleResult().waitFor();
  assert.equal(await families.locator('input:checked').count(),2);
  assert.equal(await (formation?scope.locator('.formation-secondary-unit-filters'):scope.locator('details[data-roster-advanced-search]')).first().evaluate(e=>e.open),false);
  if(formation){
   assert(await scope.locator('[name=picker-element]').first().evaluate(el=>!!el.parentElement.getClientRects().length));
   assert(await scope.locator('[name=picker-jobGroup]').first().evaluate(el=>!!el.parentElement.getClientRects().length));
   await scope.locator('[data-party-pick-reset]').click();
  }else{
   assert(await scope.locator('.element-filters').isVisible());
   assert(await scope.locator('.job-group-filters').isVisible());
   await scope.locator('[data-filter-clear]').click();
   await p.waitForFunction(()=>!new URL(location.href).searchParams.has('kit-family'));
  }
  assert.equal(await families.locator('input:checked').count(),0);assert.equal(await query.inputValue(),'');
  assert(await families.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-2&&r.right<=innerWidth+2;}));
  assert.deepEqual(errors,[]);
  console.log(route,width,'build',response.headers()['x-workshop-local-revision'],'visible chips, verified match/nonmatch, multi-select and Reset');
 }finally{await ctx.close();}
}
(async()=>{
 await dataChecks();
 const b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true,args:['--no-sandbox']});
 try{for(const [route,w] of [['/units',320],['/party-formation',390],['/wbel/formation',390],['/units',1920]])await ui(b,route,w);}
 finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
