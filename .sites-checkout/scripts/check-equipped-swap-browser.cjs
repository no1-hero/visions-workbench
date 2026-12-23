const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const ORIGIN=process.env.CALC_TEST_ORIGIN??'http://127.0.0.1:4187';
const key='visions-workshop:last-party:v1';
const q='?'+new URLSearchParams({mode:'4',unit:'UN_LW_P_ALIA_01','p2-unit':'UN_LW_P_LSWL',gear2:'AF_LW_ACC_152_6','p2-gear2':'AF_LW_ACC_152_6',reincarnation:'max','p2-reincarnation':'off'});
async function run(b,w){
 const c=await b.newContext({viewport:{width:w,height:900}});const p=await c.newPage();const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
 try {
  await c.addInitScript(([k,v])=>{if(!localStorage.getItem(k))localStorage.setItem(k,v)},[key,q]);
  await p.goto(ORIGIN+'/damage-calculator');await p.waitForFunction(()=>document.querySelector('select[name=attackerSlot]')?.value==='1');
  const role=side=>p.locator('select[name='+side+']');
  const set=async(name,value)=>p.locator('[data-damage-calc] [name='+name+']').evaluate((el,v)=>{
    el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
  await p.locator('[data-forecast-pick=target]').click();
  await p.locator('#damage-picker button').filter({hasText:/Lasswell/}).first().click();
  assert.equal(await role('target').inputValue(),'formation:2');
  await p.locator('select[name=ability]').evaluate(e=>{e.value='SK_LW_EC_ALIA_01_C_01C';e.dispatchEvent(new Event('change',{bubbles:true}));});
  assert.equal(await role('ability').inputValue(),'SK_LW_EC_ALIA_01_C_01C');
  const timing=p.locator('[data-damage-tempo] details').filter({has:p.locator('[data-tempo-add]')});
  await timing.locator('summary').click();
  await p.locator('[data-tempo-add]').click();
  const event=p.locator('.tempo-event');
  await event.locator('select').nth(1).selectOption('ct');
  await event.locator('select').nth(2).selectOption('1');
  await event.getByLabel(/CT points/).fill('-20');
  const starts=p.getByLabel('Starting CT',{exact:true});
  await starts.nth(0).fill('7');await starts.nth(1).fill('24');
  await set('attackerFaith','88');await set('targetFaith','61');await set('hitLuck','512');await set('hitTargetLuck','434');
  const timingState=()=>p.locator('[data-damage-tempo]').evaluate(x=>x.workshopEquippedSwapTiming.read());
  const snapshot=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('visions-workshop:damage-calc:v1')));
  const initial=await snapshot(), start=await timingState();
  const request=[];p.on('request',req=>{if(req.url().includes('view=damage-inputs'))request.push(req.url())});
  const swap=p.getByRole('button',{name:'Swap Sides',exact:true}),status=p.locator('[data-damage-swap-status]');
  await swap.click();assert.match(await status.innerText(),/Sides swapped/);
  assert.equal(await role('attackerSlot').inputValue(),'2');assert.equal(await role('target').inputValue(),'formation:1');assert.equal(await role('ability').inputValue(),'');
  const first=await timingState(), draft=await snapshot();
  assert.equal(draft.formation.id,initial.attackers[1].id);
  assert.deepEqual(draft.formation.stats,initial.attackers[1].stats,'defender’s complete equipped snapshot becomes attacker');
  assert.deepEqual(draft.attackers,initial.attackers,'loaded party is immutable');
  assert.deepEqual([draft.values.attackerFaith,draft.values.targetFaith,draft.values.hitLuck,draft.values.hitTargetLuck],['61','88','434','512']);
  assert.deepEqual(first.units,[start.units[1],start.units[0]]);
  assert.deepEqual(first.events,[{...start.events[0],actor:'1',target:'0'}]);
  assert.equal(first.carry,start.carry);
  await swap.click();assert.match(await status.innerText(),/Sides swapped/);
  assert.equal(await role('attackerSlot').inputValue(),'1');assert.equal(await role('target').inputValue(),'formation:2');
  assert.deepEqual(await timingState(),start);
  assert.deepEqual((await snapshot()).formation.stats,initial.formation.stats);
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),q);
  assert.deepEqual(request,[],'swap does not fetch or expose saved snapshot data');
  assert.deepEqual(errors,[]);
  console.log(w+' px: equipped snapshot, Faith/Luck, CT/event/carry, round trip, no refetch or Formation write.');
 }finally{await c.close()}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CALC_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{for(const w of [1280,390])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
