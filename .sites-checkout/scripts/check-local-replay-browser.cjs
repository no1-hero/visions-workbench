const {chromium}=require('playwright');const A=require('node:assert/strict');const fs=require('node:fs/promises');
const origin=process.env.CALC_TEST_ORIGIN??'http://127.0.0.1:4193';
const key='visions-workshop:last-party:v1';
const draft='visions-workshop:damage-calc:v1';
async function run(browser,width){
 const c=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
 try{
  await c.addInitScript(k=>localStorage.setItem(k,'?mode=4&unit=UN_LW_P_ALIA_01&p2-unit=UN_LW_P_LSWL&gear2=AF_LW_ACC_152_6'),key);
  const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(origin+'/damage-calculator');await p.waitForFunction(()=>document.querySelector('select[name=attackerSlot]')?.value==='1');
  await p.locator('[data-forecast-pick=target]').click();
  await p.locator('#damage-picker button').filter({hasText:/Lasswell/}).first().click();
  await p.locator('select[name=ability]').evaluate(e=>{e.value='SK_LW_EC_ALIA_01_C_01C';e.dispatchEvent(new Event('change',{bubbles:true}));});
  await p.locator('[data-damage-tempo] details').filter({has:p.locator('[data-tempo-add]')}).locator('summary').click();
  await p.locator('[data-tempo-add]').click();
  const event=p.locator('.tempo-event');await event.locator('select').nth(1).selectOption('ct');await event.locator('select').nth(2).selectOption('1');
  await event.getByLabel(/CT points/).fill('-20');
  const save=p.locator('[data-damage-replay-download]');await p.getByText('Local JSON replay',{exact:true}).click();
  const downloading=p.waitForEvent('download');await save.click();
  const download=await downloading;A.equal(download.suggestedFilename(),'workshop-calculator-replay.json');
  const content=await fs.readFile(await download.path(),'utf8'), replay=JSON.parse(content);
  A.equal(replay.move,'Stag Impact');A.equal(replay.timing.events[0].amount,-20);A.ok(replay.timing.turns.length>0);
  A.equal(replay.damage.normal,(await p.locator('[data-forecast-total]').textContent()).trim());
  const old=await p.evaluate(k=>localStorage.getItem(k),draft);
  const requests=[];p.on('request',r=>{if(r.method()!=='GET'||r.url().includes('public-build')||r.url().includes('view=damage-inputs'))requests.push(r.url())});
  const inFile=p.locator('[data-damage-replay-file]'), box=p.locator('[data-damage-replay-output]'), status=p.locator('[data-damage-replay-status]');
  await inFile.setInputFiles({name:'again.json',mimeType:'application/json',buffer:Buffer.from(content)});
  await box.waitFor({state:'visible'});A.match(await box.innerText(),/Stag Impact/);A.match(await status.innerText(),/unchanged/);
  A.equal(await p.evaluate(k=>localStorage.getItem(k),draft),old);A.deepEqual(requests,[]);
  // Text-shaped private labels render as text, not as markup or network requests.
  const altered={...replay,units:[{...replay.units[0],name:'Aileen (TEST) <example>'},replay.units[1]]};
  await inFile.setInputFiles({name:'private.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(altered))});
  await p.waitForFunction(()=>document.querySelector('[data-damage-replay-output]')?.textContent.includes('Aileen (TEST) <example>'));
  A.equal(await box.locator('example').count(),0);A.deepEqual(requests,[]);
  await inFile.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"x":true}')});
  await p.waitForFunction(()=>document.querySelector('[data-damage-replay-status]')?.textContent.includes('not a valid'));
  A.match(await box.innerText(),/Aileen \(TEST\)/);A.deepEqual(errs,[]);
  console.log(width+' px: local JSON download/import preserves damage, recorded CT and private label, rejects invalid records, and never updates or uploads the active build.');
 }finally{await c.close()}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CALC_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{for(const w of [1280,390])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
