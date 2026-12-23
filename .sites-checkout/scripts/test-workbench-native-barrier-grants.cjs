const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const fixtures=[
 ['UN_FF7_P_AERT','SK_LB_FF7_AERT','SK_LW_RSNC_02_M_1','Active Abilities','Ability targets',3],
 ['UN_FF7_P_AERT','SK_LB_FF7_AERT','SK_LB_LW_SLVE','Active Abilities','Ability targets',1],
 ['UN_FF7_P_BART','SK_FF7_EC_BART_C_01C','SK_MCOR_M_02','Buffs','Caster',2],
 ['UN_NIER_P_N9TS','SK_NIER_EC_N9TS_C_02C','SK_LW_BSP_M_2','Buffs','Caster',3]
];
const fields=['type','slot','timing','eff_type','target','selfsel','atk_type'];
const ctx=raw=>JSON.stringify(fields.map(k=>raw[k]??null));
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{
 const native=new Map(JSON.parse(fs.readFileSync(path.join(process.env.WB_LAUNCHER,'offline/extracted/masterparam/Skill.json'),'utf8').replace(/^\uFEFF/,'')).items.map(x=>[x.iname,x]));
 const live=await(await fetch(root+'/data')).json(),staged=process.env.WB_BAR;
 const model=staged?JSON.parse(fs.readFileSync(path.join(staged,'data.json'),'utf8')):live;
 let total=0;for(const [key,choices] of Object.entries(model.nativeHitBarriers))for(const choice of choices){const donor=native.get(choice.id);a(donor);a.equal(ctx(donor),key);a.deepEqual(donor.barrier,choice.value);a([1,2,3].includes(choice.value.tar));a.equal(choice.value.type,3);total++;}
 a.equal(total,67);a.equal(Object.keys(model.nativeHitBarriers).length,17);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const [uid,id,donor,section,recipient,tar] of fixtures){
  const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(10000);const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
  if(staged){await p.route(root+'/app.js',r=>r.fulfill({path:path.join(staged,'app.js'),contentType:'application/javascript'}));await p.route(root+'/data',r=>r.fulfill({json:{...live,nativeHitBarriers:model.nativeHitBarriers}}));}
  await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data?.records&&unit?.id===id,uid);await ready();
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable native barrier grant QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
  const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'}),key='Skill:'+id;
  const open=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await nav.getByRole('button',{name:new RegExp('^'+section)}).click();const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();await click(c,'Edit ability');await click(d,'Effects');return c;};
  const state=()=>p.evaluate(id=>{const key='Skill:'+id,base=data.records[key].raw,c=copies[variants[unit.id]?.kit[key]],m=materializeFullFork(unit);return {base,raw:c?m['Skill:'+c.iname]:base,available:nativeHitBarrierOptions(base),holds:inspectLocalPackReadiness(unit,Object.entries(draft),Object.entries(copies))};},id);
  const before=await state(),choice=before.available.find(x=>x.id===donor)||before.available.find(x=>require('node:util').isDeepStrictEqual(x.value,native.get(donor).barrier));a(choice,JSON.stringify(before.available));a.deepEqual(choice.value,native.get(choice.id).barrier);a.equal(choice.recipient,recipient);a.equal(choice.value.tar,tar);a.deepEqual(choice.value,native.get(donor).barrier);a.equal(before.base.barrier,undefined);
  const pick=d.locator('select[data-path=\'["$nativeAbility:barrier"]\']');
  const value=JSON.stringify({barrier:choice.value});
  await open();a.equal(await pick.inputValue(),'{}');a.ok((await pick.locator('option').allTextContents()).some(x=>x.includes(choice.name)));await pick.selectOption(value);
  const prose=d.locator('[data-automatic-ability-description]');a.match(await prose.innerText(),recipient==='Caster'?/barrier on self/i:/barrier on allies/i);
  // Cancel must not create a record or proposal.
  await click(d,'Cancel');a.deepEqual(await state(),before);await open();await pick.selectOption(value);
  await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();
  const after=await state();a.deepEqual(after.base,before.base);a.deepEqual({...after.raw,iname:before.base.iname,barrier:undefined},{...before.base,barrier:undefined});a.deepEqual(after.raw.barrier,choice.value);a.match(after.holds.join(' '),/Added Skill barrier is local TEST only/);
  const card=await open();a.equal(await pick.inputValue(),value);a.match(await prose.innerText(),recipient==='Caster'?/barrier on self/i:/barrier on allies/i);
  if(id==='SK_LB_FF7_AERT'&&tar===1){
    await click(d,'Targeting');const target=d.locator('select[data-path*=target]:visible').first();await target.selectOption('2');await click(d,'Save to TEST');a.equal(await d.isVisible(),true,'unproved recipient change must not silently save');a.deepEqual(await state(),after);
  }
  await click(d,'Cancel');
  a.match(await card.innerText(),recipient==='Caster'?/On resolve.*caster/is:/On resolve.*affected allies/is);
  const request=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().method()==='POST');await click(p,'Formation View');const response=await request;a.equal(response.status(),200,await response.text());const graph=response.request().postDataJSON().privateFormation.kitEditorGraph;
  const entry=graph.active.find(x=>x.original===id);a(entry);a.deepEqual(entry.raw.barrier,choice.value);
  await open();await pick.selectOption('{}');await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();
  const restored=await state();a.equal(restored.raw.barrier,undefined);a.deepEqual({...restored.raw,iname:before.base.iname},before.base);a.deepEqual(errors,[]);a.deepEqual(exports,[]);console.log('PASS',id,donor,recipient,tar,'exact native grant, correct English, Cancel/save/reload, Formation graph and removal.');
  await p.close();
 }
 // Wrong-recipient/mode negative is an exact native source-context check in the actual editing model.
 const p=await b.newPage({acceptDownloads:false,viewport:{width:1440,height:900}});if(staged){await p.route(root+'/app.js',r=>r.fulfill({path:path.join(staged,'app.js'),contentType:'application/javascript'}));await p.route(root+'/data',r=>r.fulfill({json:{...live,nativeHitBarriers:model.nativeHitBarriers}}));}
 await p.goto(root+'?unit=UN_FF7_P_AERT');await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records);
 const negatives=await p.evaluate(()=>{const raw=data.records['Skill:SK_LB_FF7_AERT'].raw,source=nativeHitBarrierOptions(raw);return [source.some(x=>x.value.tar===1),source.some(x=>x.recipient==='Caster'),nativeHitBarrierOptions({...raw,target:12}).length,nativeHitBarrierOptions(data.records['Skill:SK_FF7_AERT_P_1'].raw).length]});
 a.deepEqual(negatives,[true,false,0,0]);await p.close();console.log('PASS 67 exact native grant template values/17 contexts and wrong-recipient/passive-mode negatives.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
