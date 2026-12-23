const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{
 const d=await(await fetch(root+'/data')).json();
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{for(const width of [1440,390]){
  const p=await b.newPage({viewport:{width,height:850}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
  const cat=n=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:n,exact:true}).click();
  const keys=()=>p.locator('.effect-tree [data-kit-record]').evaluateAll(bs=>[...new Set(bs.map(b=>b.dataset.kitRecord))].sort());
  for(const u of d.units){
   await p.goto(root+'?unit='+u.id);await cat('Effects');
   const all=u.records.filter(k=>/^(Buff|BuffCustomCondition|SkillExc):/.test(k)).sort();
   assert.deepEqual(await keys(),all,u.name);
   const toggle=p.locator('.kit-category-head .subjob-visibility-toggle');
   assert.equal(await toggle.textContent(),'Hide subjob effects');await toggle.click();
   const exp=await p.evaluate(a=>a.filter(k=>!provenSubjobOnly(k)),all);
   assert.deepEqual(await keys(),exp);assert(exp.length<all.length,u.name);
   assert.equal(await toggle.textContent(),'Show subjob effects');await toggle.click();
   assert.deepEqual(await keys(),all);assert.deepEqual(errors,[]);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.goto(root+'?unit=UN_FF7_P_AERT');await cat('Effects');
  const search=p.getByRole('searchbox',{name:'Filter Effects records'});await search.fill('BUFF_LW_TIM_M_1_T_2');
  const guard=p.locator('.effect-tree-branch').filter({has:p.locator('summary').getByText('Guard Haste',{exact:true})});
  const effect=guard.locator('[data-kit-record="Buff:BUFF_LW_TIM_M_1_T_2"]');
  assert(await effect.first().isVisible());assert(await effect.first().evaluate(n=>n.closest('ul').parentElement.tagName==='LI'));
  await effect.first().click();
  assert.match(await p.locator('.effect-record-trace').textContent(),/Guard Haste.*BUFF_LW_TIM_M_1_T_2/);
  assert.match(await p.locator('#kitDetail h2').textContent(),/Conditional DEF Up/);
  await p.locator('.subjob-visibility-toggle').click();assert(!(await keys()).includes('Buff:BUFF_LW_TIM_M_1_T_2'));
  await cat('Abilities');assert.equal(await p.locator('.kit-category-head .subjob-visibility-toggle').textContent(),'Hide subjob abilities');
  assert(await p.locator('[data-kit-record="Skill:SK_LW_TIM_M_1"]').count());
  assert.deepEqual(errors,[]);console.log(width+'px: 11 complete effect trees, filtered sets verified, Guard Haste nested chain opens exact DEF record, independent Abilities toggle');
  await p.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
