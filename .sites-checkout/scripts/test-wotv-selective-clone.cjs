
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',A='UN_FF7_P_AERT',P='SK_FF7_AERT_M_1';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900}}),c=process.env.WBCAND,err=[];p.setDefaultTimeout(9500);p.on('pageerror',e=>err.push(e.message));
if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
await p.goto(root+'?unit='+A);const ds=p.locator('.unit-dossier-editor'),dlg=p.getByRole('dialog');
const field=(...keys)=>dlg.locator('[data-path='+JSON.stringify(JSON.stringify(keys))+']');
const save=async()=>{await dlg.getByRole('button',{name:'Save to TEST'}).click();if(await dlg.isVisible())throw Error(await dlg.locator('.test-edit-feedback').innerText());};
const navigate=p.locator('#units');await ds.waitFor();
const inspect=()=>p.evaluate(()=>{
 const u=unit,v=variants[u.id],raw=data.records['Unit:'+u.id].raw,base=data.records['UnitAbilityBoard:'+u.id].raw,rows=materializeFullFork(u);
 const id=copies[v.key].iname,cloned=rows?.['Unit:'+id],board=rows?.['UnitAbilityBoard:'+id];
 const ro=Object.keys(rows||{}).map(x=>x.split(':')[0]).sort();
 const copiedSkill=v.kit['Skill:SK_FF7_AERT_M_1']&&copies[v.kit['Skill:SK_FF7_AERT_M_1']].iname;
 const pray=copiedSkill&&rows['Skill:'+copiedSkill],origPray=data.records['Skill:SK_FF7_AERT_M_1'].raw;
 const buff=pray?.t_buffs[0],origBuff=origPray.t_buffs[0],buffRow=buff&&rows['Buff:'+buff];
 return {id,ro,copyOnWrite:v.copyOnWrite,main:cloned?.jobsets[0],attack:cloned?.atkskl,masteries:cloned?.mstskl,
 sub:cloned?.jobsets.slice(1),originalSub:raw.jobsets.slice(1),boardValues:board?.panels.map(n=>n.value),sourceValues:base.panels.map(n=>n.value),
 unrelated:rows?.['Unit:'+id].trust===raw.trust,missing:fullForkStats(u).missing,
 currentTp:pray?.cost_mp,originalTp:origPray.cost_mp,buff,origBuff,heal:buffRow?.val11,originalHeal:data.records['Buff:'+origBuff].raw.val11,issues:reviewTestLinks(u).issues};
});
for(const id of await p.evaluate(()=>data.units.map(u=>u.id))){
 await navigate.locator('[data-unit="'+id+'"]').click();
 await ds.getByRole('button',{name:'Create TEST unit',exact:true}).click();
 const x=await inspect();assert(x.copyOnWrite);assert.deepEqual(x.ro,['Unit','UnitAbilityBoard']);assert.deepEqual(x.sub,x.originalSub);
 assert.deepEqual(x.boardValues,x.sourceValues);assert(x.unrelated);assert.deepEqual(x.missing,[]);assert.deepEqual(x.issues,[]);
}
await navigate.locator('[data-unit="'+A+'"]').click();
const initial=await inspect(),row=ds.locator('[data-dossier-skill="'+P+'"]');
await row.locator('summary').click();await row.getByRole('button',{name:'Open in TEST editor'}).click();
await field('cost_mp').fill('35');await save();
let x=await inspect();
assert.equal(x.currentTp,35);assert.equal(x.originalTp,34);assert.equal(x.buff,x.origBuff);
assert.equal(x.main,initial.main);assert.equal(x.attack,initial.attack);assert(!x.ro.includes('Buff'));assert(!x.ro.includes('Job'));assert.deepEqual(x.issues,[]);
await row.locator('summary').click();await row.getByRole('button',{name:'Open in TEST editor'}).click();
await dlg.locator('[data-popup-record="Buff:'+x.origBuff+'"]').click();
await field('val11').fill('211');await save();
x=await inspect();assert.equal(x.heal,211);assert.equal(x.originalHeal,210);assert.notEqual(x.buff,x.origBuff);
assert.equal(x.main,initial.main);assert.equal(x.attack,initial.attack);assert.deepEqual(x.sub,x.originalSub);assert.deepEqual(x.issues,[]);
assert.equal(await p.evaluate(()=>{
const raw=sourceFor('Unit:'+unit.id).raw, key=formRecord('Unit:'+unit.id), f=sourceFor(key).fields.find(f=>f.path[0]==='jobsets'&&f.path[1]===1);
return stage(key,f.path,raw.jobsets[2],false)||Boolean(ensureTestTarget(unit,'Job:'+raw.jobsets[1]));}),false);
await p.reload();await ds.waitFor();assert.deepEqual(await inspect(),x);
await p.locator('#reviewTab').click();assert.match(await p.getByRole('region',{name:'Ability chip changes'}).innerText(),/Heal 211%/);
const healDraft=p.locator('#review .review-edits .review-row').filter({hasText: '211'});await healDraft.getByRole('button',{name:'Discard proposal'}).click();
const back=await inspect();assert.equal(back.currentTp,35);assert.equal(back.buff,back.origBuff);assert(!back.ro.includes('Buff'));
assert.deepEqual(err,[]);
console.log('11 new units: only Unit + board to start. Edited ability copies its row; unchanged buff/job/subjobs remain original. Editing the shared heal leaf copies and routes its full record, reload persists, and discard restores original link.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

