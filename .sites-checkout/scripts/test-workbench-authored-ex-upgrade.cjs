const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(8500);await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const uid='UN_FF7_P_AERT',id='SK_FF7_AERT_S_3',carrier='SK_FF7_EC_AERT_C_01';
 const res=await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable EX graph QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),region=d.getByRole('region',{name:'Authored EX upgrade'});
 const open=async()=>{
   await p.locator('#kitTab').click();
   await click(p.locator('#kit'),'Unit');
   const nav=p.getByRole('group',{name:'Unit dossier categories'});
   await nav.getByRole('button',{name:/^Active Abilities/}).click();
   const card=p.locator('[data-dossier-skill="'+id+'"]').first();
   await card.waitFor({state:'attached'});
   for(const ancestor of await card.locator('xpath=ancestor-or-self::details').all()){
     if(await ancestor.getAttribute('open')===null)await ancestor.locator(':scope > summary').click();
   }
   await card.getByRole('button',{name:'Edit ability',exact:true}).first().click();
   await d.waitFor();await click(d,'Effects');await region.waitFor();
 };
 const snapshot=()=>p.evaluate(({id,carrier})=>{
   const u=unit,b='UnitAbilityBoard:'+u.id,orig=data.records['Skill:'+carrier].raw,rawBoard=data.records[b].raw,v=variants[u.id];
   const material=v?materializeFullFork(u):null,link=authoredEXLinks(u,'Skill:'+id)[0];
   const slot=rawBoard.panels.findIndex(x=>x.value===carrier);
   const board=v&&material?.['UnitAbilityBoard:'+copies[v.key].iname],picked=board?.panels[slot],actual=picked&&material?.['Skill:'+picked.value];
   const result=link&&material?.['Skill:'+copies[link.link.to].iname];
   return {source:orig,board:rawBoard.panels[slot],picked,actual,result,link};
 },{id,carrier});
 await open();
 const select=region.getByRole('combobox',{name:'EX upgrade carrier'});
 await select.selectOption('Skill:'+carrier);await click(region,'Create linked TEST upgrade');
 await d.getByRole('button',{name:'Settings',exact:true}).waitFor();
 await click(d,'Settings');
 const uses=d.locator('input[data-path=\'["count"]\']');
 a.equal(await uses.count(),1);await uses.fill('1');await click(d,'Save to TEST');
 if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
 await p.reload();await ready();
 const x=await snapshot();a.ok(x.actual&&x.result,JSON.stringify(x));
 a.equal(x.result.count,1);a.equal(x.picked.panel_id,91);a.equal(x.picked.need_level,19);
 a.equal(x.picked.open_item_id,x.board.open_item_id);
 a.deepEqual(x.actual.replace.slice(0,x.source.replace.length),x.source.replace);
 a.deepEqual(x.actual.replace.at(-1),{skill_base:id,skill_after:x.result.iname});
 a.notEqual(x.picked.value,carrier);a.notEqual(x.result.iname,id);
 const reach=await p.evaluate(id=>{
   const mat=materializeFullFork(unit),by=new Map(Object.entries(copies).map(([k,c])=>[sourceFor(k).table+':'+c.iname,k]));
   const onlyCarrier=resolvedAuthoredEX(unit,'Skill:'+id,mat,new Set([91]));
   const foreign=exGrantedRecord(unit,'Skill:SK_LW_TIM_M_3');
   const wrong=structuredClone(mat),board=wrong['UnitAbilityBoard:'+copies[variants[unit.id].key].iname];
   board.panels.find(x=>x.panel_id===17).get_job=2;
   const wrongJob=resolvedAuthoredEX(unit,'Skill:'+id,wrong,new Set([17,91]));
   const before=resolvedAuthoredEX(unit,'Skill:'+id,mat,new Set([17]));
   const after=resolvedAuthoredEX(unit,'Skill:'+id,mat,new Set([17,91]));
   const original=unitDossierSourceRows(unit,null,null,false).filter(x=>x.id===id);
   const drafted=unitDossierSourceRows(unit,mat,by,true).filter(x=>x.id===id);
   return {onlyCarrier,wrongJob,foreign,groups:drafted.map(x=>x.group),before,after,original:original.map(x=>x.assignedCopy),drafted:drafted.map(x=>x.assignedCopy)};
 },id);
 a.equal(reach.onlyCarrier,'');a.equal(reach.wrongJob,'');a.equal(reach.foreign,null);a.deepEqual(reach.groups,[2]);
 a.equal(reach.before,'');a.equal(reach.after,x.link.link.to);
 a.deepEqual(reach.original,['']);a.deepEqual(reach.drafted,[x.link.link.to]);
 if(!process.argv[2]){
   const projected=await p.evaluate(async({id,route})=>{
     const snap=await buildPrivateFormationSnapshot(unit),row=snap.actions.find(a=>a.key==='Skill:'+id);
     if(!row||row.authoredUpgrade?.route!==route)return [0,'No structurally authored branch in TEST snapshot'];
     const run=async body=>{
       const response=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({privateFormation:{...body,search:'?unit='+unit.id,surface:'workbench-component'}})});
       const text=await response.text();
       return [response.status,response.ok?text.includes(row.next.iname):text.slice(0,380)];
     };
     const accepted=await run(snap);
     const wrong=structuredClone(snap);wrong.actions.find(a=>a.key==='Skill:'+id).authoredUpgrade.carrier='Skill:SK_FF7_AERT_S_2';
     return [accepted,await run(wrong)];
   },{id,route:'EX'});
   a.equal(projected[0][0],200,JSON.stringify(projected));
   a.equal(projected[0][1],true,'Formation returned no authored result ID');
   a.equal(projected[1][0],400,JSON.stringify(projected));
   a.match(projected[1][1],/Unverified authored upgrade carrier or result/);
 }

 await open();a.equal(await region.getByRole('button',{name:'Create linked TEST upgrade'}).count(),0);
 await click(region,'Remove authored EX upgrade');await p.reload();await ready();
 const y=await snapshot();a.ok(!y.link);a.ok(!y.result);a.deepEqual(y.source,x.source);a.deepEqual(y.board,x.board);
 a.deepEqual(errors,[]);
 console.log('PASS Build',res.headers()['x-workshop-local-revision'],'new independent Sorcerous Storm EX result, native carrier unlock, old edge retained, edit/reload/remove/reload');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
