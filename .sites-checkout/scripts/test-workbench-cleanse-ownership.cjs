const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const unitId='UN_FF7_P_AERT',heal='SK_LB_FF7_AERT',donor='BUFF_LB_FF9_DAGR_1';
const click=(box,name)=>box.getByRole('button',{name,exact:true}).click();
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});
  p.setDefaultTimeout(9000);
  const errors=[],downloads=[];
  if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));p.on('pageerror',e=>errors.push(e.message));
  await p.route(/review-zip|download/i,r=>{downloads.push(r.request().url());return r.abort()});
  const res=await p.goto(root+'?unit='+unitId);
  const revision=res.headers()['x-workshop-local-revision'];
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable cleanse ownership QA');
  await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
  const d=p.locator('dialog[open]').last();
  const open=async()=>{
   await p.locator('#kitTab').click();
   await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+heal+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   await click(c,'Edit ability');await click(d,'Effects');
   return d.getByRole('combobox',{name:'Cleanse debuffs',exact:true});
  };
  const save=async()=>{
   await click(d,'Save to TEST');
   if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
   await p.reload();await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
  };
  const sel=await open();await sel.selectOption(donor);
  await save();
  const result=await p.evaluate(({heal,donor})=>{
   const key='Skill:'+heal;
   const original=data.records[key].raw;
   const choice=copies[variants[unit.id]?.kit[key]];
   const read=()=>{
    const material=materializeFullFork(unit),skill=material?.['Skill:'+choice.iname];
    const id=skill?.t_buffs?.at(-1);
    return {id,links:skill?.t_buffs,owned:material?.['Buff:'+id]??null,
     effective:structuredClone(workbenchDescriptionBuff(id,material)??null)};
   };
   const base=read();
   // Change only this isolated page's fixture; never the Launcher or a saved record.
   const archived=healingCleanseRaw(donor),savedTiming=archived.timing;
   const resident=data.records['Buff:'+donor]?.raw,old=resident?.timing;
   const untouched=structuredClone(original.t_buffs);
   try{
    archived.timing=savedTiming===1?2:1;
    if(resident)resident.timing=archived.timing;
    const donorTiming=workbenchDescriptionBuff(donor,null)?.timing;
    return {base,changed:read(),sourceTiming:savedTiming,donorTiming,original:untouched};
   }finally{archived.timing=savedTiming;if(resident)resident.timing=old;}
  },{heal,donor});
  assert.deepEqual(errors,[]);assert.deepEqual(downloads,[]);
  assert.deepEqual(result.base.links.slice(0,-1),result.original,'Native healing and DEF links stay intact');
  assert.notEqual(result.donorTiming,result.sourceTiming,'Negative control: fixture must actually change the donor');
  console.log(JSON.stringify({revision,expected:'owned Buff with independent payload',linkedId:result.base.id,owned:!!result.base.owned,
   originalLinksIntact:true,donorTiming:[result.sourceTiming,result.donorTiming],
   testTiming:[result.base.effective?.timing,result.changed.effective?.timing]}));
  assert.ok(result.base.id!==donor&&result.base.owned&&result.changed.effective?.timing===result.base.effective?.timing,
    'Ownership gate: a saved cleanse must own its Buff and stay unchanged when the donor changes');
  const state=()=>p.evaluate(({heal,donor})=>{
    const key='Skill:'+heal,c=copies[variants[unit.id]?.kit[key]],m=c&&materializeFullFork(unit);
    const rows=m?.['Skill:'+c.iname]?.t_buffs||data.records[key].raw.t_buffs;
    return {rows,owned:m?.['Buff:'+rows.at(-1)]||null,donor:healingCleanseRaw(donor)};
  },{heal,donor});
  const before=await state(),id=before.owned.iname;
  await (await open()).selectOption('BUFF_LB_LW_RSNC_3');
  await click(d,'Cancel');assert.deepEqual(await state(),before);
  await (await open()).selectOption('BUFF_LB_LW_RSNC_3');await save();
  const after=await state();assert.equal(after.owned.iname,id);
  assert.equal(after.owned.timing,2);assert.deepEqual(after.donor,before.donor);
  await (await open()).selectOption('');await save();
  const removed=await state();assert.deepEqual(removed.rows,result.original);assert.equal(removed.owned,null);
  assert.deepEqual(removed.donor,before.donor);assert.deepEqual(errors,[]);assert.deepEqual(downloads,[]);
  console.log('PASS: independent owned effect after reload; inverse donor control; stable ID, timing edit, Cancel, removal and unchanged donor');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

