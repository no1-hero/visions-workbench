const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base='http://127.0.0.1:4200', wb=base+'/_offline/wotv-record-workbench';
const donor=base+'/pages/un-ff7-p-aert';
const fixtures=[
 ['SK_FF7_EC_AERT_C_01B','Ray of the Ancients','Water'],
 ['SK_FF7_AERT_S_3','Sorcerous Storm','Water'],
 ['SK_LW_MKN_S_3','Drain Evocation','Water'],
 ['SK_LW_MKN_WATR_S_1','Water Blade','Water'],
 ['SK_LW_MKN_WATR_M_1_SUB','Waterga Saber','Water'],
 ['SK_LW_TIM_M_3','Comet','Non-elemental'],
 ['SK_FF7_AERT_ATK','Normal Attack',null],
 ['SK_LB_FF7_AERT','Healing Wind',null]
];
const tags=(l)=>l.evaluateAll(nodes=>nodes.map(n=>{
 const i=n.querySelector('img');
 return [n.textContent.trim(),n.title,i?.getAttribute('src')??null,i?.width??null,i?.height??null,i?.alt??null];
}));
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [860,1440]){
  const context=await b.newContext({viewport:{width,height:1000}}),p=await context.newPage(),d=await context.newPage(),errors=[];
  p.setDefaultTimeout(8000);d.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
  const request=await p.request.get(wb+'/data'),snapshot=await request.text();
  if(process.env.WB_ELEMENT_STAGED)await p.route(wb+'/app.js',r=>r.fulfill({body:fs.readFileSync(process.env.WB_ELEMENT_STAGED),contentType:'application/javascript'}));
  await d.goto(donor);await p.goto(wb+'?unit=UN_FF7_P_AERT');
  const details=p.locator('.unit-dossier-editor');await details.waitFor();const before=await p.evaluate(()=>({records:JSON.stringify(data.records),storage:JSON.stringify(localStorage)}));
  for(const [id,name,label] of fixtures){
   const ref=d.locator('.attack-row-summary').filter({has:d.locator('button[data-ability-report='+JSON.stringify(name)+']')}).first();
   await ref.waitFor({state:'attached'});
   const original=await tags(ref.locator('.tag-element'));
   assert.deepEqual(original.map(x=>x[0]),label?[label]:[],name+' donor fixture');
   const row=details.locator('[data-dossier-skill="'+id+'"]');
   await row.waitFor({state:'attached'});
   assert.deepEqual(await tags(row.locator('summary .unit-dossier-row-title [data-chip="element"]')),original,name+' tag/tooltip/art/size/alt must match Unit Browser');
   assert.equal(await row.locator('summary>.unit-dossier-chips [data-chip="element"]').count(),0);
  }
  const ray=details.locator('[data-dossier-skill="SK_FF7_EC_AERT_C_01B"]');
  await ray.locator('summary').scrollIntoViewIfNeeded();
  const art=ray.locator('summary [data-chip="element"] img');
  await art.evaluate(e=>e.decode());assert(await art.evaluate(e=>e.naturalWidth>0));
  if(width===1440&&process.env.WB_ELEMENT_SCREEN)await p.screenshot({path:process.env.WB_ELEMENT_SCREEN});
  await ray.locator('summary').click();
  await ray.getByRole('button',{name:'Open in TEST editor'}).click();
  const dlg=p.getByRole('dialog');
  assert.deepEqual(await tags(dlg.locator('.test-edit-chips [data-chip="element"]')),await tags(ray.locator('summary [data-chip="element"]')));
  await p.keyboard.press('Escape');await dlg.waitFor({state:'hidden'});
  assert.deepEqual(await p.evaluate(()=>{const r=data.records['Skill:SK_LW_TIM_M_3'];return [...abilityRecordChips('Skill:'+r.id,{...r,raw:{...r.raw,elem:[6,3,6,99,0]}},{original:true}).querySelectorAll('[data-chip="element"]')].map(n=>n.textContent)}),['Water','Wind','Non-elemental']);
  assert.deepEqual(await p.evaluate(()=>({records:JSON.stringify(data.records),storage:JSON.stringify(localStorage)})),before);
  assert.equal(await (await p.request.get(wb+'/data')).text(),snapshot);
  assert.deepEqual(errors,[]);
  console.log(width+'px: exact Unit Browser parity for 8 real ability rows; decoded Water art, modal parity, multi/unknown fixture, original records and draft state unchanged.');
  await p.context().close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});