const assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin=process.env.CALC_TEST_ORIGIN??'http://127.0.0.1:4203';
const key='visions-workshop:last-party:v1',q='?'+new URLSearchParams({mode:'4',unit:'UN_LW_P_ALIA_01','p2-unit':'UN_LW_P_LSWL'});
async function run(b,width){
 const c=await b.newContext({viewport:{width,height:900}}),p=await c.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
 try{
  await c.addInitScript(([k,v])=>{if(!localStorage.getItem(k))localStorage.setItem(k,v)},[key,q]);
  await p.goto(origin+'/damage-calculator');await p.waitForFunction(()=>document.querySelector('select[name=attackerSlot]')?.value==='1');
  const choose=p.locator('[data-damage-result-next]');
  await choose.waitFor({state:'visible'});
  assert.match(await p.locator('[data-forecast-attacker] [data-forecast-build-source]').innerText(),/Current Formation/);
  await choose.click();
  const dialog=p.locator('#damage-picker'), search=dialog.locator('[data-damage-picker-search]');
  await search.fill('CT Down');
  const card=dialog.locator('[data-ability-choice]').filter({hasText:'Stag Impact'});
  assert.match(await card.innerText(),/Matched effect: CT Down/);
  console.log('Card:',(await card.innerText()).replaceAll('\n',' | '));
  assert.deepEqual(await card.locator('[data-damage-command-cost]').evaluateAll(rows=>rows.map(r=>r.dataset.damageCommandCost)),['ap','tp','uses']);
  await dialog.locator('[data-damage-picker-close]').click();
  await choose.click();assert.equal(await search.inputValue(),'CT Down');
  // Reopen with a user-selected filter that excludes the exact CT result.
  const filters=dialog.locator('[data-damage-picker-filters]');
  if(await filters.getByRole('button',{name:'Area attack',exact:true}).count()){
    await filters.getByRole('button',{name:'Area attack',exact:true}).click();
    await dialog.locator('[data-damage-picker-close]').click();
    await choose.click();
    assert.match(await dialog.locator('[data-damage-picker-active-summary]').innerText(),/Area attack/);
    await dialog.locator('[data-damage-picker-clear]').click();
    assert.equal(await search.inputValue(),'CT Down');
  }
  await card.click();assert.equal(await p.locator('select[name=ability]').inputValue(),'SK_LW_EC_ALIA_01_C_01C');
  await p.locator('#damage-forecast [data-forecast-pick=target]').click();
  await dialog.locator('[data-damage-picker-formation-list] button').filter({hasText:/Lasswell/}).first().click();
  assert.match(await p.locator('[data-forecast-target] [data-forecast-build-source]').innerText(),/Current Formation/);
  const total=p.locator('[data-forecast-total]');
  assert.match(await total.textContent(),/\d/);
  const change=async(name,n)=>p.locator('[data-damage-calc] input[name='+name+']').evaluate((el,val)=>{
    el.value=val;el.dispatchEvent(new Event('input',{bubbles:true}));
  },n);
  await change('typeLinks','3');
  assert.match(await p.locator('[data-damage-impact-factors]').innerText(),/Existing chains/);
  await change('typeLinks','0');
  const stage=p.locator('[data-damage-forecast-breakdown]').filter({has:p.getByText('Show damage stages',{exact:true})});
  const stageRows=p.locator('[data-damage-stages] tr');
  assert.equal(await stageRows.count(),0,'stages deferred until requested');
  await stage.locator('summary').click();assert.ok(await stageRows.count());
  await p.locator('[data-edit-attacker]').click();assert.match(await p.locator('#damage-settings-title').innerText(),/Attacker settings/);
  await p.locator('[data-damage-settings-close]').click();
  await p.locator('[data-edit-target]').click();assert.match(await p.locator('#damage-settings-title').innerText(),/Target settings/);
  await p.locator('[data-damage-settings-close]').click();
  if(width===390){
    const bar=p.locator('[data-damage-mini-matchup]');
    await p.locator('#damage-result').evaluate(x=>x.scrollIntoView());
    await bar.waitFor({state:'visible'});
    if(process.env.CALC_PAGE_SCREENSHOT)await bar.screenshot({path:process.env.CALC_PAGE_SCREENSHOT});
    await bar.locator('[data-mini-collapse]').click();
    assert.equal(await bar.locator('[data-mini-picks]').isVisible(),false);
    await bar.locator('[data-mini-collapse]').click();assert.equal(await bar.locator('[data-mini-picks]').isVisible(),true);
  }
  assert.deepEqual(errors,[]);
  console.log(width+' px: empty-state CTA; exact Stag Impact effect reason; saved query + filters; build-source labels; separate settings; deferred stage table; compact bar.');
 }finally{await c.close()}
}
(async()=>{const b=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox']});try{for(const w of [1280,390])await run(b,w)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
