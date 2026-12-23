const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench', cand=process.env.WBCAND;
const ids=['UN_FF7_P_AERT','UN_FF7_P_BART','UN_FF7_P_CLUD','UN_FF7_P_TIFA','UN_FF7_P_SPRT','UN_NIER_P_N2TB','UN_NIER_P_N9TS','UN_NIER_P_N2TA','UN_NIER_P_N2TB_01','UN_NIER_P_ADAM','UN_NIER_P_EVE'];
(async()=>{
 const data=await (await fetch(root+'/data')).json();assert.equal(data.revision,'311aa900413fdc832e8cb5300ed0ac3ca6e8f6deb332d210fc414f7caa579793');assert.deepEqual(data.units.map(u=>u.id),ids);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 for(const width of [1440,360]){
  const page=await b.newPage({viewport:{width,height:850}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6500);await page.route(/review-zip|download/i,r=>r.abort());
  if(!process.env.WBTEST_LIVE){
  await page.route(root+'?**',r=>r.fulfill({path:path.join(cand,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));
  await page.route(root+'/app.js',r=>r.fulfill({path:path.join(cand,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));
  }
  const jobs=async()=>{await page.locator('#kitTab').click();await page.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Jobs',exact:true}).click();};
  const slot=id=>page.locator('.job-slots [data-kit-record="Job:'+id+'"]');
  for(const id of ids){
   await page.goto(root+'?unit='+id);await jobs();
   const raw=data.records['Unit:'+id].raw, ex=raw.ccsets.find(x=>x.m).m, [base,...sub]=raw.jobsets;
   const nav=page.getByRole('navigation',{name:'Assigned job slots'});
   assert.deepEqual(await nav.locator('button').evaluateAll(bs=>bs.map(b=>b.dataset.kitRecord)),[base,ex,...sub].map(x=>'Job:'+x));
   assert.equal(await slot(ex).getAttribute('aria-pressed'),'true');
   assert.equal(await slot(base).getAttribute('data-job-role'),'base');
   assert.deepEqual(await nav.locator('[data-job-role="sub"]').evaluateAll(bs=>bs.map(b=>b.dataset.kitRecord)),sub.map(x=>'Job:'+x));
   assert.equal(await page.locator('.job-costs').getAttribute('open'),null);
   assert.equal(await page.getByRole('searchbox',{name:'Filter Jobs records'}).count(),0);
   assert(!/JBLV_/.test(await nav.textContent()));
   if(id===ids[0]){assert.match(await slot(ex).textContent(),/EX main job.*White Mage \(FFVIIR\)/s);assert.match(await slot(base).textContent(),/Original main job.*White Mage \(FFVIIR\)/s);
     assert.match(await slot(sub[0]).textContent(),/Time Mage/);assert.match(await slot(sub[1]).textContent(),/Rune Knight/);}
   await slot(base).click();assert.equal(await slot(base).getAttribute('aria-pressed'),'true');
   assert.equal(await page.getByRole('button',{name:'Job Lv. '+data.records['Job:'+base].raw.ranks.length,exact:true}).getAttribute('aria-pressed'),'true');
   await slot(ex).click();
   const rank=(data.records['Job:'+ex].raw.ranks.length-1);
   const hp=page.locator('#kitDetail input[data-path=\''+JSON.stringify(['ranks',rank,'hp'])+'\']');
   const old=Number(await hp.inputValue());const max=Number(await hp.getAttribute('max'));const v=old<max?old+1:old-1;
   await hp.fill(String(v));await hp.press('Tab');assert.match(await page.locator('#status').textContent(),/Saved to/);
   await page.locator('#reviewTab').click();assert.equal(await page.locator('.review-row').count(),1);
   await page.reload();await jobs();assert.equal(Number(await hp.inputValue()),v);
   await hp.fill(String(old));await hp.press('Tab');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
  }
  const shared='JB_LW_MSW_THUN';
  const native=data.records['Job:'+shared].raw;
  const origin=data.jobGrowthOrigins['Job:'+native.origin];
  assert.equal(native.ranks.length,1);
  assert.equal(origin.iname,'JB_LW_MSW_FIRE');
  assert.equal(origin.ranks.length,15);
  for(const owner of [ids[2],ids[6]]){
   await page.goto(root+'?unit='+owner);await jobs();await slot(shared).click();
   const detail=page.locator('#kitDetail');
   assert.equal(await detail.getByRole('button',{name:'Job Lv. 15',exact:true}).getAttribute('aria-pressed'),'true');
   assert.match(await detail.innerText(),/Inherited growth curve.*read-only here/);
   assert.equal(await detail.locator('input[data-path*=ranks]').count(),0);
   assert.equal(await detail.getByText('Growth source ID',{exact:true}).count(),1);
  }
  await page.locator('.job-costs summary').click();
  const costLink=page.locator('.job-costs .links button').first();await costLink.click();
  assert(await page.getByRole('button',{name:'Back to assigned job slots'}).isVisible());
  assert(await page.locator('#kitDetail h2').isVisible());
  await page.getByRole('button',{name:'Back to assigned job slots'}).click();
  assert.equal(await page.locator('.job-slots button').count(),4);
  assert.deepEqual(errors,[]);
  console.log(width+' px: 11 exact slot sets, EX default, one TEST rank edit/reload, Cloud and 9S inherited shared-job source protection, and cost drilldown');
  await page.close();
 }
 assert.equal((await fetch(root+'/data',{method:'POST'})).status,405);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
