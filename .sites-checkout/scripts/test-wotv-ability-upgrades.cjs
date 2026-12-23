const assert=require('node:assert/strict'), {chromium}=require('playwright'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',aert='UN_FF7_P_AERT';
(async()=>{
 const source=await (await fetch(root+'/data')).json();
 assert.equal(source.units.length,11);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 for(const width of [1440,390,320]){
  const p=await b.newPage({viewport:{width,height:850}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6500);
  if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
  const category=n=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:n,exact:true}).click();
  const choose=async id=>{
   const mobile=p.locator('.ability-mobile-browser summary');if(await mobile.isVisible()&&await p.locator('.ability-mobile-browser').getAttribute('open')===null)await mobile.click();
   await p.locator('[data-kit-record="Skill:'+id+'"]').click();
  };
  for(const u of source.units){
   await p.goto(root+'?unit='+u.id);await category('Abilities');
   const cards=p.locator('.ability-catalog-band [data-kit-record]');
   const actual=await cards.evaluateAll(ns=>ns.map(n=>[n.dataset.kitRecord,Number(n.dataset.unlockOrder)]));
   assert.deepEqual(actual.map(x=>x[0]).sort(),u.records.filter(k=>k.startsWith('Skill:')&&!source.records['Unit:'+u.id].raw.mstskl?.includes(k.slice(6))).sort(),u.id);
   assert(actual.every((x,i)=>!i||x[1]>=actual[i-1][1]),u.id+' sort');
   if(width<=760){const mobile=p.locator('.ability-mobile-browser');assert.equal(await mobile.getAttribute('open'),null);await mobile.locator('summary').click();}
   const native=source.records['Unit:'+u.id].raw;
   assert.equal(await p.getByRole('button',{name:'Limit & Mastery',exact:true}).count(),0);
   if(native.limit){assert.equal(actual.at(-1)[0],'Skill:'+native.limit);
   assert.match(await cards.last().textContent(),/Limit Break/);}else assert.equal(await cards.filter({hasText:'Limit Break'}).count(),0);
   assert.equal(await p.locator('.records h4').filter({hasText:'Limit Break'}).count(),0);
   await category('Jobs');
   assert.deepEqual(await p.locator('[data-mastery-record]').evaluateAll(ns=>ns.map(n=>n.dataset.masteryRecord)),(native.mstskl||[]).map(id=>'Skill:'+id));
   await p.locator('[data-job-role="sub"]').first().click();assert.equal(await p.locator('[data-mastery-record]').count(),0);
   await category('Abilities');
   const board=source.records['UnitAbilityBoard:'+u.id].raw.panels;
   for(const n of board.filter(n=>[7,12,25].includes(n.need_level)&&source.records['Skill:'+n.value])){
     const tag=p.locator('[data-kit-record="Skill:'+n.value+'"]').locator('.ability-unlock-tag');
     assert((await tag.allTextContents()).some(s=>s.startsWith('J'+n.need_level)),u.id+' '+n.value);
     if(n.need_level===25&&(n.get_job??n.applicable_job)===1)assert((await tag.allTextContents()).includes('EX ability'),n.value);
   }
   assert.equal(await p.getByRole('button',{name:'Next',exact:true}).count(),0);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await p.goto(root+'?unit='+aert);await category('Jobs');
  await p.locator('[data-mastery-record="Skill:SK_MA_FF7_AERT_2"]').click();
  const cards=p.locator('#kitDetail .ability-upgrade');assert.equal(await cards.count(),2);
  for(const x of await cards.all()){
   const body=await x.textContent();
   assert.match(body,/Area shape changes; cast range, potency, and linked effects stay the same/);
   const rows=await x.locator('.upgrade-change').evaluateAll(ns=>ns.map(n=>[n.querySelector('strong').textContent,n.querySelector('small')?.textContent])); assert(rows.some(([text,v])=>text==='Inner area setting'&&v==='0 → 1'));assert(rows.some(([text,v])=>text==='Outer area setting'&&v==='1 → 2'));
  }
  assert.match(await cards.nth(0).textContent(),/Pray/);assert.match(await cards.nth(1).textContent(),/Holy Prayer/);
  await cards.nth(0).getByRole('button',{name:/Pray · Before/}).click();
  await p.getByRole('heading',{name:'This ability’s upgrade path',exact:true}).waitFor();
  assert.match(await p.locator('#kitDetail > .ability-unlock-tags').textContent(),/J12/);
  await choose('SK_FF7_EC_AERT_A_01');assert.match(await p.locator('#kitDetail > .ability-unlock-tags').textContent(),/J25.*EX ability/s);
  if(width<=760)assert.equal(await p.locator('.ability-mobile-browser').getAttribute('open'),null);
  await choose('SK_FF7_EC_AERT_C_02B_B');assert.match(await p.locator('#kitDetail > .ability-unlock-tags').textContent(),/J22.*EX ability.*MA2/s);
  await choose('SK_FF7_EC_AERT_A_01B');
  const reraise=p.locator('#kitDetail .ability-upgrade').filter({hasText:'Adds CT Up after Reviving (S)'});
  assert.equal(await reraise.count(),1);
  assert.equal(await reraise.locator('.upgrade-quick-take .upgrade-values').textContent(),'CT source values: 100 / 200');
  assert.match(await reraise.locator('.upgrade-change').first().textContent(),/Raises revival HP: Min → M.*10 → 20; 20 → 40/);
  assert.match(await reraise.textContent(),/Granted by Aerith Reincarnation Passive Ability/);
  assert.equal(await reraise.locator('.upgrade-source-details').getAttribute('open'),null);
  await reraise.locator('.upgrade-quick-take').getByRole('button',{name:'Open effect'}).click();
  assert.equal(await p.locator('.effect-record-trace code').textContent(),'BUFF_FF7_EC_AERT_A_01B_EN');
  for(const u of source.units){
    await p.goto(root+'?unit='+u.id);await p.waitForFunction(id=>unit?.id===id,u.id);
    const quickTakes=await p.evaluate(()=>unit.records.filter(k=>k.startsWith('Skill:')).flatMap(k=>upgradePairs(k,sourceFor(k)).map(pair=>{
      const a=sourceFor('Skill:'+pair.sourceBefore),b=sourceFor('Skill:'+pair.sourceAfter),c=compareAbilityPair(a,b),read=readableAbilityUpgrade(a,b,c);
      return [typeof read.summary==='string'?read.summary:read.summary.text, ...read.notes.map(x=>x.text)];
    })));
    assert(quickTakes.length>0,u.name);assert(quickTakes.every(group=>group[0]?.length&&group.every(t=>!/(?:SK_|BUFF_|SKE_)/.test(t))),u.name);
  }
  const audit=await p.evaluate(()=>Object.values(data.records).filter(r=>r.table==='Skill').flatMap(r=>upgradePairs('Skill:'+r.id,r)));
  assert.equal(audit.length,52);for(const x of audit)assert(source.records['Skill:'+x.sourceBefore]&&source.records['Skill:'+x.sourceAfter]);
  assert.deepEqual(errors,[]);console.log(width+'px: all 11 Mastery/main job and bottom Limit Break placements, unlock sort and EX/J7/J12/J25 labels, 52 upgrade edges, Aerith area comparison and reverse link');await p.close();
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
