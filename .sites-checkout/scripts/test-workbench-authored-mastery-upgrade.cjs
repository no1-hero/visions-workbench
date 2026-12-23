const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(9000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const uid='UN_FF7_P_AERT',id='SK_FF7_AERT_S_3',carrier='SK_MA_FF7_AERT_2',res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable Mastery graph QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),pane=d.getByRole('region',{name:'Authored Mastery upgrade'});
 const open=async()=>{await p.evaluate(k=>popupTestEditor('Skill:'+k,document.querySelector('#kitTab'),{focusEffects:true}),id);await click(d,'Effects');await click(d.getByRole('group',{name:'Upgrade path'}),'Mastery');await pane.waitFor();};
 const snap=()=>p.evaluate(({id,carrier})=>{
   const sourceUnit=data.records['Unit:'+unit.id].raw, v=variants[unit.id],m=v&&materializeFullFork(unit),profile=v&&m?.['Unit:'+copies[v.key].iname],native=data.records['Skill:'+carrier].raw;
   const link=authoredEXLinks(unit,'Skill:'+id,'Mastery')[0],replacement=link&&m?.['Skill:'+copies[link.link.to].iname],actual=link&&m?.['Skill:'+copies[link.key].iname];
   return {link,replacement,actual,profile,sourceUnit,native,resolutions:[0,1,2].map(rank=>resolvedAuthoredMastery(unit,'Skill:'+id,m,rank))};
 },{id,carrier});
 await open();await pane.getByRole('combobox',{name:'Mastery upgrade carrier'}).selectOption('Skill:'+carrier);
 await click(pane,'Create linked TEST Mastery upgrade');
 await click(d,'Settings');await d.locator('input[data-path=\'["count"]\']').fill('1');await click(d,'Save to TEST');
 if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
 await p.reload();await ready();const x=await snap();a.ok(x.link&&x.replacement&&x.actual);
 a.equal(x.profile.mstskl[1],x.actual.iname);a.equal(x.profile.mstskl[0],x.sourceUnit.mstskl[0]);
 a.deepEqual(x.actual.replace.slice(0,x.native.replace.length),x.native.replace);
 a.deepEqual(x.actual.replace.at(-1),{skill_base:id,skill_after:x.replacement.iname});
 a.deepEqual(x.resolutions,['','',x.link.link.to]);
 if(!process.argv[2]){
   const pair=await p.evaluate(async id=>{
     const snap=await buildPrivateFormationSnapshot(unit),row=snap.actions.find(a=>a.key==='Skill:'+id);
     const run=async body=>{
       const response=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({privateFormation:{...body,search:'?unit='+unit.id,surface:'workbench-component'}})});
       const t=await response.text();return [response.status,response.ok?t.includes(row.next.iname):t.slice(0,400)];
     };
     const good=await run(snap),wrong=structuredClone(snap);wrong.actions.find(a=>a.key==='Skill:'+id).authoredUpgrade.rank=1;
     return [good,await run(wrong)];
   },id);
   a.deepEqual(pair[0],[200,true]);a.equal(pair[1][0],400);a.match(pair[1][1],/Unverified authored upgrade/);
 }
 await open();await click(pane,'Remove authored Mastery upgrade');await p.reload();await ready();const y=await snap();
 a.ok(!y.link);a.deepEqual(y.native,x.native);a.deepEqual(errors,[]);
 console.log('PASS Build',res.headers()['x-workshop-local-revision'],'Master Ability 2 creates owned result, exact earlier rank negative, retain two native edges, removal after reload'+(process.argv[2]?'':' and live Formation'));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
