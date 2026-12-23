
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
// Run against the watched local preview; use a fresh browser context per viewport.
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 const data=await (await fetch(root+'/data')).json();
 assert.deepEqual(data.units.filter(u=>u.series==='ff7').map(u=>u.id),['UN_FF7_P_AERT','UN_FF7_P_BART','UN_FF7_P_CLUD','UN_FF7_P_TIFA','UN_FF7_P_SPRT']); assert(data.localeProvenance.manifestSha256);assert(data.localeProvenance.counts.SkillName>=202);
 assert.equal((await fetch(root+'/data',{method:'POST'})).status,405);
 const res=[];
 for(const w of [1440,360]){
 const p=await b.newPage({viewport:{width:w,height:844}}),errs=[];
 p.setDefaultTimeout(4500);p.on('pageerror',e=>errs.push(e.message));await p.goto(root);await p.locator('#kitTab').click();
 const cat=s=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:s,exact:true}).click();
 const change=async input=>{const v=await input.evaluate(x=>[Number(x.value),Number(x.min),Number(x.max)]);assert(v[2]>v[1]);await input.fill(String(v[0]<v[2]?v[0]+1:v[0]-1));await input.press('Tab');assert.match(await p.locator('#status').textContent(),/Saved to/);};
 for(const unit of data.units.filter(u=>u.series==='ff7')){
  await p.locator('#units [data-unit="'+unit.id+'"]').click();
  await cat('Stats');await change(p.locator('#kitDetail input[data-path]').first());
  await cat('Jobs');assert(await p.locator('#kitDetail h2').isVisible());
  await cat('Skill Sets');assert(await p.locator('#kitDetail select').count()>=3);
  assert.equal(await p.locator('#kitDetail select option').filter({hasText:'UN_FF7AC_P_SPRT'}).count(),0);
  await cat('Abilities');const input=p.locator('#kitDetail input[type=number]:enabled').first();await change(input);
  assert.equal(await p.getByRole('button',{name:'Limit & Mastery',exact:true}).count(),0);
  await cat('Effects');assert.match(await p.locator('#kitDetail code').first().textContent(),/Buff|SkillExc/);
  await cat('Board');assert.equal(await p.locator('.kit-nodes button').count(),81);
  await p.getByRole('button',{name:'Node 1',exact:true}).click();await p.getByRole('button',{name:'Edit node',exact:true}).click();
  const board=p.locator('#kitDetail input[type=number]:enabled').first();await change(board);
  await cat('Dream');assert(await p.locator('#kitDetail h2').isVisible());
  await cat('Equipment');assert(await p.locator('#kitDetail h2').isVisible());assert(await p.getByRole('heading',{name:'Existing linked abilities'}).isVisible());
  await cat('Text');const text=p.locator('#kitDetail input[data-path]').first();await text.fill(unit.name+' QA TEST');await text.press('Tab');
  assert.match(await p.locator('#status').textContent(),/Saved to/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  res.push([w,unit.name,81]);
 }
 await p.locator('#reviewTab').click();assert.equal(await p.locator('.review-row').count(),20);
 await p.locator('#undoDraft').click();assert.equal(await p.locator('.review-row').count(),19);
 await p.reload();await p.locator('#reviewTab').click();assert.equal(await p.locator('.review-row').count(),19);
 
 assert.deepEqual(errs,[]);
 await p.goto(root+'?unit=UN_FF7_P_TIFA');
 await cat('Abilities');
 const browser=p.locator('.ability-mobile-browser summary');if(await browser.isVisible())await browser.click();
 const find=p.getByRole('searchbox',{name:'Filter Abilities records'});
 await find.fill('SK_FF7_TIFA_M_2');
 await p.locator('[data-kit-record="Skill:SK_FF7_TIFA_M_2"]').click();
 const range=p.locator('#kitDetail input[data-path=\'["range_l"]\']');
 await range.fill('999999');await range.press('Tab');
 assert.match(await p.locator('#status').textContent(),/Rejected/);
 assert.equal(await range.inputValue(),'1');
 const target=p.locator('#kitDetail select[data-path=\'["target"]\']');
 const codes=data.records['Skill:SK_FF7_TIFA_M_2'].fields.find(f=>f.kind==='choice'&&f.path[0]==='target').choices;
 assert.deepEqual(await target.locator('option').evaluateAll(xs=>xs.map(x=>Number(x.value))),codes);
 await target.selectOption(String(codes.find(n=>n!==Number(data.records['Skill:SK_FF7_TIFA_M_2'].raw.target))));
 assert.match(await p.locator('#status').textContent(),/Saved to/);
 await p.getByRole('button',{name:'Copy to TEST draft'}).click();
 assert.match(await p.locator('#kitDetail h2').textContent(),/TEST copy 1/);
 await cat('Board');
 const board=data.records['UnitAbilityBoard:UN_FF7_P_TIFA'];
 const node=board.raw.panels.findIndex(n=>n.value==='SK_FF7_TIFA_M_2');
 assert(node>=0);
 await p.getByRole('button',{name:'Node '+board.raw.panels[node].panel_id,exact:true}).click();await p.getByRole('button',{name:'Edit node',exact:true}).click();
 const sel=p.locator('#kitDetail select[data-path=\''+JSON.stringify(['panels',node,'value'])+'\']');
 await sel.selectOption('copy:1');assert.equal(await sel.inputValue(),'copy:1');
 await p.getByRole('button',{name:'Open linked record'}).click();assert.match(await p.locator('#kitDetail h2').textContent(),/TEST copy 1/);
 await p.reload();await cat('Board');
 await p.getByRole('button',{name:'Node '+board.raw.panels[node].panel_id,exact:true}).click();await p.getByRole('button',{name:'Edit node',exact:true}).click();
 assert.equal(await sel.inputValue(),'copy:1');
 await p.locator('#units [data-unit="UN_FF7_P_BART"]').click();
 await cat('Abilities');assert.equal(await p.locator('#kit').getByText('TEST copy 1').count(),0);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errs,[]);
 
 await p.close();
 }
 console.log(JSON.stringify(res));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});