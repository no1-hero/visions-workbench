const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const cases=[
 ['UN_FF7_P_AERT','SK_FF7_EC_AERT_C_01B','Ray of the Ancients',10,100],
 ['UN_FF7_P_SPRT','SK_LW_BEA_M_1_SUB','Demon Purger',6,90],
 ['UN_NIER_P_N2TA','SK_NIER_EC_N2TA_C_01B','Rend and Mend+',4,80],
];
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const [uid,id,name,cap,bonus] of cases){
const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(12000);const errors=[],aborted=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>{aborted.push(r.request().url());return r.abort()});
const staged=process.env.WB_HIT_RAMP_CANDIDATE;if(staged){await p.route(root+'/app.js',r=>r.fulfill({path:path.join(staged,'app.js'),contentType:'application/javascript'}));await p.route(root+'/data',async r=>{const res=await r.fetch();await r.fulfill({json:{...(await res.json()),nativeHitTakenScaling:JSON.parse(fs.readFileSync(path.join(staged,'meta.json')))}})});}
await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data?.records&&unit?.id===id,uid);await ready();
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable native hit-taken scaling QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'});
const open=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await nav.getByRole('button',{name:/^Active Abilities/}).click();const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();await card.waitFor();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await click(card,'Edit ability');await click(d,'Settings');return card;};
const snapshot=()=>p.evaluate(id=>{const k='Skill:'+id,r=data.records[k],copy=copies[variants[unit.id]?.kit[k]]||Object.values(copies).find(c=>c.unit===unit.id&&c.source===k&&c.externalSkillFor?.panel),m=materializeFullFork(unit);return {base:r.raw,raw:copy?m['Skill:'+copy.iname]:r.raw,holds:inspectLocalPackReadiness(unit,Object.entries(draft),Object.entries(copies)),draft:structuredClone(draft)};},id);
const f=d.locator('input[data-path=\'["$hitTakenCap"]\']'),amount=d.locator('input[data-path=\'["$hitTakenBonus"]\']');
const initial=await snapshot(),old=initial.base.strength?.find(x=>x.type===51&&x.dst===0&&x.formula===0&&x.calc===0);
await open();a.equal(await f.inputValue(),String(old?.val1??0));a.equal(await f.getAttribute('max'),'10');a.equal(await amount.getAttribute('max'),'100');a.match(await f.getAttribute('title'),/Native Skill witnesses:/);
await f.fill('11');await click(d,'Save to TEST');a.equal(await d.isVisible(),true);await click(d,'Cancel');a.deepEqual(await snapshot(),initial);
await open();await f.fill(String(cap));await amount.fill(String(bonus));await amount.blur();
console.log(name,'pending',await d.locator('[data-automatic-ability-description]').innerText());
a.match(await d.locator('[data-automatic-ability-description]').innerText(),new RegExp('up to '+cap+' times','i'));
await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();const current=await snapshot();
const ramp={type:51,formula:0,dst:0,calc:0,val1:cap,rate1:bonus},withRows=[...(initial.base.strength||[])];
if(old)withRows[withRows.indexOf(old)]=ramp;else withRows.push(ramp);
a.deepEqual({...current.raw,iname:initial.base.iname},{...initial.base,strength:withRows});a.deepEqual(current.base,initial.base);a.match(current.holds.join(' '),/Hit-taken damage scaling is local TEST only/);
const card=await open();a.equal(await f.inputValue(),String(cap));a.equal(await amount.inputValue(),String(bonus));await click(d,'Cancel');a.match(await card.innerText(),/Hits taken: up to \+/);
if(!staged){const req=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().method()==='POST');await click(p,'Formation View');const resp=await req;a.equal(resp.status(),200,await resp.text());
const payload=resp.request().postDataJSON().privateFormation;const entry=payload.kitEditorGraph?.active.find(x=>x.original===id)||payload.actions.find(x=>x.source===id||x.source==='Skill:'+id||x.key==='Skill:'+id);a(entry);a.deepEqual((entry.raw||entry.row||entry.after).strength,withRows);
if(id===cases[0][1]){
 const panel=p.locator('#workbenchFormationPanel');const sent=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().postDataJSON()?.privateFormation?.surface==='workbench-calculator');
 await click(panel,'Open TEST Calculator');const result=await sent;a.equal(result.status(),200,await result.text());const forecast=await result.json();
 const move=forecast.inputs.attackers[0].moves.find(x=>x.id===current.raw.iname);a(move);a.deepEqual(move.damageState.rules.find(x=>x.key==='hitsTaken'),{key:'hitsTaken',label:'Times caster took damage',max:cap,op:'ramp',value:bonus});
 const picker=panel.locator('#damage-picker');await panel.locator('[data-forecast-pick="ability"]:visible').first().click();await picker.locator('[data-damage-picker-list]').getByRole('button',{name:/^Ray of the Ancients/}).first().click();const hits=panel.getByLabel('Times caster took damage',{exact:true});
 if(!await hits.isVisible()){await panel.locator('[data-forecast-pick="target"]:visible').first().click();await picker.locator('[data-damage-picker-list]').getByRole('button',{name:/^Custom target/}).first().click();}
 for(const [n,m] of [[0,0],[5,50],[10,100]]){await hits.fill(String(n));a.match(await panel.locator('[data-damage-state-summary]').innerText(),new RegExp('Modifier from entered state: \\+'+m+' points'));}
 await click(panel,'Back to Party Formation');await panel.locator('.formation-grid').waitFor();a.deepEqual(await snapshot(),current);
}
}await open();await f.fill('0');await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();const off=await snapshot();const expected={...initial.base};if(old){expected.strength=expected.strength.filter(x=>x!==old);if(!expected.strength.length)delete expected.strength;}a.deepEqual({...off.raw,iname:initial.base.iname},expected);
if(old){await open();await f.fill(String(old.val1));await amount.fill(String(old.rate1));await click(d,'Save to TEST');await p.reload();await ready();a.deepEqual({...((await snapshot()).raw),iname:initial.base.iname},initial.base);}
a.deepEqual(errors,[]);a.deepEqual(aborted,[]);console.log('PASS',name,'native damage-taken ramp, unrelated strength, live card, reload, Formation, removal');await p.close();
}
console.log(process.env.WB_HIT_RAMP_CANDIDATE?'PASS candidate editor (served Formation not tested)':'PASS direct native hit-taken ramp action editor; actual Calculator forecast 0/5/10 hits.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

