// Run against the canonical review server with NODE_PATH for Playwright and WORKSHOP_CHROMIUM.
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const origin=process.env.WORKSHOP_ORIGIN||'http://127.0.0.1:4200';
const formKey='visions-workshop:last-party:v1';
const certainty='[data-damage-result-certainty]', total='[data-forecast-total]';
const species=/Target species is unknown; species bonuses are excluded\./;
const protection=/Protect or Shell reduction is not included without a verified rate\./;
const builds=[
 {size:1920,attacker:'UN_FFT_P_AGRA',move:'SK_FFT_AGRA_ATK',guard:'targetProtect',rate:'protectRate'},
 {size:390,attacker:'UN_LW_P_ALIA_02',move:'SK_LW_DMC_ATK',guard:'targetShell',rate:'shellRate'}
];
async function run(browser,{size,attacker,move,guard,rate}){
 const context=await browser.newContext({viewport:{width:size,height:size===1920?1080:844},isMobile:size===390,hasTouch:size===390});
 const p=await context.newPage(),runtime=[];p.on('pageerror',e=>runtime.push(e.message));p.setDefaultTimeout(15000);
 const text=sel=>p.locator(sel).textContent();
 const change=(name,value)=>p.locator('[name="'+name+'"]').evaluate((e,v)=>{
  if(e.type==='checkbox')e.checked=v;else e.value=v;
  e.dispatchEvent(new Event('input',{bubbles:true}));
  e.dispatchEvent(new Event('change',{bubbles:true}));return e.type==='checkbox'?e.checked:e.value;
 },value);
 const pickTarget=async label=>{
  await p.locator('[data-forecast-pick="target"]:visible').first().click();
  if(label.source==='Belle')await p.locator('[data-damage-picker-search]').fill('Belle');
  await p.locator('#damage-picker button:visible').filter({hasText:label}).first().click();
 };
 try{
  const query='?unit='+attacker+'&p2-unit=UN_LW_P_BELL&mode=4';
  const record=await (await p.request.get(origin+'/party-formation'+query+'&view=damage-inputs')).json();
  assert.equal(record.attackers[1].species[0],1);
  assert(Object.entries(record.attacker.offense).some(([key,x])=>key.includes('Man Eater')&&x>0));
  await context.addInitScript(([k,v])=>{if(!localStorage.getItem(k))localStorage.setItem(k,v);},[formKey,query]);
  const route=size===1920?'/matchup-lab?view=single':'/damage-calculator';
  const page=await p.goto(origin+route);
  await p.waitForFunction(id=>Array.from(document.querySelectorAll('[name=ability] option')).some(x=>x.value===id),move);
  assert.equal(await change('ability',move),move);
  await pickTarget(/Custom target/);
  await p.waitForFunction(sel=>/\d/.test(document.querySelector(sel)?.textContent),total);
  const custom=await text(total),speciesNote=await text(certainty);
  if(size===1920){const cards=await text("[data-matchup-cards]");assert(cards.includes(speciesNote));}
  assert.equal(await change(guard,true),true);
  const noRate=await text(total),unknown=await text(certainty);
  if(size===1920)assert((await text("[data-matchup-cards]")).includes(unknown));
  assert.equal(custom,noRate,'unknown protection must not invent mitigation');
  assert.equal(custom,size===1920?'840':'1,200','disclosure must not change the archived fixture total');
  assert.equal(await change(rate,'25'),'25');
  const known=await text(certainty),reduced=await text(total);
  if(size===1920)assert((await text("[data-matchup-cards]")).includes(known));
  assert.equal(reduced,size===1920?'630':'900','existing 25% calculation is unchanged');
  if(await p.locator("#damage-settings[open]").count())await p.keyboard.press("Escape");
  await pickTarget(/Belle/);
  const human=await text(certainty);
  assert.match(speciesNote,species);assert.match(unknown,protection);
  assert.doesNotMatch(known,protection);assert.doesNotMatch(human,species);
  assert.deepEqual(runtime,[]);
  console.log(JSON.stringify({size,build:await page.headerValue('x-workshop-local-revision'),guard,custom,noRate,reduced,speciesNote,unknown,known,human}));
 }finally{await context.close();}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true,args:['--no-sandbox']});try{for(const build of builds)await run(b,build)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
