const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT';
const id='SK_LB_FF7_AERT',old='BUFF_LB_FF9_DAGR_1';
const click=(x,name)=>x.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({acceptDownloads:false,viewport:{width:1440,height:900}});p.setDefaultTimeout(10000);
 await p.route(/review-zip|download/i,r=>r.abort());
 const res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(id=>typeof unit!=='undefined'&&unit.id===id,uid);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable Formation cleanse handoff QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last();
 const open=async()=>{await p.evaluate(id=>popupTestEditor('Skill:'+id,document.querySelector('#kitTab')),id);await click(d,'Effects');};
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();};
 const probe=()=>p.evaluate(async({id,old,uid})=>{
   const snap=await buildPrivateFormationSnapshot(unit),entry=snap.actions.find(a=>a.key==='Skill:'+id);
   const response=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({privateFormation:{...snap,search:'?unit='+uid,surface:'workbench-component'}})});
   const body=await response.text();
   return {status:response.status,body:response.ok?body.includes(entry.next.iname):body.slice(0,1200),
     root:entry.next.iname,links:entry.next.t_buffs,wire:entry.buffs,legacy:entry.lanePlan.t_buffs?.includes(old)};
 },{id,old,uid});
 await open();
 await d.getByRole('combobox',{name:'Cleanse debuffs',exact:true}).selectOption(old);await save();
 let x=await probe();
 a.equal(x.status,200,JSON.stringify(x));a.equal(x.body,true);
 const target=x.links.find(i=>i.endsWith('_CLEANSE_DEBUFF'));
 a.ok(target);a.notEqual(target,old);a.equal(x.wire[target].source,old);a.equal(x.wire[target].kind,'ownedCleanse');
 await p.evaluate(id=>{
   const key=variants[unit.id].kit['Skill:'+id];delete copies[key].ownedCleanses;persist();
 },id);
 x=await probe();a.equal(x.status,200,JSON.stringify(x));a.ok(x.legacy);a.equal(x.body,true);
 await open();await d.getByRole('combobox',{name:'Cleanse debuffs',exact:true}).selectOption('$customCleanseDebuffs');
 await d.getByLabel('Stat debuffs',{exact:true}).check();
 await d.getByLabel('Magic damage dealt down',{exact:true}).check();
 await save();x=await probe();a.equal(x.status,200,JSON.stringify(x));a.equal(x.body,true);
 const customized=x.wire[x.links.find(i=>i.endsWith('_CLEANSE_DEBUFF'))];
 a.equal(customized.source,'$customCleanseDebuffs');a.deepEqual([customized.row.type1,customized.row.type2],[142,537]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],'Formation accepts owned Dagger-derived, read-only legacy link, and custom debuff cleanse with exact provenance');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
