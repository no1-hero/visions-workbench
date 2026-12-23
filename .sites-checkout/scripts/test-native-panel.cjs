const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',skill='SK_FF7_EC_AERT_C_01B',short='SK_FF7_AERT_M_2',remove='BUFF_FF7_EC_AERT_C_01B';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true});p.setDefaultTimeout(12000);
const errors=[];p.on('pageerror',e=>errors.push(e.message));
if(!process.env.WBTEST_LIVE)await p.route(root+'/app.js',async route=>{
 const response=await route.fetch(),js=await response.text(),i=js.indexOf('const $=selector=>document.querySelector(selector), root=');
 a.ok(i>0);await route.fulfill({response,body:js.slice(0,i)+require('fs').readFileSync(__dirname+'/wotv-tactician-workbench-client.js','utf8')});
});
await p.goto(root+'?unit='+uid);
const open=async id=>{const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]');if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await card.getByRole('button',{name:'Edit ability',exact:true}).click();return card;};
const d=p.getByRole('dialog'),tabs=d.getByRole('group',{name:'Ability editor sections'});
const effects=()=>tabs.getByRole('button',{name:'Effects',exact:true}).click();
const state=()=>p.evaluate(()=>testTargetState());
await p.waitForFunction(()=>typeof unit!=='undefined'&&unit?.id);
console.log(await p.evaluate(()=>[data.revision,typeof nativePanelChoices,unitDossierSourceRows(unit).find(x=>x.id==='SK_LW_TIM_M_3')?.tab]));
console.log(await p.evaluate(()=>{
 const rows=data.units.flatMap(u=>unitDossierSourceRows(u).map(x=>[u.id,x.id,x.tab,x.versionRoute.join(),nativePanelChoices(u,x.key).length,forkGraph(u).has(x.key)]));
 const cloud=data.units.find(u=>u.name==='Cloud');
 const job='Job:JB_LW_MSW_THUN';
 return [data.units.length,rows.filter(x=>x[4]).length,...['Reactions','Supports','EX','MA','Dream'].map(t=>rows.find(x=>x[2]===t||x[3].includes(t))),cloud?.id,cloud&&forkGraph(cloud).has(job),data.records[job]?.raw.ranks?.[0]?.hp];
}));
console.log(await p.evaluate(()=>{
 const old=unit,stats={},fail=[];
 try{for(const u of data.units){
 unit=u;
 for(const x of unitDossierSourceRows(u))for(const row of nativePanelChoices(u,x.key)){
 const prior=testTargetState();
 try{
 const k=bindNativePanel(u,x.key,row),f=copyAbilityFields(x.r)[0];
 if(!k||!stage(k,f.path,f.before===f.max?f.min:f.max,false)||!materializeFullFork(u))fail.push(x.id);
 else stats[x.tab]=(stats[x.tab]||0)+1;
 }finally{restoreTestTargetState(prior);}
 }
 }}finally{unit=old;}
 if(fail.length)throw Error(fail.join());return {stats,failed:fail.length,example:fail.slice(0,3)};
}));
const original=await state(),categories=p.getByRole('group',{name:'Unit dossier categories'});
for(const [tab,id] of [['Reactions','SK_FF7_AERT_R_1'],['Supports','SK_FF7_AERT_P_1'],['Active Abilities','SK_FF7_EC_AERT_C_02B_B']]){
 await categories.getByRole('button',{name:tab}).click();
 await open(id);await effects();await d.getByText('Cancel',{exact:true}).click();
}
a.equal(await state(),original);
for(const n of [16,17]){
await open('SK_LW_TIM_M_3');
const ap=d.locator('[data-path*=cost_ap]');
a.equal(await ap.inputValue(),String(n-1));await ap.fill(String(n));
await d.getByText('Save to TEST',{exact:true}).click();
if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText()+errors);
console.log(await p.evaluate(()=>[Object.values(draft).map(x=>[x.path,x.after]),Object.values(copies).map(x=>x.iname)]));
await p.locator('#reviewTab').click();
const review=await p.locator('#review').innerText();console.log(review.split('\n').filter(x=>/Comet|AP cost|panel 24|→/.test(x)).slice(0,10));
a.match(review,/Comet/);
await p.evaluate(n=>{
  if(Object.values(copies).some(c=>c.unit!==unit.id||c.source.startsWith('Job:'))||Object.keys(draft).length!==2)throw Error('unexpected changes');
 const board=structuredClone(data.records['UnitAbilityBoard:'+unit.id].raw.panels);
 const key=Object.keys(copies).find(k=>copies[k].externalSkillFor);
 const out=materializeFullFork(unit);
 board.find(x=>x.panel_id===24).value=copies[key].iname;
 if(JSON.stringify(board)!==JSON.stringify(out['UnitAbilityBoard:'+unit.id+'1'].panels)||out['Skill:'+copies[key].iname].cost_ap!==n||data.records['Skill:SK_LW_TIM_M_3'].raw.cost_ap!==15)throw Error('delta');
},n);
if(n===17){await p.locator('#undoDraft').click();a.equal(await p.evaluate(()=>Object.values(draft).find(x=>x.path[0]==='cost_ap').after),16);}
await p.reload();
}
await p.waitForFunction(()=>typeof unit!=='undefined'&&unit?.id);
console.log('project',await p.evaluate(()=>{const project=portableProject();return importProject(project)}));
const section=name=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name,exact:true}).click();
await section('Skill Sets');
await p.locator('[data-skill-set-role="Subjob 1"]').click();
const panel=p.locator('[data-skill-set-slot="24"]');
await panel.getByText('Edit ability',{exact:true}).click();
a.equal(await d.locator('[data-path*=cost_ap]').inputValue(),'16');
await d.getByText('Cancel',{exact:true}).click();
await panel.getByText('Restore original',{exact:true}).click();
a.deepEqual(await p.evaluate(()=>Object.values(draft)),[]);
await p.goto(root+'?unit=UN_FF7_P_CLUD');
await section('Jobs');
await p.locator('.job-slot[data-kit-record="Job:JB_LW_MSW_THUN"]').click();
await p.getByText('Job Lv. 1',{exact:true}).first().click();
a.match(await p.locator('.assigned-job').innerText(),/Shared job/);
a.deepEqual(errors,[]);
console.log('Cloud passed');
}finally{await b.close()}})();









