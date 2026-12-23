
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900}}),c=process.env.WBCAND,err=[];
p.setDefaultTimeout(10000);p.on('pageerror',e=>err.push(e.message));
if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
await p.goto(root+'?unit=UN_FF7_P_AERT');const ds=p.locator('.unit-dossier-editor'),dlg=p.getByRole('dialog');
const field=(...keys)=>dlg.locator('[data-path='+JSON.stringify(JSON.stringify(keys))+']');
const save=async()=>{await dlg.getByRole('button',{name:'Save to TEST'}).click();await dlg.waitFor({state:'hidden'});};
const chipSection=p.getByRole('region',{name:'Ability chip changes'}), review=p.locator('#review');
const getChips=(side)=>chipSection.locator('[data-review-chip-side="'+side+'"] .unit-dossier-chip').allTextContents();
const pray=ds.locator('[data-dossier-skill="SK_FF7_AERT_M_1"]');
await pray.locator('summary').click();await pray.getByRole('button',{name:'Open in TEST editor'}).click();
await field('cost_mp').fill('35');await field('count').fill('4');await save();
await ds.getByRole('button',{name:'Edit TEST stats'}).click();await field('status',2,'mnd').fill('12');await save();
const kitTab=p.locator('#kitTab'),reviewTab=p.locator('#reviewTab');
await p.locator('#units [data-unit="UN_FF7_P_BART"]').click();
await reviewTab.click();
assert.equal(await chipSection.count(),1);assert.equal(await chipSection.locator('.review-ability-chip-row').count(),1);assert.match(await chipSection.innerText(),/Pray/);
assert.deepEqual(await getChips('before'),['3 uses','34 TP']);assert.deepEqual(await getChips('after'),['4 uses','35 TP']);
assert.equal(await review.locator('.review-edits .review-row').count(),3);
await review.getByRole('button',{name:/^Barret/}).click();assert.equal(await chipSection.count(),0);
await review.getByRole('button',{name:/^All units/}).click();
const cost=review.locator('.review-edits .review-row').filter({hasText:'TP cost'});
await cost.getByRole('button',{name:'Discard proposal'}).click();assert.deepEqual(await getChips('after'),['4 uses']);
await p.locator('#undoDraft').click();assert.deepEqual(await getChips('after'),['4 uses','35 TP']);
await kitTab.click();await p.locator('#units [data-unit="UN_FF7_P_AERT"]').click();
await pray.locator('summary').click();await pray.getByRole('button',{name:'Open in TEST editor'}).click();
const healing=dlg.locator('[data-popup-record^="Buff:"]');assert.equal(await healing.count(),1);
await healing.click();
assert.equal(await field('val11').inputValue(),'210');
await field('val11').fill('211');await save();
await reviewTab.click();
const costs=chipSection.locator('.review-ability-chip-row').filter({hasText:'34 TP'});
assert.equal(await costs.count(),1);
assert.deepEqual(await costs.locator('[data-review-chip-side="before"] .unit-dossier-chip').allTextContents(),['Heal 210%','3 uses','34 TP']);
assert.deepEqual(await costs.locator('[data-review-chip-side="after"] .unit-dossier-chip').allTextContents(),['Heal 211%','4 uses','35 TP']);
const affected=await p.evaluate(()=>{
 const u=unit,key=formRecord('Skill:SK_FF7_AERT_M_1'),skill=sourceFor(key);
 const heal=skill.fields.find(f=>f.kind==='reference'&&f.target==='Buff'&&f.path[0]==='t_buffs');
 const changed=forkValue(u,key,heal);
 return Object.values(variants[u.id].kit).filter(k=>{
  const r=sourceFor(k);
  const description=r.fields.find(f=>f.kind==='text'&&f.path[1]==='SkillExpr')?.before||'';
  return r.table==='Skill'&&r.raw.eff_type===10&&/recovers? HP/i.test(description)&&r.fields.some(f=>f.kind==='reference'&&f.target==='Buff'&&forkValue(u,k,f)===changed);
 }).length;
});
assert(affected>1);assert.equal((await getChips('after')).filter(x=>x==='Heal 211%').length,affected);
assert.equal(await review.locator('.review-edits .review-row').count(),4);
assert.equal(await p.evaluate(()=>data.records['Skill:SK_FF7_AERT_M_1'].raw.cost_mp),34);
assert.deepEqual(err,[]);console.log('Grouped chips match exact values, omit unchanged fields, include linked Tactician heal changes, respect multi-unit filter and follow Discard/Undo.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

