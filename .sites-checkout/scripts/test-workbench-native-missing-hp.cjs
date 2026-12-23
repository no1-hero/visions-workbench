const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const cases=[['UN_FF7_P_AERT','SK_FF7_EC_AERT_C_01B','Active Abilities',60,100],['UN_FF7_P_TIFA','SK_FF7_TIFA_M_2_B','Active Abilities',100,100],['UN_FF7_P_BART','SK_FF7_BART_R_1','Reactions',150,200]];
const context=x=>JSON.stringify([...['type','slot','timing','eff_type','atk_base'].map(k=>x[k]??null),x.eff_dst??0]);
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const live=await(await fetch(root+'/data')).json(),staged=process.env.WB_HP,model=staged?JSON.parse(fs.readFileSync(path.join(staged,'data.json'),'utf8')):live;
const rows=new Map(JSON.parse(fs.readFileSync(path.join(process.env.WB_LAUNCHER,'offline/extracted/masterparam/Skill.json'),'utf8').replace(/^\uFEFF/,'')).items.map(r=>[r.iname,r]));
a.equal(Object.keys(model.nativeMissingHpScaling).length,9);
for(const [key,v] of Object.entries(model.nativeMissingHpScaling)){
 for(const w of v.witnesses){a.equal(context(rows.get(w.id)),key);a.equal(rows.get(w.id).hp_bonus,w.value);}
 a.equal(v.max,Math.max(...v.witnesses.map(x=>x.value)));
}
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const [uid,id,section,value,max] of cases){
const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(10000);const errors=[],out=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>{out.push(r.request().url());return r.abort()});
if(staged){await p.route(root+'/app.js',r=>r.fulfill({path:path.join(staged,'app.js'),contentType:'application/javascript'}));await p.route(root+'/data',r=>r.fulfill({json:{...live,nativeMissingHpScaling:model.nativeMissingHpScaling}}));}
await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data?.records&&unit?.id===id,uid);await ready();
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable missing HP scaling QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'});
const open=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await nav.getByRole('button',{name:new RegExp('^'+section)}).click();const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();await click(c,'Edit ability');await click(d,'Settings');return c;};
const snapshot=()=>p.evaluate(id=>{const k='Skill:'+id,r=data.records[k],copy=copies[variants[unit.id]?.kit[k]],m=materializeFullFork(unit);return {base:r.raw,raw:copy?m['Skill:'+copy.iname]:r.raw,holds:inspectLocalPackReadiness(unit,Object.entries(draft),Object.entries(copies))};},id);
const before=await snapshot(),field=d.locator('input[data-path=\'["hp_bonus"]\']');a.equal(before.base.hp_bonus,undefined);
await open();a.equal(await field.inputValue(),'0');a.equal(await field.getAttribute('max'),String(max));a.match(await field.getAttribute('title'),/Native Skill witnesses:/);
await field.fill(String(max+1));await click(d,'Save to TEST');a.equal(await d.isVisible(),true);await click(d,'Cancel');a.deepEqual(await snapshot(),before);
await open();await field.fill(String(value));await field.blur();a.match(await d.locator('[data-automatic-ability-description]').innerText(),/the lower own HP, the higher the Dmg/i);
await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();
const after=await snapshot();a.deepEqual({...after.raw,iname:before.base.iname},{...before.base,hp_bonus:value});a.deepEqual(after.base,before.base);a.match(after.holds.join(' '),/Missing-HP scaling is local TEST only/);
const card=await open();a.equal(await field.inputValue(),String(value));await click(d,'Cancel');a.match(await card.innerText(),/Missing HP: up to \+/);
const rq=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().method()==='POST');await click(p,'Formation View');const resp=await rq;a.equal(resp.status(),200,await resp.text());
const graph=resp.request().postDataJSON().privateFormation.kitEditorGraph;const entry=graph.active.find(x=>x.original===id);if(section!=='Reactions'){a(entry);a.equal(entry.raw.hp_bonus,value);}
if(!staged&&section!=='Reactions'){
 const exact=await p.evaluate(async id=>{const snap=await buildPrivateFormationSnapshot(unit);const row=snap.actions.find(x=>x.key==='Skill:'+id);if(!row)return [0,'no action'];const r=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({privateFormation:{...snap,search:'',surface:'workbench-component'}})});return [r.status,r.ok?'ok':(await r.text()).slice(0,300)]},id);
 a.equal(exact[0],200,exact[1]);
}
if(!staged&&id==='SK_FF7_EC_AERT_C_01B'){
 const panel=p.locator('#workbenchFormationPanel');
 const req=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().postDataJSON()?.privateFormation?.surface==='workbench-calculator');
 await click(panel,'Open TEST Calculator');const result=await req;a.equal(result.status(),200,await result.text());const forecast=await result.json();
 const move=forecast.inputs.attackers[0].moves.find(x=>x.id===after.raw.iname);a(move);const rule=move.damageState.rules.find(x=>x.key==='hpMissing');a.deepEqual(rule,{key:'hpMissing',label:'Caster HP missing (%)',max:100,op:'percent',value});
 const picker=panel.locator('#damage-picker');await panel.locator('[data-forecast-pick="ability"]:visible').first().click();await picker.locator('[data-damage-picker-list]').getByRole('button',{name:/^Ray of the Ancients/}).first().click();
 const hp=panel.getByLabel('Caster HP missing (%)',{exact:true});
 if(!await hp.isVisible()){
  await panel.locator('[data-forecast-pick="target"]:visible').first().click();await picker.locator('[data-damage-picker-list]').getByRole('button',{name:/^Custom target/}).first().click();
 }
 await hp.fill('0');a.match(await panel.locator('[data-damage-state-summary]').innerText(),/Modifier from entered state: \+0 points/);
 await hp.fill('50');a.match(await panel.locator('[data-damage-state-summary]').innerText(),/Modifier from entered state: \+30 points/);
 await hp.fill('100');a.match(await panel.locator('[data-damage-state-summary]').innerText(),/Modifier from entered state: \+60 points/);
 await click(panel,'Back to Party Formation');await panel.locator('.formation-grid').waitFor();a.deepEqual(await snapshot(),after);console.log('PASS actual TEST Calculator 0/50/100 missing HP -> +0/+30/+60 modifier, same-tab return preserves draft.');
}
await open();await field.fill('0');await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();const restored=await snapshot();a.deepEqual({...restored.raw,iname:before.base.iname},before.base);a.deepEqual(errors,[]);a.deepEqual(out,[]);console.log('PASS',id,value,'native coefficient, range/Cancel, correct English, saved raw, Formation and restore');await p.close();
}
const p=await b.newPage();if(staged){await p.route(root+'/app.js',r=>r.fulfill({path:path.join(staged,'app.js'),contentType:'application/javascript'}));await p.route(root+'/data',r=>r.fulfill({json:{...live,nativeMissingHpScaling:model.nativeMissingHpScaling}}));}await p.goto(root+'?unit=UN_FF7_P_AERT');await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records);a.deepEqual(await p.evaluate(()=>['SK_LB_FF7_AERT','SK_FF7_AERT_P_1','SK_FF7_AERT_M_3'].map(id=>data.records['Skill:'+id].fields.some(f=>f.path[0]==='hp_bonus'))),[false,false,false]);await p.close();
console.log('PASS source-backed nine contexts; healing, passive, barrier delivery negatives.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
