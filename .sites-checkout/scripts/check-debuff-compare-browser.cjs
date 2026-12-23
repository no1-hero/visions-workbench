const {chromium}=require('playwright'),assert=require('node:assert/strict');
const ORIGIN=process.env.CALC_TEST_ORIGIN||'http://127.0.0.1:4196';
const key='visions-workshop:last-party:v1';
const party='?'+new URLSearchParams({mode:'4',unit:'UN_LW_P_ALIA_01','p2-unit':'UN_LW_P_LSWL',gear2:'AF_LW_ACC_152_6'});
async function run(browser,width){
 const c=await browser.newContext({viewport:{width,height:900}}),p=await c.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
 try{
  await c.addInitScript(([k,v])=>{if(!localStorage.getItem(k))localStorage.setItem(k,v)},[key,party]);
  await p.goto(ORIGIN+'/damage-calculator');await p.waitForFunction(()=>document.querySelector('select[name=attackerSlot]')?.value==='1');
  await p.locator('[data-forecast-pick=target]').click();
  await p.locator('#damage-picker button').filter({hasText:/Lasswell/}).first().click();
  await p.locator('select[name=ability]').evaluate(e=>{e.value='SK_LW_EC_ALIA_01_C_01C';e.dispatchEvent(new Event('change',{bubbles:true}));});
  const shown=p.locator('[data-forecast-total]'), section=p.locator('[data-damage-debuff-compare]');
  await section.locator(':scope > summary').click();
  const baseline=await shown.textContent(),stash=()=>p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  assert.match(baseline,/\d/);
  const before=await stash(), output=section.locator('[data-debuff-output]');
  await section.getByRole('button',{name:'Attacker ATK',exact:true}).click();
  await section.getByRole('button',{name:'Use % of Basic'}).click();
  const entry=section.locator('[data-debuff-percent]');
  await entry.fill('39');
  const lines=output.locator('div');
  assert.match(await lines.nth(0).innerText(),/ATK.*[\d,]+ → [\d,]+/s);
  const numbers=async(name)=>(await lines.filter({has:p.getByText(name,{exact:true})}).locator('dd').innerText()).match(/[\d,]+/g).map(x=>Number(x.replaceAll(',','')));
  const [a,b]=await numbers('Normal damage');assert.equal(a,Number(baseline.replaceAll(',','')));assert.ok(b<a);
  if(process.env.DEBUFF_SCREENSHOT&&width===390)await section.screenshot({path:process.env.DEBUFF_SCREENSHOT});
  await entry.fill('101');assert.equal(await lines.count(),0);assert.equal(await shown.textContent(),baseline);
  await section.getByRole('button',{name:'Target DEF',exact:true}).click();
  await entry.fill('20');const [d,e]=await numbers('Normal damage');assert.ok(e>=d);
  await section.getByRole('button',{name:'Target Evasion',exact:true}).click();
  await entry.fill('20');assert.ok((await lines.count())>=1);
  const area=await section.evaluate(el=>[el.scrollWidth,el.clientWidth]);assert.ok(area[0]<=area[1]+3,area);
  assert.equal(await stash(),before,'what-if never writes saved data');
  assert.equal(await shown.textContent(),baseline,'live forecast unchanged');
  assert.deepEqual(errors,[]);
  console.log(width+' px: distinct ATK, DEF and Evasion comparisons; invalid what-if ignored; damage and stored builds unchanged.');
 }finally{await c.close()}
}
(async()=>{const b=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox']});try{for(const w of [1280,390])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
