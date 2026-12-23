const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin=process.env.CALC_TEST_ORIGIN??'http://127.0.0.1:4201';
const key='visions-workshop:last-party:v1',q='?'+new URLSearchParams({mode:'4',unit:'UN_LW_P_FRVA','p2-unit':'UN_LW_P_LSWL'});
async function run(browser,width){
 const c=await browser.newContext({viewport:{width,height:900}}),p=await c.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
 try{
  await c.addInitScript(([k,v])=>{if(!localStorage.getItem(k))localStorage.setItem(k,v)},[key,q]);
  await p.goto(origin+'/damage-calculator');await p.waitForFunction(()=>document.querySelector('select[name=attackerSlot]')?.value==='1');
  await p.locator('[data-forecast-pick=target]').click();
  await p.locator('#damage-picker button').filter({hasText:/Lasswell/}).first().click();
  await p.locator('select[name=ability]').evaluate(e=>{e.value='SK_LW_EC_FRVA_C_01B';e.dispatchEvent(new Event('change',{bubbles:true}));});
  const card=p.locator('[data-turn-end-status=frz]'),out=card.locator('[data-frostbite-output]');
  await card.waitFor();
  const core=p.locator('[data-forecast-total]'),before=await core.textContent();
  const storage=()=>p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  const saved=await storage();
  await card.locator('[data-frostbite-ap=max]').fill('209');
  assert.match(await out.innerText(),/20 AP drained per turn-end/);
  assert.equal(await out.locator('dd').count(),0,'do not invent current AP');
  await card.locator('[data-frostbite-ap=ap]').fill('45');
  assert.deepEqual(await out.locator('dd').allTextContents(),['45 → 25 AP','25 → 5 AP','5 → 0 AP']);
  if(process.env.FROSTBITE_SCREENSHOT&&width===390)await p.locator('[data-status-forecast]').screenshot({path:process.env.FROSTBITE_SCREENSHOT});
  await card.locator('[data-frostbite-ap=ap]').fill('210');
  assert.equal(await out.locator('dd').count(),0);
  assert.equal(await core.textContent(),before,'local AP validation cannot change the hit');
  assert.equal(await storage(),saved);
  assert.deepEqual(errors,[]);
  console.log(width+' px: loaded move, manual AP, floor/cap, zero, no HP or saved-state mutation.');
 }finally{await c.close()}
}
(async()=>{const b=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox']});try{for(const w of [1280,390])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
