const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin=process.env.CALC_TEST_ORIGIN??'http://127.0.0.1:4199';
const key='visions-workshop:last-party:v1',q='?'+new URLSearchParams({mode:'4',unit:'UN_LW_P_MDNA','p2-unit':'UN_LW_P_LSWL'});
async function run(browser,width){
 const c=await browser.newContext({viewport:{width,height:900}}),p=await c.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
 try{
  await c.addInitScript(([k,v])=>{if(!localStorage.getItem(k))localStorage.setItem(k,v)},[key,q]);
  await p.goto(origin+'/damage-calculator');await p.waitForFunction(()=>document.querySelector('select[name=attackerSlot]')?.value==='1');
  await p.locator('[data-forecast-pick=target]').click();
  await p.locator('#damage-picker button').filter({hasText:/Lasswell/}).first().click();
  await p.locator('select[name=ability]').evaluate(e=>{e.value='SK_LW_BLM_M_1_INIT';e.dispatchEvent(new Event('change',{bubbles:true}));});
  const hp=async(name,n)=>p.locator('input[name='+name+']').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));},n);
  await hp('targetMaxHP',12000);await hp('targetHP',10000);
  const details=p.locator('[data-turn-end-status=cpo]');
  await details.waitFor();
  assert.match(await details.innerText(),/15% of Max HP per tick = 1,800 damage/);
  const normal=Number((await p.locator('[data-forecast-total]').textContent()).replaceAll(',',''));
  const after=10000-normal;
  assert.ok(after>1800);
  const rows=details.locator('dl>div');
  const row=(await rows.first().locator('dd').innerText()).match(/[\d,]+/g).map(n=>Number(n.replaceAll(',','')));
  assert.deepEqual(row,[after,after-1800],'Poison starts on target turn-end after the main hit');
  if(process.env.POISON_SCREENSHOT&&width===390)await p.locator('[data-status-forecast]').screenshot({path:process.env.POISON_SCREENSHOT});
  const main=p.locator('[data-damage-tempo]'),compare=main.locator('[data-tempo-debuff-compare]');
  await main.locator('[data-tempo-units]').locator('..').locator(':scope > summary').click();
  const agi=main.getByLabel('Battle AGI override',{exact:true});
  await agi.nth(0).fill('120');
  await main.getByLabel('Starting CT',{exact:true}).nth(0).fill('80');
  await compare.locator(':scope > summary').click();
  await compare.locator('[data-tempo-debuff-recipient="0"]').click();
  await compare.getByLabel('Effective AGI points down').fill('30');
  assert.match(await compare.innerText(),/Banked CT at start\s+80\s+80\s*· unchanged\s+Future CT per tick\s+12\s+9/);
  assert.equal(await main.getByLabel('Starting CT',{exact:true}).nth(0).inputValue(),'80');
  assert.equal(await p.locator('[data-forecast-total]').textContent(),normal.toLocaleString('en-US'));
  assert.deepEqual(errors,[]);
  console.log(width+' px: Poison starts from post-hit HP, no double-count, no banked CT loss, correct gain.');
 }finally{await c.close()}
}
(async()=>{const b=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox']});try{for(const w of [1280,390])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
