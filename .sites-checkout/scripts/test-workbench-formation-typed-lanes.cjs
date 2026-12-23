const {chromium}=require('playwright'),a=require('node:assert/strict');
const url='http://127.0.0.1:4200/_offline/wotv-record-workbench?unit=UN_FF7_P_AERT';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 for(const test of ['target','multi','remove']){
  const p=await b.newPage({viewport:{width:1440,height:950}});p.setDefaultTimeout(14000);
  p.on('response',async r=>{if(r.url().endsWith('/unit-builder/import')&&!r.ok())console.log('SERVER',r.status(),(await r.text()).slice(0,450))});
  const response=await p.goto(url);console.log(test,response.headers()['x-workshop-local-revision']);
  const d=p.getByRole('dialog');
  const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
  const id=test==='multi'?'SK_LW_TIM_M_3':'SK_FF7_EC_AERT_C_01B';
  const open=async()=>{const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]');
   if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
   await click(card,'Edit ability');await click(d,'Effects');
   if(test!=='multi')await d.getByText('Copy a template or link an upgrade',{exact:true}).click();};
  const side=test==='multi'?'Self':'Target';
  const lane=d.locator('[data-effect-lane="'+(side==='Self'?'s_buffs':'t_buffs')+'"]');
  const add=async id=>{
   await click(d,'Add '+side.toLowerCase()+' effect');
   const row=d.locator('[data-template-choice="Buff:'+id+'"]');
   await row.waitFor({state:'visible'});await row.click();await click(d,'Queue TEST record');
  };
  const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload()};
  await open();
  if(test==='multi'){
   const before=await p.evaluate(()=>localStorage.getItem(storeKey));
   a.deepEqual(await p.evaluate(()=>['s_buffs','t_buffs'].map(l=>attachmentSpec(unit,'Skill:SK_LW_TIM_M_3',l).cap)),[0,0]);
   a.equal(await d.getByRole('button',{name:'Add linked effect',exact:true}).isDisabled(),true);
   await click(d,'Cancel');
   a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),before);
   console.log('PASS Comet zero-capacity self/target lanes stay blocked without a TEST write');
   await p.close();continue;
  }
  if(test==='target')await add('BUFF_FF7_AERT_S_2');
  if(test==='remove'){
   await lane.locator('.effect-native-lane-tools > summary').click();
   await click(lane.locator('[data-effect-index="1"]'),'Remove');
  }
  await save();
  await p.locator('.unit-dossier-job-group').first().waitFor();
  const before=await p.evaluate(()=>localStorage.getItem(storeKey));
  const snap=await p.evaluate(()=>buildPrivateFormationSnapshot(unit));
  console.log(snap.actions.map(x=>[x.key,x.lanePlan]));
  await p.getByText('Formation View',{exact:true}).first().click();
  try {await p.locator('[data-workbench-formation-mount] [data-party-form]').waitFor({state:'attached'});}
  catch(e){console.log((await p.locator('body').innerText()).slice(-4700));throw e;}
  await p.getByText('Private TEST | Sharing off',{exact:true}).waitFor();
  await click(p,'Open TEST Calculator');
  await p.getByRole('button',{name:'Back to Party Formation',exact:true}).waitFor();
  await click(p,'Back to Party Formation');
  await p.locator('[data-workbench-formation-mount] [data-party-form]').waitFor({state:'attached'});
  a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),before);
  console.log('PASS',test);await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
