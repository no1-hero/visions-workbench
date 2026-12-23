const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin=process.env.CALC_TEST_ORIGIN??'http://127.0.0.1:4197';
const key='visions-workshop:last-party:v1',q='?'+new URLSearchParams({mode:'4',unit:'UN_FFT_P_AGRA','p2-unit':'UN_LW_P_LSWL'});
async function run(browser,width){
 const c=await browser.newContext({viewport:{width,height:900}}),p=await c.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
 try{
  await c.addInitScript(([k,v])=>{if(!localStorage.getItem(k))localStorage.setItem(k,v)},[key,q]);
  await p.goto(origin+'/damage-calculator');await p.waitForFunction(()=>document.querySelector('select[name=attackerSlot]')?.value==='1');
  await p.locator('[data-forecast-pick=target]').click();
  await p.locator('#damage-picker button').filter({hasText:/Lasswell/}).first().click();
  const select=id=>p.locator('select[name=ability]').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}));return e.value},id);
  const statuses=p.locator('[data-status-forecast]');
  assert.equal(await select('SK_FFT_EC_AGRA_C_01B_MA'),'SK_FFT_EC_AGRA_C_01B_MA');
  const stop=statuses.locator('[data-control-impact=cst]');
  await stop.waitFor();
  assert.match(await stop.innerText(),/Turn delayed.*CT gain.*Frozen.*30 CT ticks/s);
  assert.doesNotMatch(await stop.innerText(),/30 (?:unit|recipient) turns/);
  const before=await p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  await stop.getByRole('button',{name:'View turn order'}).click();
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Turn order & laps');
  assert.equal(await p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),before);
  if(process.env.CONTROL_SCREENSHOT&&width===390)await statuses.screenshot({path:process.env.CONTROL_SCREENSHOT});
  assert.equal(await select('SK_FFT_AGRA_S_1'),'SK_FFT_AGRA_S_1');
  const disable=statuses.locator('[data-control-impact=cda]');
  assert.match(await disable.innerText(),/Action lost.*Movement.*Available.*Action.*Blocked/s);
  assert.equal(await stop.count(),0);
  assert.equal(await select('SK_FFT_AGRA_M_2_MA'),'SK_FFT_AGRA_M_2_MA');
  assert.match(await statuses.locator('[data-control-impact=cmu]').innerText(),/Pending spell.*Cannot release/s);
  assert.equal(await disable.count(),0);
  assert.deepEqual(errors,[]);
  console.log(width+' px: Agrias Stop, Disable and Silence are separate visuals; timeline jump does not edit the scenario.');
 }finally{await c.close()}
}
(async()=>{const b=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox']});try{for(const w of [1280,390])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
