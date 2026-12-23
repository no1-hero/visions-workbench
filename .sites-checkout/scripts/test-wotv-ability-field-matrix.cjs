const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const ray='SK_FF7_EC_AERT_C_01B',protect='SK_FF7_AERT_M_3',lb='SK_LB_FF7_AERT',react='SK_FF7_BART_R_1',gear='SK_CLT_FF7_AERT_1';
const fury='SK_FF7_BART_M_2',point='SK_FF7_EC_BART_A_01',triple='SK_FF7_EC_CLUD_C_01B',berserk='SK_NIER_N2TA_S_3',spear='SK_NIER_EC_N9TS_A_01';
const extended=[
 {unit:'UN_FF7_P_AERT',width:390,cases:[[ray,{ct_spd1:300}],[protect,{eff_l:2}]]},
 {unit:'UN_FF7_P_BART',width:1440,cases:[[react,{eff_rate1:25,range_m:2}],[fury,{combo_num:4,combo_rate:80}],[point,{range_w:3}]]},
 {unit:'UN_FF7_P_CLUD',width:390,cases:[[triple,{hit:95}]]},
 {unit:'UN_NIER_P_N2TA',width:1440,cases:[[berserk,{hp_cost:15}]]},
 {unit:'UN_NIER_P_N9TS',width:390,cases:[[spear,{range_mh:6}]]}
];
const expectedText={
 ct_spd1:/Cast speed \(max rank\)\s+300 \(raw\)/i,
 eff_l:/Area radius\s+2 tiles/i,
 eff_rate1:/Max-level effect rate\s+25 \(raw\)/i,
 range_m:/Minimum cast range\s+2 tiles/i,
 combo_num:/Hit count\s+4 hits/i,
 combo_rate:/Combo rate\s+80 \(raw\)/i,
 range_w:/Cast width\s+3 \(raw\)/i,
 hit:/Hit adjustment \(recorded\)\s+95 \(raw\)/i,
 hp_cost:/HP cost\s+15% of own max HP/i,
 range_mh:/Recorded range-height parameter\s+Recorded code 6 \(meaning unverified\)/i
};
(async()=>{
 const serve=await fetch(root+'/app.js');const revision=serve.headers.get('x-workshop-local-revision');a.match(revision||'',/^\d+$/); if(process.env.WB_MATRIX_REVISION)a.equal(revision,process.env.WB_MATRIX_REVISION);
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 for(const fixture of (process.env.WB_MATRIX_EXTENDED?extended:[
   {unit:'UN_FF7_P_AERT',width:1440,cases:[[ray,{target:11,range_l:5,range_h:3,cost_ap:21,count:4,eff_val1:90}],[protect,{cost_mp:45,eff_h:2}],[lb,{cost_ap:57,count:2}]]},
   {unit:'UN_FF7_P_BART',width:390,cases:[[react,{range_h:2}]]},
   ...[390,1440].map(width=>({unit:'UN_FF7_P_AERT',width,cases:[[gear,{cost_mp:25,eff_h:2}]],hold:true}))
 ])){ if(process.env.WB_MATRIX_ONLY_GEAR&&!fixture.hold||process.env.WB_MATRIX_SKIP_DESKTOP&&fixture.width===1440)continue;
   const p=await browser.newPage({viewport:{width:fixture.width,height:950},acceptDownloads:true});
   p.setDefaultTimeout(9000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(root+'?unit='+fixture.unit);await p.locator('.unit-dossier-editor').waitFor();
   const modal=p.getByRole('dialog');
   const open=async id=>{
     const categories=p.getByRole('group',{name:'Unit dossier categories'});
     if(fixture.hold)await categories.getByRole('button',{name:'Equipment',exact:true}).click();
     else if(id===protect||id===berserk)await categories.getByRole('button',{name:/^Buffs/}).click();
     else if(id===react)await categories.getByRole('button',{name:/^Reactions/}).click();
     else if(!await p.locator('[data-dossier-skill="'+id+'"]').count())await categories.getByRole('button',{name:/^Active Abilities/}).click();
     const card=fixture.hold?p.locator('[data-gear-ability="'+id+'"]'):p.locator('[data-dossier-skill="'+id+'"]').first();
     if(!fixture.hold&&await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
     await card.getByRole('button',{name:'Edit ability',exact:true}).click();
     const settings=modal.getByRole('group',{name:'Ability editor sections'}).getByRole('button',{name:'Settings',exact:true});
     if(await settings.isVisible())await settings.click();
     return card;
   };
   const before={};
   const inspect=(id,fields)=>p.evaluate(({id,fields})=>{
     const k='Skill:'+id,original=data.records[k].raw,copy=copies[formRecord(k)]?.iname;
     const r=copy&&materializeFullFork(unit)?.['Skill:'+copy];
     return {copy,old:Object.fromEntries(fields.map(f=>[f,original[f]])),
       effective:r&&Object.fromEntries(fields.map(f=>[f,r[f]]))};
   },{id,fields});
   for(const [id,fields] of fixture.cases){
      const names=Object.keys(fields);before[id]=(await inspect(id,names)).old;
      const card=await open(id);
      if(id===ray&&Object.hasOwn(fields,'range_l')){
         const overflow=modal.locator('input[data-path=\'["range_l"]\']');
         await overflow.fill('0');
         await modal.getByRole('button',{name:'Save to TEST',exact:true}).click();
         a.ok(await modal.isVisible());a.equal((await inspect(id,names)).copy,undefined);
      }
      for(const [key,value] of Object.entries(fields)){
         const control=modal.locator('[data-path=\''+JSON.stringify([key])+'\']:visible').first();
         a.ok(await control.isVisible(),id+': '+key);
         if(await control.evaluate(n=>n.tagName)==='SELECT')await control.selectOption(String(value));
         else await control.fill(String(value));
      }
      await modal.getByRole('button',{name:'Save to TEST',exact:true}).click();
      if(await modal.isVisible())throw Error(id+': '+await modal.locator('.test-edit-feedback').innerText());
      if(!fixture.hold)await card.getByRole('region',{name:'Active TEST changes'}).waitFor();
      a.deepEqual((await inspect(id,names)).effective,fields);
      if(process.env.WB_MATRIX_EXTENDED){
         const info=await card.getByRole('region',{name:'Active TEST changes'}).innerText();
         for(const field of names)a.match(info,expectedText[field],info);
      }
      if(id===ray&&Object.hasOwn(fields,'eff_val1'))a.match(await card.getByRole('region',{name:'Active TEST changes'}).innerText(),/Damage modifier \(max rank\)\s+190% damage modifier/);
   }
   await p.reload();await p.locator('.unit-dossier-editor').waitFor();
   const ids={};
   for(const [id,fields] of fixture.cases){
      const current=await inspect(id,Object.keys(fields));ids[id]=current.copy;
      a.deepEqual(current.old,before[id]);a.deepEqual(current.effective,fields);
   }
   if(fixture.hold){
      await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Equipment',exact:true}).click();
      const card=p.locator('[data-gear-ability="'+gear+'"]');
      const preview=card.getByRole('region',{name:'Active TEST changes'});
      a.match(await preview.innerText(),/TP cost\s+25/i);
      const geometry=preview.locator('[data-test-targeting="'+gear+'"]');
      await geometry.getByText('TEST targeting',{exact:true}).press('Enter');
      await geometry.locator('[data-state="ready"]').waitFor();
      a.match(await geometry.innerText(),/Area Height\s+2/i);
      await p.getByRole('button',{name:'Original kit',exact:true}).click();
      a.equal(await preview.count(),0);
      const original=card.locator('details').filter({hasText:'Launcher effects and targeting'});
      await original.locator(':scope > summary').click();
      await original.locator('.dossier-archive-aim').waitFor();
      a.match(await original.locator('.dossier-archive-aim').innerText(),/Area Height\s+1/i);
      await p.getByRole('button',{name:'TEST kit',exact:true}).click();await preview.waitFor();
   }
   await p.locator('#reviewTab').click();const box=p.locator('.review-zip');await box.locator('summary').click();
   await box.getByLabel('Author',{exact:true}).fill('Disposable QA');
   await box.getByRole('button',{name:'Validate',exact:true}).click();
   const download=box.getByRole('button',{name:'Download ZIP locally'});
   if(fixture.hold){
      try{await box.getByText('Passed local validation for Offline files only.',{exact:false}).waitFor({timeout:50000});}
      catch{throw Error(await box.getByRole('status').innerText());}
      a.ok(await download.isDisabled());
      await box.getByRole('button',{name:'Download Artifact.json'}).waitFor();
   }else{
      try{await p.waitForFunction(()=>[...document.querySelectorAll('.review-zip button')].some(x=>x.textContent==='Download ZIP locally'&&!x.disabled),{},{timeout:20000});}
      catch{throw Error(await box.getByRole('status').innerText());}
      const [file]=await Promise.all([p.waitForEvent('download'),download.click()]);
      const proc=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await file.path()],{encoding:'utf8',windowsHide:true});
      a.equal(proc.status,0,proc.stderr);const pack=JSON.parse(proc.stdout);a.deepEqual(pack.changes,[]);
      for(const [id,fields] of fixture.cases){
         const row=pack.new_rows.find(x=>x.table==='Skill'&&x.iname===ids[id]);a.equal(row.copy_of,id);
         for(const [key,value] of Object.entries(fields))a.equal(row[key],value);
      }
   }
   a.deepEqual(errors,[]);console.log(JSON.stringify({unit:fixture.unit,width:fixture.width,before,after:Object.fromEntries(fixture.cases),result:fixture.hold?'preview + Offline native files; Orphen ZIP held':'one local validated ZIP'}));await p.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
