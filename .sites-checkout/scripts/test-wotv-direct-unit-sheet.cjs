const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench', cand=process.env.WBCAND;
const ids=['UN_FF7_P_AERT','UN_FF7_P_BART','UN_FF7_P_CLUD','UN_FF7_P_TIFA','UN_FF7_P_SPRT','UN_NIER_P_N2TB','UN_NIER_P_N9TS','UN_NIER_P_N2TA','UN_NIER_P_N2TB_01','UN_NIER_P_ADAM','UN_NIER_P_EVE'];
(async()=>{
 const data=await (await fetch(root+'/data')).json(); assert.equal(data.revision,'bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17'); assert.deepEqual(data.units.map(u=>u.id),ids);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 for(const width of [1440,360]){
  const page=await b.newPage({viewport:{width,height:850}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(!process.env.WBTEST_LIVE){
  await page.route(root+'?**',r=>r.fulfill({path:path.join(cand,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));
  await page.route(root+'/app.js',r=>r.fulfill({path:path.join(cand,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));
  }
  for(const id of ids){
   await page.goto(root+'?unit='+id);await page.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Stats',exact:true}).click();
   const sheet=page.locator('.unit-sheet');await sheet.waitFor({timeout:5000});
   const raw=data.records['Unit:'+id].raw;
   const tier=raw.status.length-1, hp=raw.status[tier].hp;
   const hpField=sheet.getByRole('spinbutton',{name:'HP TEST draft',exact:true});
   const row=hpField.locator('xpath=../..');
   assert.equal(await hpField.inputValue(),String(hp));
   assert.equal(await row.locator('[data-original]').textContent(),String(hp));
   const def=sheet.getByRole('spinbutton',{name:'DEF TEST draft',exact:true});
   if(Object.hasOwn(raw.status[tier],'def'))assert.equal(await def.inputValue(),String(raw.status[tier].def));
   if(id===ids[0]){assert.match(await sheet.locator('.unit-sheet-jobs').textContent(),/EX main job: White Mage \(FFVIIR\)/);assert.equal(hp,1230);}
   await hpField.fill(String(hp+1));await hpField.press('Tab');
   assert.equal(await row.locator('[data-delta]').textContent(),'+1');
   assert.match(await sheet.locator('.unit-sheet-review').textContent(),/1 raw stat changed/);
   await page.locator('#reviewTab').click();
   assert.equal(await page.locator('.review-row').count(),1);
   assert.match(await page.locator('.review-row').textContent(),/Raw HP/);
   await page.reload();await page.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Stats',exact:true}).click();await hpField.waitFor();
   assert.equal(await hpField.inputValue(),String(hp+1));
   assert.equal(await row.locator('[data-original]').textContent(),String(hp));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await hpField.fill(String(hp));await hpField.press('Tab');
   assert.match(await sheet.locator('.unit-sheet-review').textContent(),/No changes yet/);
   assert.deepEqual(errors,[]);
  }
  console.log(width+' px: all 11 TEST edits, exact single diff, original, reload, revert, no overflow');
  await page.close();
 }
 assert.equal((await fetch(root+'/data',{method:'POST'})).status,405);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
