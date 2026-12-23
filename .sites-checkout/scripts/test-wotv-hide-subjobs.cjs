const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',aert='UN_FF7_P_AERT';
(async()=>{
 const d=await (await fetch(root+'/data')).json();assert.equal(d.units.length,11);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 for(const width of [1440,390]){
  const p=await b.newPage({viewport:{width,height:850}}),e=[];p.on('pageerror',x=>e.push(x.message));p.setDefaultTimeout(6000);
  if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
  const cat=n=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:n,exact:true}).click();
  const cards=p.locator('.ability-catalog-band [data-kit-record]'),toggle=p.locator('.subjob-visibility-toggle');
  const keys=()=>cards.evaluateAll(bs=>bs.map(b=>b.dataset.kitRecord));
  for(const u of d.units){
   await p.goto(root+'?unit='+u.id);await cat('Abilities');
   const all=await keys();assert.deepEqual(all.slice().sort(),u.records.filter(k=>k.startsWith('Skill:')&&!d.records['Unit:'+u.id].raw.mstskl?.includes(k.slice(6))).sort());
   const expected=await p.evaluate(a=>a.filter(k=>!provenSubjobOnly(k)),all);
   assert(expected.length<all.length,u.id+' must expose a subjob-only exclusion');
   assert.equal(await toggle.textContent(),'Hide subjob abilities');await toggle.click();
   assert.deepEqual(await keys(),expected);
   assert.equal(await toggle.getAttribute('aria-pressed'),'true');
   assert.equal(await p.locator('#kitDetail h2').count(),1);
   await toggle.click();assert.deepEqual(await keys(),all);
  }
  await p.goto(root+'?unit='+aert);await cat('Abilities');
  assert.equal(await p.evaluate(()=>provenSubjobOnly('Skill:SK_LW_TIM_M_1')),true);
  assert.equal(await p.evaluate(()=>provenSubjobOnly('Skill:SK_FF7_AERT_M_1')),false);
  assert.equal(await p.evaluate(()=>provenSubjobOnly('Buff:BUFF_LW_TIM_M_1_T_2')),true);
  assert.equal(await p.evaluate(()=>provenSubjobOnly('Skill:SK_LB_FF7_AERT')),false);
  // A proven main/sub shared source stays visible, and unknown provenance is not treated as a subjob.
  const classes=await p.evaluate(()=>{const targets=[...indexedAbilityScope(unit)].filter(([,kinds])=>kinds.has('main')&&kinds.has('sub'));return {shared:targets.map(([k])=>[k,provenSubjobOnly(k)]),unknown:provenSubjobOnly('Skill:UNVERIFIED')};});
  assert(classes.shared.length>0);assert(classes.shared.every(([,hidden])=>!hidden));assert.equal(classes.unknown,false);
  assert.equal(await p.locator('[data-kit-record="Skill:SK_LW_TIM_M_1"]').count(),1);
  await toggle.click();assert.equal(await p.locator('[data-kit-record="Skill:SK_LW_TIM_M_1"]').count(),0);
  assert.equal(await p.locator('[data-kit-record="Skill:SK_FF7_AERT_M_1"]').count(),1);
  assert.equal(await p.locator('[data-kit-record="Skill:SK_LB_FF7_AERT"]').count(),1);
  await cat('Board');
  const hex=p.getByRole('button',{name:'Node 216',exact:true});
  assert.match(await hex.textContent(),/Pray Upgrade/);
  assert.equal(await hex.getAttribute('aria-description'),'Pray Enhancement');
  await hex.click();assert.equal(await p.locator('#kitDetail h3').textContent(),'Pray Enhancement');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(e,[]);console.log(width+'px: 11 complete/filtered ability lists, Aerith Guard Haste hidden and Pray/LB kept, shared effect retained, full board name preserved');
  await p.close();
 }
 }finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
