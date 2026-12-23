const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(9000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const uid='UN_FF7_P_AERT',id='SK_FF7_AERT_S_3',carrier='SK_UES_FF7_AERT',res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable Dream graph QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),pane=d.getByRole('region',{name:'Authored Dream upgrade'});
 const open=async()=>{await p.evaluate(k=>popupTestEditor('Skill:'+k,document.querySelector('#kitTab'),{focusEffects:true}),id);await click(d,'Effects');await click(d.getByRole('group',{name:'Upgrade path'}),'Dream');await pane.waitFor();};
 const snap=()=>p.evaluate(({id,carrier})=>{
   const v=variants[unit.id],mat=v&&materializeFullFork(unit),unitCopy=v&&mat?.['Unit:'+copies[v.key].iname],set=mat?.['UnitExStarSkillSet:'+unitCopy?.ex_star.skill_set_id];
   const tiers=set?.skills.map(id=>mat['UnitExStarSkill:'+id]);
   const trueLinks=authoredEXLinks(unit,'Skill:'+id,'Dream'),match=trueLinks[0];
   const passive=match&&mat?.['Skill:'+copies[match.key].iname],result=match&&mat?.['Skill:'+copies[match.link.to].iname];
   const native=data.records['Skill:'+carrier].raw;
   const resolutions=[0,1,2].map(n=>resolvedAuthoredDream(unit,'Skill:'+id,mat,n));
   const by=new Map(Object.entries(copies).map(([k,c])=>[sourceFor(k).table+':'+c.iname,k]));
   const displayed=unitDossierSourceRows(unit,mat,by,true).filter(x=>x.id===id).map(x=>x.assignedCopy);
   return {unitCopy,set,tiers,passive,result,native,resolutions,displayed,match};
 },{id,carrier});
 await open();const s=pane.getByRole('combobox',{name:'Dream upgrade carrier'});
 await s.selectOption('Skill:'+carrier);await click(pane,'Create linked TEST Dream upgrade');
 await click(d,'Settings');const uses=d.locator('input[data-path=\'["count"]\']');
 if(await uses.count()){await uses.fill('1');await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());}
 else await click(d,'Cancel');
 await p.reload();await ready();
 const x=await snap();a.ok(x.match&&x.passive&&x.result,JSON.stringify(x).slice(-2300));
 a.ok(!['UESSET_FF7_AERT'].includes(x.set.iname));
 a.ok(x.tiers.every(t=>t.skills.includes(x.passive.iname)));
 a.ok(x.tiers[1].skills.includes('SK_UES_MAG_HEAL_01'));
 a.deepEqual(x.passive.replace.slice(0,x.native.replace.length),x.native.replace);
 a.deepEqual(x.passive.replace.at(-1),{skill_base:id,skill_after:x.result.iname});
 a.deepEqual(x.resolutions,['',x.match.link.to,x.match.link.to]);a.deepEqual(x.displayed,[x.match.link.to]);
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
   },{id,route:'Dream'});
   a.equal(projected[0][0],200,JSON.stringify(projected));
   a.equal(projected[0][1],true,'Formation returned no authored result ID');
   a.equal(projected[1][0],400,JSON.stringify(projected));
   a.match(projected[1][1],/Unverified authored upgrade carrier or result/);
 }

 await open();a.equal(await d.getByRole('region',{name:'Authored EX upgrade'}).getByRole('button',{name:'Create linked TEST upgrade'}).count(),0);
 await click(pane,'Remove authored Dream upgrade');await p.reload();await ready();
 const y=await snap();a.ok(!y.match&&!y.result);a.deepEqual(y.native,x.native);
 a.deepEqual(errors,[]);
 console.log('PASS Build',res.headers()['x-workshop-local-revision'],'Dream set and both tiers owned, Reraise pair and tier-2 healer retained, no-tier→tier 1/2, reload, remove/reload');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
