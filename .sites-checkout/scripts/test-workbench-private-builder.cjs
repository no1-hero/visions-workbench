const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin='http://127.0.0.1:4200', uid='UN_FF7_P_AERT',sid='SK_LB_FF7_AERT',bid='BUFF_LB_FF7_AERT_1';
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 const editor=await (await browser.newContext()).newPage({viewport:{width:1440,height:960}});
 await editor.goto(origin+'/_offline/wotv-record-workbench');
 await editor.locator('[data-unit="'+uid+'"]').click();
 await editor.locator('.unit-dossier-editor').waitFor();
 await editor.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
 await editor.getByRole('searchbox',{name:'Filter Effects records'}).fill(bid);
 await editor.locator('[data-kit-record="Buff:'+bid+'"]').first().click();
 const modifier=editor.locator('#kitDetail input[data-path=\'["val11"]\']').first();
 a.equal(await modifier.inputValue(),'310');await modifier.fill('320');await modifier.press('Tab');
 const ray='SK_FF7_EC_AERT_C_01B';
 await editor.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Unit',exact:true}).click();
 const categories=editor.getByRole('group',{name:'Unit dossier categories'});
 const familiar='SK_FF7_AERT_M_3';
 for(const [ability,field,before,after] of [[ray,'cost_ap','20','21'],[familiar,'cost_mp','44','45']]){
 const card=editor.locator('[data-dossier-skill="'+ability+'"]').first();
 if(!await card.count())await categories.getByRole('button',{name:ability===familiar?/^Buffs/:/^Active Abilities/}).click();
 if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
 await card.getByRole('button',{name:'Edit ability',exact:true}).click();
 const dialog=editor.getByRole('dialog');
 if(ability===ray){
  await dialog.getByRole('button',{name:'Effects',exact:true}).click();
  await dialog.getByText('Copy a template or link an upgrade',{exact:true}).click();
  await dialog.getByRole('button',{name:'Remove inherited effect',exact:true}).click();
  await dialog.locator('[data-inherited-remove="BUFF_FF7_EC_AERT_C_01B"]').click();
 }
 const settings=dialog.getByRole('button',{name:'Settings',exact:true});
 if(await settings.isVisible())await settings.click();
 const cost=dialog.locator('input[data-path=\'["'+field+'"]\']:visible').first();
 a.equal(await cost.inputValue(),before);await cost.fill(after);
 await dialog.getByRole('button',{name:'Save to TEST',exact:true}).click();
 }
 await editor.reload();await editor.locator('.unit-dossier-editor').waitFor();
 a.deepEqual(await editor.evaluate(id=>{
  const key='Skill:'+id;
  return [data.records[key].raw.cost_mp,materializeFullFork(unit)['Skill:'+copies[variants[unit.id].kit[key]].iname].cost_mp];
 },familiar),[44,45]);
 const issued=await editor.evaluate(id=>{
   const key='Skill:'+id;
   return {revision:data.revision,unitId:unit.id,actions:[{key,next:materializeFullFork(unit)[key.split(':')[0]+':'+copies[variants[unit.id].kit[key]].iname],buffs:{}}],search:'?unit='+unit.id+'&view=damage-inputs'};
 },familiar);
 const request=async payload=>(await editor.request.post(origin+'/unit-builder/import',{headers:{origin},data:{privateFormation:payload}})).json();
 for(const cost of [-1,70,44.5,0,69]){
  const trial=structuredClone(issued);
  trial.actions[0].next.cost_mp=cost;
  const result=await request(trial);
  if([0,69].includes(cost))a.equal(result.status,200);
  else a.match(result.error,/Unsupported effect field or value: cost_mp/);
 }
 const bad=structuredClone(issued);
 bad.actions[0].next.barrier.tar++;
 a.match((await request(bad)).error,/unsupported TEST fields \(barrier\)/);
 const saved=await editor.evaluate(()=>localStorage.getItem(storeKey));
 editor.on('dialog',async d=>{console.log(d.message());await d.dismiss()});
 // This suite explicitly exercises the separate preview compatibility route.
 const [p]=await Promise.all([editor.waitForEvent('popup',{timeout:8000}),editor.evaluate(()=>openPrivateFormation(unit))]);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(15000);
 await p.locator('.formation-grid').waitFor();
 const reference=await editor.context().newPage();
 await reference.goto(origin+'/party-formation?unit='+uid);
 const inspect=q=>q.evaluate(()=>['[data-party-form]','.formation-grid [data-party-formation-card]','[data-party-formation-edit]','[data-party-formation-stats]','dialog'].map(s=>document.querySelectorAll(s).length));
 for(const width of [390,1440]){
  for(const q of [p,reference])await q.setViewportSize({width,height:980});
  for(const page of [p,reference])await page.waitForLoadState('load');
  const observed=await inspect(p),expected=await inspect(reference);
  if(observed.at(-1)!==expected.at(-1))for(const page of [p,reference])console.log(await page.locator('dialog').evaluateAll(ds=>ds.map(d=>d.id||d.className)));
  a.deepEqual(observed,expected);
  a.match(await p.locator('.formation-grid').innerText(),/Aerith \(TEST\)/);
  a.doesNotMatch(await reference.locator('.formation-grid').innerText(),/\(TEST\)/);
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  for(const page of [reference,p]){
   await page.locator('[data-party-formation-stats="1"]').press('Enter');
   await page.locator('.party-stats-dialog[open]').waitFor();
   await page.keyboard.press('Escape');
  }
  a.equal(await p.locator('[data-formation-command=copy]:visible,[data-formation-command=export]:visible').count(),0);
 }
 const menu=p.locator('[data-party-formation-card="1"] .formation-ability-menu');
 await menu.locator('[data-formation-ability-picker]').click();
 const picker=p.locator('dialog.formation-ability-picker-dialog');
 for(const name of ['Protective Familiar','Ray of the Ancients','Healing Wind']){
  await picker.locator('[data-party-ability="'+name+'"]').first().click();
  const modal=p.locator('dialog[open]').last();
  await modal.waitFor();
  const detail=await modal.innerText();
  a.match(detail,/Active TEST action/);
  if(name==='Ray of the Ancients'){
   a.match(detail,/21 AP/);a.match(detail,/AP reduction/);a.doesNotMatch(detail,/Immobilize/i);
  }else if(name==='Protective Familiar')a.match(detail,/45 TP[\s\S]*35% reduction/);
  else a.match(detail,/320%[\s\S]*DEF/);
  await p.keyboard.press('Escape');
 }
 await p.keyboard.press('Escape');
 await reference.close();
 const storage=()=>editor.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
 const original=await storage();
 await p.locator('[data-party-formation-edit="1"][data-party-formation-field="gear1"]').click();
 await p.locator('[data-party-pick-query]:visible').fill("Sage's Staff");
 await p.getByText("Sage's Staff +6",{exact:true}).filter({visible:true}).first().click();
 await p.waitForURL(/builder\?.*gear1=AF_LW_ROD_007_6/);
 await p.locator('[data-party-formation-stats="1"]').click();
 await p.locator('.party-stats-dialog[open]').waitFor();
 await p.keyboard.press('Escape');
 await p.getByText('Open TEST Calculator').click();
 const report=p.getByRole('region',{name:'Calculator Formation inputs'});
 await report.getByText(/Protective Familiar.*45 TP/).waitFor();
 await report.getByText(/Ray of the Ancients.*21 AP/).waitFor();
 const move=p.locator('select[name=ability]');
 await move.locator('option[value="'+sid+'1"]').waitFor({state:'attached'});
 for(const id of [sid,ray]){
  await p.locator('[data-forecast-pick=ability]:visible').first().click();
  const picker=p.locator('#damage-picker');
  const row=picker.getByRole('button',{name:id===sid?/Healing Wind/:/Ray of the Ancients/}).first();
  const details=await row.innerText();
  if(id===sid)a.match(details,/320%/);
  else {a.match(details,/21 AP/);a.match(details,/185%/);a.match(details,/AP reduction.*20/);a.doesNotMatch(details,/Immobilize/i);}
  await row.click();
  a.equal(await move.inputValue(),id+'1');
  if(id===sid){
   await p.getByText('Adjust healing inputs',{exact:true}).click();
   for(const [name,value] of Object.entries({healMag:2436,healCasterFaith:97,healTargetFaith:50,healPower:0}))
    await p.locator('input[name='+name+']').fill(String(value));
   await p.getByText('11,458 HP',{exact:true}).first().waitFor();
   await p.locator('input[name=healMaxHp]').fill('5000');
   await p.locator('input[name=healCurrentHp]').fill('4500');
   await p.getByText('500 HP',{exact:true}).first().waitFor();
  }
 }
 await p.getByRole('button',{name:'Show Original',exact:true}).click();
 await report.getByText(/Protective Familiar.*44 TP/).waitFor();
 await report.getByText(/Ray of the Ancients.*20 AP/).waitFor();
 await p.locator('[data-forecast-pick=ability]:visible').first().click();
 await p.locator('#damage-picker').getByRole('button',{name:/Ray of the Ancients/}).filter({hasText:/Immobilize/}).waitFor();
 await p.keyboard.press('Escape');
 await p.getByRole('button',{name:'Show TEST',exact:true}).click();
 await report.getByText(/Protective Familiar.*45 TP/).waitFor();
 a.equal(await storage(),original);
 a.equal(await editor.evaluate(()=>localStorage.getItem(storeKey)),saved);
 a.deepEqual(errors,[]);
 await editor.evaluate(()=>localStorage.setItem(storeKey,'{}'));
 await p.getByText(/Draft changed/).waitFor();
 await p.reload();
 await p.getByText(/Draft changed/).waitFor();
 console.log('PASS', (await (await editor.request.get(origin+'/_offline/status')).json()).revision);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
