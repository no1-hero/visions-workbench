const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const owner='SK_FF7_AERT_M_3',effects=['BUFF_FF7_AERT_M_1','BUFF_FF7_EC_AERT_C_02B'];
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [390,1440]){
   const p=await b.newPage({viewport:{width,height:950}});p.setDefaultTimeout(12000);
   const dialogs=[];p.on('dialog',d=>{dialogs.push(d.message());return d.dismiss()});
   const served=await p.goto(root+'?unit=UN_FF7_P_AERT');
   const cats=p.getByRole('group',{name:'Unit dossier categories'});
   const dialog=p.getByRole('dialog');
   const card=p.locator('[data-dossier-skill="'+owner+'"]').first();
   await p.getByRole('button',{name:'Edit TEST stats',exact:true}).click();
   await dialog.getByRole('button',{name:'Highest tier',exact:true}).click();
   for(const [key,value] of [['mnd',5],['ama',20],['asl',0]])
     await dialog.locator('input[data-path=\''+JSON.stringify(['status',2,key])+'\']').fill(String(value));
   await dialog.getByRole('button',{name:'Save to TEST',exact:true}).click();
   for(const donor of effects){
     await cats.getByRole('button',{name:/^Buffs/}).click();
     if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
     await card.getByRole('button',{name:'Edit ability',exact:true}).click();
     const effectsTab=dialog.getByRole('group',{name:'Ability editor sections'}).getByRole('button',{name:'Effects',exact:true});
     if(donor===effects[0]){
       const settings=dialog.getByRole('group',{name:'Ability editor sections'}).getByRole('button',{name:'Settings',exact:true});
       if(await settings.isVisible())await settings.click();
       await dialog.locator('input[data-path=\'["eff_l"]\']:visible').fill('2');
       if(process.env.WB_COMBINED_BARRIER){
         await dialog.locator('input[data-path=\'["barrier","ecut"]\']:visible').fill('50');
         await dialog.locator('input[data-path=\'["barrier","val"]\']:visible').fill('4');
       }
     }
     if(await effectsTab.isVisible())await effectsTab.click();
     await dialog.getByRole('button',{name:'Add target effect'}).click();
     await dialog.getByRole('searchbox',{name:'Search templates'}).fill(donor);
     await dialog.locator('[data-queue-catalog-effect="'+donor+'"],[data-copy-catalog-effect="'+donor+'"]').first().click();
     await dialog.getByRole('button',{name:'Save to TEST',exact:true}).click();
     if(await dialog.isVisible())throw Error(await dialog.locator('.test-edit-feedback').innerText());
   }
   const draft=()=>p.evaluate(()=>({json:localStorage.getItem(storeKey),links:scanAttachments(unit,formRecord('Skill:SK_FF7_AERT_M_3')).good.length}));
   const saved=await draft();a.equal(saved.links,2);
   await p.reload();await p.locator('.unit-dossier-editor').waitFor();a.deepEqual(await draft(),saved);
   const bootRequest=process.env.WB_FORMATION_COMPONENT==='1'?p.context().waitForEvent('request',{predicate:r=>r.url().endsWith('/unit-builder/import')&&r.method()==='POST'}):null;
   const [viewer]=await Promise.all([p.waitForEvent('popup'),p.evaluate(()=>openPrivateFormation(unit)) /* separate preview compatibility; sidebar covered by native suite */]);
   const bootstrap=await bootRequest;
   try{await viewer.getByRole('heading',{name:/Unit 1.*Aerith \(TEST\)/}).waitFor({timeout:12000});}
   catch(e){throw Error(await viewer.locator('body').innerText());}
   if(process.env.WB_FORMATION_COMPONENT==='1'){
     const checked=await viewer.evaluate(async wire=>{
       const origin=location.origin;
       const w=JSON.parse(wire).privateFormation;
       const read=async (surface,fields={})=>{
         const r=await window.fetch(origin+'/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},
           body:JSON.stringify({privateFormation:{...w,...fields,...(surface===null?{}:{surface})}})});
         return {status:r.status,body:await r.json()};
       };
       const main=await read('workbench-component');
       const shell=await read(null);
       const original=await read('workbench-component',{original:true});
       const blocked=await read('workbench-component',{search:'?unit='+w.unitId+'&view=party-export'});
       const stale=await read('workbench-component',{revision:'invalid'});
       // The current private transport intercepts Formation GETs, so compare the
       // normal public shell outside this tab in the browser test below.
       const fragment=main.body.html||'';
       const parsed=new DOMParser().parseFromString(fragment,'text/html');
       return {main:main.status,kind:main.body.kind,exact:shell.body.body?.includes(fragment),
         shellLess:!/<(?:html|body|head)[\s>]|data-workshop-sidebar|<iframe/i.test(fragment),
         scripts:[...parsed.scripts].map(x=>[x.type,x.src]),
         form:parsed.querySelector('[data-party-form]')?.dataset.partyShareable,
         name:parsed.querySelector('[data-party-formation-card="1"]')?.textContent,
         original:original.body.html?.includes('Aerith (TEST)'),blocked:blocked.status,stale:stale.status};
     },bootstrap.postData());
     a.equal(checked.main,200);a.equal(checked.kind,'workbench-formation');
     a.equal(checked.exact,true);a.equal(checked.shellLess,true);
     a.deepEqual(checked.scripts,[['application/json','']]);
     a.equal(checked.form,'false');a.match(checked.name,/Aerith \(TEST\)/);
     a.equal(checked.original,false);a.equal(checked.blocked,404);a.equal(checked.stale,400);
     const vanilla=await p.request.get('http://127.0.0.1:4200/party-formation?surface=workbench-component');
     a.match(await vanilla.text(),/<!doctype html>/i);
     const ids=await viewer.evaluate(()=>{
       const form=document.querySelector('[data-party-form]');
       const source=JSON.parse(form.querySelector('[data-party-choice-data]').textContent);
       const original=Object.fromEntries(['gear1','gear2','gear3','esper','card1','card2'].map(k=>[k,form.elements.namedItem(k).value]));
       const wanted={gear1:source.equipment.find(x=>x[0]==='AF_LW_ROD_007_6'),gear2:source.equipment.find(x=>x[0]==='AF_LW_ROD_007_5'),
         gear3:source.tmr[0],esper:source.espers[0],card1:source.cards[0],card2:source.cards[1]};
       const choices=source.equipment.filter(row=>/ \(Option [12]\)$/.test(row[1]));
       const first=choices.find(row=>row[1].endsWith(' (Option 1)')&&choices.some(x=>x[1]===row[1].replace('1)','2)')));
       const second=first&&choices.find(x=>x[1]===first[1].replace('1)','2)'));
       if(first&&second){wanted.gear1=first;wanted.gear2=second;}
       try{
         for(const [field,row] of Object.entries(wanted))form.elements.namedItem(field).value=row[1];
         const url=form.workshopBuildUrl();
         return {actual:Object.fromEntries(Object.keys(wanted).map(k=>[k,url.searchParams.get(k)])),
           expected:Object.fromEntries(Object.entries(wanted).map(([k,row])=>[k,row[0]])),
           collision:!!first&&first[0]!==second[0]};
       }finally{for(const [field,value] of Object.entries(original))form.elements.namedItem(field).value=value;}
     });
     a.deepEqual(ids.actual,ids.expected);
     a.equal(ids.collision,true,'Test must include a real duplicate English name');

     console.log(width+'px PASS exact shared component, no shell/scripts, Original toggle, stale and share rejection.');
   }
   await viewer.getByText('Ability report',{exact:true}).press('Enter');
   await viewer.getByRole('button',{name:'Protective Familiar',exact:true}).click();
   const report=await viewer.locator('dialog[open]').first().innerText();
   a.match(report,/SPR/i);a.match(report,/HP|Recovery/i);a.match(report,/2 tiles/i);
   if(process.env.WB_COMBINED_BARRIER)a.match(report,/Magic barrier\s+50% reduction\s*·\s*4 hits/);
   const moves=await viewer.evaluate(async()=>{
     const url=document.querySelector('[data-party-form]').workshopBuildUrl();
     url.searchParams.set('view','damage-inputs');
     return (await fetch(url)).json();
   });
   a.match(JSON.stringify(moves),/This barrier action has a linked heal. The Calculator does not forecast that combination yet/);
   await viewer.keyboard.press('Escape');
   const openBuffs=()=>viewer.getByRole('button',{name:'Party Buffs',exact:true}).click();
   await openBuffs();
   let buffDialog=viewer.getByRole('dialog',{name:'Party Buffs'});
   const buff=buffDialog.getByRole('button',{name:/Protective Familiar.*Affected allies/});
   await buff.waitFor();const row=buff.locator('xpath=ancestor::li[1]');
   const details=await row.innerText();a.match(details,/SPR\s*\+15/);a.match(details,/3 turns/);
   a.doesNotMatch(await row.innerText(),/recovery|restore.*hp/i);
   await buff.click();await buffDialog.locator('[data-party-buff-status]').filter({hasText:/^1 active/}).waitFor();
   await viewer.keyboard.press('Escape');
   await viewer.getByRole('button',{name:'Show Original',exact:true}).click();
   await viewer.getByRole('button',{name:'Show TEST',exact:true}).waitFor();
   await openBuffs();
   await buffDialog.locator('[data-party-buff-status]').filter({hasText:/0 active/}).waitFor();
   a.equal(await buff.count(),0);
   await viewer.keyboard.press('Escape');
   a.deepEqual(dialogs,[]);
   await p.locator('#reviewTab').press('Enter');
   a.match(await p.getByRole('region',{name:'Review drafts'}).innerText(),/Protective Familiar/);
   a.deepEqual(await draft(),saved);
   const zipProbe=await p.evaluate(()=>{
     const entries=Object.entries(draft).filter(([,d])=>d.unit===unit.id);
     const rows=Object.entries(copies).filter(([,d])=>d.unit===unit.id);
     try{return {result:compileReviewEditPack(unit,entries,rows,{title:'Disposable QA',author:'QA',notes:'No game writes'})};}
     catch(e){return {error:e.message};}
   });
   // The preview is not export approval, including when no orphan copy exists.
   if(zipProbe.error)console.log('Compound ZIP preflight:',zipProbe.error);
   console.log(served.headers()['x-workshop-local-revision']+' / '+width+'px PASS Formation opens all three stats and the two-effect, radius 2 Protective Familiar. Draft unchanged.');
   await p.context().close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});