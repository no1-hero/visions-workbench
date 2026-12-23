const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const id='UN_FF7_P_AERT',w='SK_LB_FF7_AERT';
(async()=>{
 const d=await (await fetch(root+'/data')).json();assert.equal(d.units.length,11);
 assert.equal(d.revision,'bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17');
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try {
 for(const width of [1440,360]){
  const p=await b.newPage({viewport:{width,height:850}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
  if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
  const cat=n=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:n,exact:true}).click();
  const rows=p.locator('.assignment-rows');
  for(const u of d.units){
   await p.goto(root+'?unit='+u.id);await cat('Skill Sets');
   const data=d.records['Unit:'+u.id];
   const expected=data.fields.filter(f=>f.kind==='reference'&&(['atkskl','limit','mstskl','jobsets'].includes(f.path[0])||f.path[0]==='ccsets'&&f.path[2]==='m')).map(f=>[JSON.stringify(f.path),f.before]).sort();
   const current=await rows.locator('select').evaluateAll(x=>x.map(s=>[s.dataset.path,s.value]).sort());
   const inherited=expected.filter(([k])=>/\["jobsets",[12]\]/.test(k));
   assert.deepEqual(current,expected.filter(([k])=>!inherited.some(([id])=>id===k)),u.id);
   assert.equal(await rows.locator('.assignment-inherited-job').count(),inherited.length);
   for(const [k,value] of inherited){
     const row=rows.locator('[data-assignment=\''+k+'\']');
     assert.match(await row.locator('.assignment-inherited-job').getAttribute('aria-label'),new RegExp(d.records['Job:'+value].name));
   }
   assert(!/jobsets|mstskl|ccsets|SK_|JB_/.test((await rows.allTextContents()).join(' ')));
   assert(await p.getByRole('combobox',{name:'Original main job TEST assignment',exact:true}).isVisible());
   assert(await p.getByRole('combobox',{name:'EX main job TEST assignment',exact:true}).isVisible());
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await p.goto(root+'?unit='+id);await cat('Skill Sets');
  const lb=p.getByRole('combobox',{name:'Limit Burst TEST assignment',exact:true});
  assert.equal(await lb.inputValue(),w);
  assert.match(await lb.locator('option:checked').textContent(),/^Healing Wind$/);
  await lb.locator('..').getByRole('button',{name:'Open ability',exact:true}).click();
  assert.equal(await p.locator('#kitDetail h2').textContent(),'Healing Wind');
  await p.getByRole('button',{name:'Copy to TEST draft',exact:true}).click();
  await cat('Skill Sets');await lb.selectOption('copy:1');
  assert.match(await p.locator('#status').textContent(),/Saved to Aerith/);
  await p.locator('#reviewTab').click();assert.equal(await p.locator('.review-row').count(),1);
  assert.match(await p.locator('.review-row').textContent(),/Limit Burst/);
  await p.reload();await cat('Skill Sets');assert.equal(await lb.inputValue(),'copy:1');
  assert.match(await lb.locator('..').textContent(),/Original: Healing Wind/);
  await lb.selectOption(w);
  assert.deepEqual(errors,[]);console.log(width+' px: all 11 assigned records, player-facing labels, Healing Wind edit/link/reload');
  await p.close();
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
