
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',a='UN_FF7_P_AERT',flower='SK_CLT_FF7_AERT_1',healing='SK_LB_FF7_AERT',donor='BUFF_LB_FF7_AERT_2';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:950}}),errs=[];p.setDefaultTimeout(9000);p.on('pageerror',e=>errs.push(e.message));
if(process.env.WB_EFFECT_STAGED)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.WB_EFFECT_STAGED,contentType:'application/javascript'}));
const d=await(await p.request.get(root+'/data')).json(), srcBefore=JSON.stringify(d.records);
const dialog=p.getByRole('dialog'), tabs=p.getByRole('group',{name:'Unit dossier categories'});
const snap=()=>p.evaluate(()=>testTargetState());
const open=async (s)=>{
 if(s===flower){
   await tabs.getByRole('button',{name:'Equipment',exact:true}).click();
   await p.locator('[data-gear-ability="'+flower+'"]').getByRole('button',{name:'Manage TEST effects',exact:true}).click();
 }else{
   const card=p.locator('[data-dossier-skill="'+healing+'"]');
   if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
   await card.getByRole('button',{name:'Manage TEST effects',exact:true}).click();
 }
 assert.match(await dialog.locator('.test-edit-body > section').first().locator('h3').textContent(),/Linked effects and upgrades/);
 assert(await dialog.getByRole('button',{name:'Add target effect',exact:true}).evaluate(e=>e===document.activeElement));
};
const inspect=(s)=>p.evaluate(s=>{
 const v=variants[unit.id],source='Skill:'+s,k=formRecord(source),row=data.records[source],c=copies[k];
 const g=v&&materializeFullFork(unit),after=c&&g&&g['Skill:'+c.iname],links=c&&scanAttachments(unit,k).good;
 return {source:row.raw.t_buffs,actual:after?.t_buffs||row.raw.t_buffs,links:links||[],ids:(links||[]).map(l=>copies[l.to].iname),
  originals:[data.records['Unit:UN_FF7_P_AERT'].raw.trust,data.records['Artifact:AF_CLT_FF7_AERT_1'].raw.skl5[0],
    data.records['Skill:SK_CLT_FF7_AERT_1'].raw.t_buffs,data.records['Skill:SK_LB_FF7_AERT'].raw.t_buffs],
  holder:after?.iname,issues:v?reviewTestLinks(unit).issues:[],address:source};
},s);
const save=async()=>{await dialog.getByRole('button',{name:'Save to TEST',exact:true}).click();if(await dialog.isVisible())throw new Error(await dialog.locator('.test-edit-feedback').innerText());};
const queue=async()=>{
 await dialog.getByRole('button',{name:'Add target effect',exact:true}).click();
 await dialog.getByRole('searchbox',{name:'Search templates'}).fill('defense healing wind');
 const target=dialog.locator('[data-template-choice="Buff:'+donor+'"]');
 assert(await target.count(),await dialog.locator('.test-link-add-picker').innerText());
 await target.click();await dialog.getByRole('button',{name:'Queue TEST record',exact:true}).click();
};
for(const s of [flower,healing]){
 await p.goto(root+'?unit='+a);await p.locator('.unit-dossier-editor').waitFor();
 const before=await inspect(s),none=await snap();
 await open(s);assert.match(await dialog.locator('[data-test-edit-state]').textContent(),/New TEST draft on save|TEST draft exists/);
 assert.match(await dialog.innerText(),/Removing inherited effects is not verified/);
 await queue();assert.equal(await snap(),none);
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await snap(),none);
 await open(s);await queue();await save();
 const edited=await inspect(s);assert.equal(edited.links.length,1);
 assert.deepEqual(edited.actual,[...before.source,edited.ids[0]]);
 assert.notEqual(edited.holder,s);assert.deepEqual(edited.originals,before.originals);assert.deepEqual(edited.issues,[]);
 await p.reload();await p.locator('.unit-dossier-editor').waitFor();assert.deepEqual(await inspect(s),edited);
 if(s===flower){
   await tabs.getByRole('button',{name:'Equipment',exact:true}).click();
   assert(await p.locator('[data-gear-ability="'+flower+'"]').getByText(/TEST addition/).isVisible());
 }
 await open(s);assert.match(await dialog.locator('[data-test-edit-state]').textContent(),/Editing TEST copy/);
 await dialog.locator('[data-added-record]').first().click();
 const value=dialog.locator('input[data-path=\'["val11"]\']');
 const rawValue=Number(await value.inputValue()), maxValue=Number(await value.getAttribute('max')),minValue=Number(await value.getAttribute('min'));
 const proposed=rawValue<maxValue?rawValue+1:rawValue-1;assert(proposed>=minValue);
 await value.fill(String(proposed));await save();
 const verify=()=>p.evaluate(({s,id})=>{
   const g=materializeFullFork(unit);return [g['Buff:'+id].val11,data.records['Buff:BUFF_LB_FF7_AERT_2'].raw.val11];
 },{s,id:edited.ids[0]});
 assert.deepEqual(await verify(),[proposed,rawValue]);
 await p.reload();await p.locator('.unit-dossier-editor').waitFor();
 assert.deepEqual(await verify(),[proposed,rawValue]);
 await open(s);assert.match(await dialog.locator('[data-test-edit-state]').textContent(),/Editing TEST copy/);
 await dialog.getByRole('button',{name:/Remove attached effect:/}).click();
 assert.match(await dialog.innerText(),/Remove .* on save/);
 assert.deepEqual(await inspect(s),edited);
 await save();
 const removed=await inspect(s);assert.deepEqual(removed.actual,before.source);assert.deepEqual(removed.links,[]);
 assert.deepEqual(removed.originals,before.originals);assert.deepEqual(removed.issues,[]);
 await p.reload();await p.locator('.unit-dossier-editor').waitFor();assert.deepEqual(await inspect(s),removed);
 console.log(s+' PASS add, cancel, attach, edit, save, reload, remove, reload; unchanged original chain.');
}
const counts=await p.evaluate(()=>data.units.map(u=>{
 const rows=[...forkGraph(u).keys()].filter(k=>k.startsWith('Skill:'));
 return {name:u.name,total:rows.length,self:rows.filter(k=>{const s=attachmentSpec(u,k,'s_buffs');return s.options.size&&s.cap>(data.records[k].raw.s_buffs?.length||0)}).length,
 target:rows.filter(k=>{const s=attachmentSpec(u,k,'t_buffs');return s.options.size&&s.cap>(data.records[k].raw.t_buffs?.length||0)}).length};
}));assert.equal(counts.length,11);assert(counts.every(r=>r.total>0&&r.target>0));console.log(JSON.stringify(counts));
assert.equal(JSON.stringify((await(await p.request.get(root+'/data')).json()).records),srcBefore);
assert.deepEqual(errs,[]);
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
