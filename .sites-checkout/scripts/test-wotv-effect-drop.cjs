const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const url='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const [uid,skill,twin,buff,label]=process.env.WB_DROP_CASE==='barret'?
  ['UN_FF7_P_BART','SK_FF7_BART_M_1','SK_FF7_EC_BART_C_02B','BUFF_FF7_EC_BART_C_02B','Slow']:
  ['UN_FF7_P_AERT','SK_FF7_AERT_M_2','SK_FF7_EC_AERT_C_01B','BUFF_FF7_EC_AERT_C_01B','Immobilize'];
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:true});p.setDefaultTimeout(7000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 if(process.env.WB_GENERIC_APP)await p.route(url+'/app.js',r=>r.fulfill({path:process.env.WB_GENERIC_APP,contentType:'application/javascript'}));
 await p.goto(url+'?unit='+uid);await p.locator('.unit-dossier-editor').waitFor();
 const snapshot=()=>p.evaluate(()=>testTargetState()),before=await snapshot();
 const card=p.locator('[data-dossier-skill="'+skill+'"]');
 let scope=p.getByRole('dialog');
 if(process.env.WB_DROP_ENTRY==='effects'){
   await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
   await p.getByRole('button',{name:'Full Launcher',exact:true}).click();
   await p.getByRole('searchbox',{name:'Filter Effects records'}).fill(buff);
   await p.locator('[data-full-effect="'+buff+'"][data-catalog-kind="Effect"]').click();
   await p.getByRole('button',{name:'Add separate effect to TEST ability',exact:true}).click();
   const select=scope.getByLabel('Receiving TEST ability');
   await select.selectOption(await select.locator('option[data-receiving-skill="Skill:'+skill+'"][data-receiving-lane="t_buffs"]').getAttribute('value'));
   await scope.getByRole('button',{name:'Open attachment controls',exact:true}).click();
   const find=scope.getByRole('searchbox',{name:'Search templates'});
   const mismatches=await p.evaluate(async ({skill,buff})=>{
     const receiver=data.records['Skill:'+skill],rows=Object.values(data.records).filter(r=>r.table==='Skill');
     const query=async id=>(await fetch(root+'/template-search?'+new URLSearchParams({q:id,lane:'t_buffs',receiver:skill,revision:data.revision}))).json();
     const confirms=await query(buff);
     if(!confirms.rows.some(r=>r.id===buff))throw Error('Matching native Target effect was excluded');
     const wrong=[...new Set(rows.filter(r=>r.raw.slot!==receiver.raw.slot||r.raw.type!==receiver.raw.type)
       .flatMap(r=>r.raw.t_buffs||[]))].find(id=>!matchingAbilityBuff('Skill:'+skill,'t_buffs','Buff:'+id));
     const nonAbility='BUFF_FRIENDMATCH_001'; // MatchMapBuffGroup, not a direct Skill buff
     const options=newAttachmentOptions(unit,'Skill:'+skill,'t_buffs');
     const referenceOnly=(await (await fetch(root+'/template-search?'+new URLSearchParams({lane:'t_buffs',receiver:skill,revision:data.revision,browse:'1'}))).json()).rows
       .find(r=>!options.has('Buff:'+r.id)&&!crossKitAnchor(unit,'Skill:'+skill,'t_buffs','Buff:'+r.id))?.id;
     if(!referenceOnly)throw Error('Missing same-type reference-only control');
     if(!(await query(referenceOnly)).total)throw Error('Reference-only record did not match the native type');
     if(!wrong||!nonAbility)throw Error('Missing a negative control for the source restriction');
     for(const id of [wrong,nonAbility]){
       const rawSearch=await (await fetch(root+'/template-search?'+new URLSearchParams({q:id,lane:'t_buffs',revision:data.revision}))).json();
       if(!rawSearch.rows.some(r=>r.id===id)||(await query(id)).total!==0)throw Error('Source filter failed on '+id);
     }
     return [wrong,nonAbility,referenceOnly];
   },{skill,buff});
   for(const id of mismatches){
     await find.fill(id);
     await scope.getByText('No assignable effects match this search.',{exact:true}).waitFor();
     a.equal(await scope.locator('[data-catalog-record="'+id+'"],[data-template-choice="Buff:'+id+'"]').count(),0);
   }
   await find.fill(buff);
   await scope.locator('[data-queue-catalog-effect="'+buff+'"]').press('Enter');
   a.match(await scope.locator('[data-pending-test-lane="t_buffs"]').innerText(),new RegExp('Target effect: '+label+' 25%'));
 }else{
 const upgradedCard=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+twin+'"]');
 if(await upgradedCard.getAttribute('open')===null)await upgradedCard.locator(':scope > summary').click();
 await upgradedCard.getByText(/Show ability versions/).click();
 await upgradedCard.locator('[data-dossier-skill="'+skill+'"]').getByRole('button',{name:'Edit ability',exact:true}).click();
 const tabs=scope.getByRole('group',{name:'Ability editor sections'});
 await tabs.getByRole('button',{name:'Effects',exact:true}).click();
 const target=scope.locator('[data-effect-drop-lane="t_buffs"]'),self=scope.locator('[data-effect-drop-lane="s_buffs"]');
 await target.click();
 const existing=scope.getByRole('button',{name:'Existing effects',exact:true});
 if(await existing.getAttribute('aria-pressed')!=='true')await existing.click();
 await scope.getByRole('searchbox',{name:'Search templates'}).fill(label);
 const donor=scope.locator('[data-template-choice="Buff:'+buff+'"]');
 const dataTransfer=await p.evaluateHandle(()=>new DataTransfer());
 await donor.dispatchEvent('dragstart',{dataTransfer});
 a.equal(await target.getAttribute('data-effect-drop-ready'),'true');
 a.equal(await self.getAttribute('data-effect-drop-ready'),null);
 await self.dispatchEvent('drop',{dataTransfer});
 a.equal(await scope.getByRole('button',{name:'Cancel addition'}).count(),0);
 await donor.dispatchEvent('dragend',{dataTransfer});
 await donor.dragTo(target);
 a.equal(await scope.getByRole('button',{name:'Cancel addition'}).count(),1);
 a.match(await scope.locator('[data-pending-test-lane="t_buffs"]').innerText(),new RegExp('Target effect: '+label+' 25%'));
 await scope.getByRole('button',{name:'Cancel addition'}).press('Enter');
 await scope.getByRole('searchbox',{name:'Search templates'}).fill(buff);
 const catalog=scope.locator('[data-queue-catalog-effect="'+buff+'"]');
 await catalog.press('Enter');
 a.equal(await scope.getByRole('button',{name:'Cancel addition'}).count(),1);

 }
 a.equal(await snapshot(),before);
 await scope.getByRole('button',{name:'Save to TEST',exact:true}).click();
 const read=()=>p.evaluate(({uid,skill,buff})=>{
   const holder=formRecord('Skill:'+skill),c=copies[holder],again=materializeFullFork(unit);
   const after=c&&again?.['Skill:'+c.iname]?.t_buffs,id=after?.at(-1);
   return {base:data.records['Skill:'+skill].raw.t_buffs,after,id,rate:again?.['Buff:'+id]?.rate,original:data.records['Buff:'+buff].raw.rate};
 },{uid,skill,buff});
 if(process.env.WB_DROP_ENTRY==='effects'){
   const visible=p.locator('details.unit-dossier-ability[data-dossier-skill="'+twin+'"]').locator('[data-dossier-skill="'+skill+'"]').getByRole('region',{name:'Active TEST changes'});
   a.ok(await visible.isVisible());a.match(await visible.innerText(),new RegExp(label+'.*25%'));
 }
 const got=await read();a.deepEqual(got.after,[...got.base,got.id]);a.equal(got.rate,25);a.equal(got.original,25);a.notEqual(got.id,buff);
 await p.reload();await p.locator('.unit-dossier-editor').waitFor();a.deepEqual(await read(),got);
 const upgraded=p.locator('[data-dossier-skill="'+twin+'"]');
 if(await upgraded.getAttribute('open')===null)await upgraded.locator(':scope > summary').click();
 const reveal=upgraded.getByText(/Show ability versions/);
 a.equal(await p.locator('.unit-dossier-job-group > [data-dossier-skill="'+skill+'"]').count(),0,'base is not a separate top-level card');
 a.match(await upgraded.locator(':scope > summary').innerText(),/EX upgrade/);
 await reveal.click();
 const active=upgraded.locator('[data-dossier-skill="'+skill+'"]');
 const testLine=active.getByRole('region',{name:'Active TEST changes'});
 a.match(await testLine.innerText(),new RegExp(label+'.*25%'),'saved native effect is visible on the unit card');
 const combined=process.env.WB_DROP_SELF==='1';
 let selfGot;
 const selfBuff='BUFF_FF7_AERT_P_1',selfAbility='SK_FF7_AERT_P_1';
 if(combined){
   a.equal(uid,'UN_FF7_P_AERT','Self plus Target fixture is Aerith');
   const effects=()=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
   const selectSelf=async id=>{
     const local=p.getByRole('button',{name:'This unit',exact:true});if(await local.isVisible())await local.click();
     await p.getByRole('searchbox',{name:'Filter Effects records'}).fill(id);
     const row=p.locator('[data-kit-record="Buff:'+id+'"]');
     const copy=p.locator('[data-kit-record^="copy:"]').filter({hasText:id});
     if(await row.count())await row.first().click();
     else if(await copy.count())await copy.first().click();
     else await p.locator('[data-kit-record="Buff:'+selfBuff+'"]').first().click();
   };
   const val=p.locator('#kitDetail [data-effect-lane="1"] input[type=number]').first();
   await effects();await selectSelf(selfBuff);
   a.equal(await val.inputValue(),'10');await val.fill('11');await val.press('Tab');
   const selfCheck=()=>p.evaluate(({selfBuff,selfAbility})=>{
     const rows=materializeFullFork(unit),holder=copies[formRecord('Skill:'+selfAbility)];
     const test=rows['Skill:'+holder?.iname],id=test?.s_buffs[0];
     return {id,skill:test?.iname,value:rows['Buff:'+id]?.val1,
       originalValue:data.records['Buff:'+selfBuff].raw.val1,originalSelf:data.records['Skill:'+selfAbility].raw.s_buffs};
   },{selfBuff,selfAbility});
   selfGot=await selfCheck();a.equal(selfGot.value,11);a.equal(selfGot.originalValue,10);
   a.deepEqual(selfGot.originalSelf,[selfBuff]);a.notEqual(selfGot.id,selfBuff);
   await p.reload();await p.locator('.unit-dossier-editor').waitFor();
   a.deepEqual(await selfCheck(),selfGot);a.deepEqual(await read(),got);
 }
 await p.locator('#reviewTab').click();const box=p.locator('.review-zip');await box.locator('summary').click();await box.getByLabel('Author',{exact:true}).fill('Disposable QA');
 await box.getByRole('button',{name:'Validate',exact:true}).click();const download=box.getByRole('button',{name:'Download ZIP locally'});
 try{await p.waitForFunction(()=>Array.from(document.querySelectorAll('.review-zip button')).some(x=>x.textContent==='Download ZIP locally'&&!x.disabled),{},{timeout:40000});}
 catch{throw Error(await box.getByRole('status').innerText());}
 const [file]=await Promise.all([p.waitForEvent('download'),download.click()]);
 const proc=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await file.path()],{encoding:'utf8',windowsHide:true});
 a.equal(proc.status,0,proc.stderr);const pack=JSON.parse(proc.stdout);
 a.deepEqual(pack.changes,[]);a.deepEqual(pack.new_rows.find(x=>x.table==='Skill'&&x.copy_of===twin).t_buffs,got.after);
 a.deepEqual(pack.new_rows.find(x=>x.table==='Buff'&&x.iname===got.id),{table:'Buff',copy_of:buff,iname:got.id});
 if(combined){
   const row=pack.new_rows.find(x=>x.table==='Skill'&&x.iname===selfGot.skill);
   a.equal(row.copy_of,selfAbility);a.deepEqual(row.s_buffs,[selfGot.id]);
   a.deepEqual(pack.new_rows.find(x=>x.table==='Buff'&&x.iname===selfGot.id),
     {table:'Buff',copy_of:selfBuff,iname:selfGot.id,val1:11});
   console.log('PASS combined ZIP: Leaf House Favorite Self initial value 10 -> 11; Ray Target Immobilize 25%; exact original and TEST rows.');
 }
 a.deepEqual(errors,[]);
 console.log('PASS '+(process.env.WB_DROP_ENTRY==='effects'?'Effects to separate Target record, existing link retained':'drag-to-Target from real ability card, Self rejected')+', preserved 25% source, reload and validated ZIP');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
