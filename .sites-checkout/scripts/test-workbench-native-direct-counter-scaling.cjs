const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const cases=[
 ['UN_FF7_P_CLUD','SK_FF7_EC_CLUD_C_02B','Cross-Slash+','actions',50,0,10,80,'Caster action count','ramp'],
 ['UN_FF7_P_CLUD','SK_FF7_CLUD_S_3',"Infinity's End",'enemyHits',71,0,5,25,'Times enemy took damage','ramp'],
 ['UN_FF7_P_AERT','SK_FF7_EC_AERT_C_01B','Ray of the Ancients','debuffs',78,40,6,10,'Enemy debuffs at damage time','per'],
 ['UN_NIER_P_N2TA','SK_NIER_N2TA_S_4','Self-Destruct','koAllies',1,0,4,60,"KO'd allies",'ramp']
];
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const [uid,id,name,family,type,formula,cap,bonus,label,op] of cases){
const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});const errs=[],bad=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/review-zip|download/i,r=>{bad.push(r.request().url());return r.abort()});p.setDefaultTimeout(15000);
const staged=process.env.WB_COUNTER_CANDIDATE;if(staged){await p.route(root+'/app.js',r=>r.fulfill({path:path.join(staged,'app.js'),contentType:'application/javascript'}));await p.route(root+'/data',async r=>{const res=await r.fetch();await r.fulfill({json:{...(await res.json()),nativeDirectCounterScaling:JSON.parse(fs.readFileSync(path.join(staged,'meta.json')))}})});}
await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data?.records&&unit?.id===id,uid).catch(async e=>{console.log(await p.locator('#source').innerText());throw e});await ready();await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable direct conditional scaling '+family);await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'});
const open=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await nav.getByRole('button',{name:/^Active Abilities/}).click();const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();await card.waitFor();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await click(card,'Edit ability');await click(d,'Settings');return card;};
const snap=()=>p.evaluate(({id,type,formula})=>{const k='Skill:'+id,r=data.records[k],copy=copies[variants[unit.id]?.kit[k]]||Object.values(copies).find(c=>c.unit===unit.id&&c.source===k&&c.externalSkillFor?.panel),m=materializeFullFork(unit);return {base:r.raw,raw:copy?m['Skill:'+copy.iname]:r.raw,holds:inspectLocalPackReadiness(unit,Object.entries(draft),Object.entries(copies)),draft:structuredClone(draft)};},{id,type,formula});
const f=d.locator('input[data-path=\'["$nativeCounter_'+family+'_cap"]\']'),v=d.locator('input[data-path=\'["$nativeCounter_'+family+'_bonus"]\']');
const initial=await snap(),prior=initial.base.strength?.find(x=>x.type===type&&x.formula===formula&&x.dst===0&&x.calc===0);
await open();a.equal(await f.inputValue(),String(prior?.val1??0));a.match(await f.getAttribute('title'),/Native Skill witnesses:/);if(family==='debuffs')a.equal(await d.locator('input[data-path=\'["$nativeCounter_actions_cap"]\']').count(),0);
const max=Number(await f.getAttribute('max'));await f.fill(String(max+1));await click(d,'Save to TEST');a.equal(await d.isVisible(),true);await click(d,'Cancel');a.deepEqual(await snap(),initial);
await open();await f.fill(String(cap));await v.fill(String(bonus));await v.blur();console.log(name,'pending',await d.locator('[data-automatic-ability-description]').innerText());
a.match(await d.locator('[data-automatic-ability-description]').innerText(),new RegExp('up to '+cap,'i'));
await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();const current=await snap();
const ramp={type,formula,dst:0,calc:0,val1:cap,rate1:bonus,...(family==='koAllies'?{rate2:0}:{})},rows=[...(initial.base.strength||[])];if(prior)rows[rows.indexOf(prior)]=ramp;else rows.push(ramp);
a.deepEqual({...current.raw,iname:initial.base.iname},{...initial.base,strength:rows});a.deepEqual(current.base,initial.base);a.match(current.holds.join(' '),/Native conditional damage scaling is local TEST only/);
const card=await open();a.equal(await f.inputValue(),String(cap));a.equal(await v.inputValue(),String(bonus));await click(d,'Cancel');a.match(await card.innerText(),family==='debuffs'?/Enemy debuffs: \+10 per/:/up to \+/);
if(!staged){
 const req=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().method()==='POST');await click(p,'Formation View');const resp=await req;a.equal(resp.status(),200,await resp.text());
 const payload=resp.request().postDataJSON().privateFormation,entry=payload.kitEditorGraph?.active.find(x=>x.original===id)||payload.actions.find(x=>x.key==='Skill:'+id);a(entry);a.deepEqual((entry.raw||entry.next).strength,rows);
 const panel=p.locator('#workbenchFormationPanel'),sent=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().postDataJSON()?.privateFormation?.surface==='workbench-calculator');await click(panel,'Open TEST Calculator');const res=await sent;a.equal(res.status(),200,await res.text());
 const forecast=await res.json(),move=forecast.inputs.attackers[0].moves.find(x=>x.id===current.raw.iname);a(move,name+' missing Calculator move');const rule=move.damageState.rules.find(x=>x.label.replace(/\u2019/g,"'")===label);a(rule);a.equal(rule.max,cap);a.equal(rule.op,op);a.equal(rule.value,bonus);
 if(family==='debuffs'){const picker=panel.locator('#damage-picker');await panel.locator('[data-forecast-pick="ability"]:visible').first().click();await picker.locator('[data-damage-picker-list]').getByRole('button',{name:/^Ray of the Ancients/}).first().click();const input=panel.getByLabel(label,{exact:true});if(!await input.isVisible()){await panel.locator('[data-forecast-pick="target"]:visible').first().click();await picker.locator('[data-damage-picker-list]').getByRole('button',{name:/^Custom target/}).first().click();}for(const [n,m] of [[0,0],[3,30],[6,60]]){await input.fill(String(n));a.match(await panel.locator('[data-damage-state-summary]').innerText(),new RegExp('Modifier from entered state: \\+'+m+' points'));}}
 await click(panel,'Back to Party Formation');await panel.locator('.formation-grid').waitFor();a.deepEqual(await snap(),current);
}
await open();await f.fill('0');await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();const off=await snap(),expected={...initial.base};if(prior){expected.strength=expected.strength.filter(x=>x!==prior);if(!expected.strength.length)delete expected.strength;}a.deepEqual({...off.raw,iname:initial.base.iname},expected);
if(prior){await open();await f.fill(String(prior.val1));await v.fill(String(prior.rate1));await click(d,'Save to TEST');await p.reload();await ready();a.deepEqual({...((await snap()).raw),iname:initial.base.iname},initial.base);}
a.deepEqual(errs,[]);a.deepEqual(bad,[]);console.log('PASS',name,family,'exact native field, pending English, save/reload/removal/restore'+(staged?' candidate':' actual Formation and Calculator'));await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

