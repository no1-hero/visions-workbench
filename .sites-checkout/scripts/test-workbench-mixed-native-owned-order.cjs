const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',active='SK_FF7_EC_AERT_C_01B',gear='SK_CLT_FF7_AERT_1',donor='BUFF_MA_LW_ZIZA_3_S';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:false});p.setDefaultTimeout(10000);const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
const resp=await p.goto(root+'?unit='+uid),ready=()=>p.waitForFunction(id=>typeof unit!=='undefined'&&unit?.id===id&&data?.records,uid);await ready();
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable mixed native and owned ordering');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
const d=p.locator('dialog[open]').last(),tabs=p.getByRole('group',{name:'Unit dossier categories'});
const open=async id=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');let c;
 if(id===gear){await click(tabs,'Equipment');c=p.locator('[data-gear-ability="'+gear+'"]').first();}
 else{await tabs.getByRole('button',{name:/^Active Abilities/}).click();c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();}
 await click(c,'Edit ability');await click(d,'Effects');
};
const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();};
const read=id=>p.evaluate(id=>{const key='Skill:'+id,base=data.records[key].raw,c=copies[variants[unit.id]?.kit[key]],m=materializeFullFork(unit);return {base,raw:c?m['Skill:'+c.iname]:base,owned:(c?.attachments||[]).map(l=>{const x=copies[l.to];return {token:'a:'+l.to,id:x.iname,raw:m['Buff:'+x.iname],companion:m['BuffCustomCondition:'+x.iname]};}),plan:c?.mixedEffectOrder||null};},id);
const attach=async()=>{await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add target effect');await d.getByRole('searchbox',{name:'Search templates'}).fill(donor);const row=d.locator('[data-catalog-record="'+donor+'"]');await click(row,'Use in TEST');await click(row.getByRole('group',{name:'Assign copied effect'}),'Ability targets');};
const lane=d.locator('[data-mixed-effect-lane="t_buffs"]');
for(const id of [active,gear]){
 const base=await read(id);await open(id);await attach();await save();const added=await read(id);a.equal(added.owned.length,1);let own=added.owned[0];a.ok(own.companion);a.deepEqual(added.raw.t_buffs,[...base.raw.t_buffs,own.id]);
 await open(id);const row=lane.locator('[data-mixed-effect-token="'+own.token+'"]');await click(row,'Move up');if(base.raw.t_buffs.length>1)await click(row,'Move up');a.deepEqual(await read(id),added);await click(d,'Cancel');a.deepEqual(await read(id),added);
 await open(id);await click(row,'Move up');if(base.raw.t_buffs.length>1)await click(row,'Move up');await save();const changed=await read(id);a.deepEqual(changed.raw.t_buffs,[own.id,...base.raw.t_buffs]);a.deepEqual(changed.owned,added.owned);a.deepEqual(changed.base,base.base);a.equal(changed.plan.t_buffs[0],own.token);
 await open(id);a.equal(await lane.locator('[data-mixed-effect-token]').first().getAttribute('data-mixed-effect-token'),own.token);
 if(id===active){
 const native=d.locator('[data-effect-record="Buff:BUFF_FF7_EC_AERT_C_01B"] [data-effect-value="rate"]');
 a.equal(await native.inputValue(),'25');await native.fill('30');await save();
 const verified=await p.evaluate(id=>{const k='Skill:'+id,c=copies[variants[unit.id].kit[k]],m=materializeFullFork(unit),ra=m['Skill:'+c.iname],id2=ra.t_buffs[2];return {first:ra.t_buffs[0],second:ra.t_buffs[1],last:id2,rate:m['Buff:'+id2]?.rate,original:data.records['Buff:BUFF_FF7_EC_AERT_C_01B'].raw.rate};},id);
 a.equal(verified.first,own.id);a.equal(verified.second,base.raw.t_buffs[0]);a.notEqual(verified.last,base.raw.t_buffs[1]);a.equal(verified.rate,30);a.equal(verified.original,25);
 await p.locator('#reviewTab').click();const proposal=p.locator('.review-row').filter({hasText:/Immobilize|Application rate/i}).filter({hasText:/25/}).filter({hasText:/30/});await proposal.getByRole('button',{name:/Discard proposal/}).click();await p.reload();await ready();a.deepEqual((await read(id)).raw.t_buffs,[own.id,...base.raw.t_buffs]);await open(id);
 console.log('PASS native slot private edit after mixed move and exact discard');
 }
 // Exact effect value on the moved copied row can still update the private record.
 const rate=d.locator('[data-effect-record="'+('Buff:'+donor)+'"] [data-effect-value="turn"]');
 if(await rate.count()===1&&await rate.isEnabled()){const initial=Number(await rate.inputValue());const max=Number(await rate.getAttribute('max'));if(Number.isFinite(max)&&max>initial){await rate.fill(String(initial+1));await save();const edited=await read(id);a.equal(edited.raw.t_buffs[0],own.id);a.equal(edited.owned[0].raw.turn,initial+1);await open(id);}}
 await click(d,'Cancel');
 // Review shows exact order, discard only ordering and Undo then reload.
 await p.locator('#reviewTab').click();const order=p.locator('[data-effect-order="t_buffs"]').filter({hasText:new RegExp(id===gear?"Flowers' Protection":"Ray of the Ancients")});await order.waitFor();
 await click(order,'Discard mixed order');a.deepEqual((await read(id)).raw.t_buffs,[...base.raw.t_buffs,own.id]);await p.getByRole('button',{name:'Undo last draft edit',exact:true}).click();await p.reload();await ready();a.deepEqual((await read(id)).raw.t_buffs,[own.id,...base.raw.t_buffs]);
if(id===active){
 const seed=await p.evaluate(()=>({key:storeKey,value:localStorage.getItem(storeKey)}));
 for(const kind of ['duplicate','wrongLane','missing']){
 await p.evaluate(({seed,kind,id})=>{const state=JSON.parse(seed.value),key=state.variants[unit.id].kit['Skill:'+id],plan=state.copies[key].mixedEffectOrder.t_buffs;if(kind==='duplicate')plan[1]=plan[0];if(kind==='wrongLane')plan[0]='a:copy:999999';if(kind==='missing')plan.pop();localStorage.setItem(seed.key,JSON.stringify(state));},{seed,kind,id});await p.reload();await ready();
 const held=await p.evaluate(id=>reviewLoadIssues.some(x=>x.kind==='effectOrder'&&x.key===variants[unit.id].kit['Skill:'+id]),id);a.equal(held,true);a.deepEqual((await read(id)).raw.t_buffs,[...base.raw.t_buffs,own.id]);
 }
 await p.evaluate(seed=>localStorage.setItem(seed.key,seed.value),seed);await p.reload();await ready();a.deepEqual((await read(id)).raw.t_buffs,[own.id,...base.raw.t_buffs]);console.log('PASS duplicate, wrong-lane and incomplete saved permutation rejected in disposable draft');
 }
 console.log('PASS exact mixed order, Cancel, Save, reload and Review Undo',id);
}
// Both mixed paths still exist, then isolate removal of one. Formation projection must carry exact unit order.
const ordered=await read(active),other=await read(gear);
const snapshot=await p.evaluate(async id=>{const s=await buildKitEditorFormationSnapshot(unit);return s.kitEditorGraph.active.find(x=>x.original===id)?.raw.t_buffs;},active);a.deepEqual(snapshot,ordered.raw.t_buffs);
{const request=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().method()==='POST');await click(p,'Formation View');const response=await request;a.equal(response.status(),200,await response.text());a.deepEqual(response.request().postDataJSON().privateFormation.kitEditorGraph.active.find(x=>x.original===active).raw.t_buffs,ordered.raw.t_buffs);}
await open(active);await d.getByRole('button',{name:/^Remove attached effect:/}).click();await save();const removed=await read(active);a.deepEqual(removed.raw.t_buffs,removed.base.t_buffs);a.equal(removed.plan,null);a.equal(removed.owned.length,0);a.deepEqual(await read(gear),other);
await open(gear);await d.getByRole('button',{name:/^Remove attached effect:/}).click();await save();a.deepEqual((await read(gear)).raw.t_buffs,(await read(gear)).base.t_buffs);
a.deepEqual(errs,[]);console.log('PASS',process.argv[2]?'candidate':resp.headers()['x-workshop-local-revision'],'mixed native/copy order exact on real unit/equipment, named draft and graph, removal preserves sibling');
}finally{await b.close()}})().then(runSelf).catch(e=>{console.error(e);process.exitCode=1});
async function runSelf(){
const {chromium}=require('playwright'),a=require('node:assert/strict'); const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_SPRT',id='SK_FF7_SPRT_M_1',donor='BUFF_MA_LW_ZIZA_3_S';const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();return (async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:false});p.setDefaultTimeout(10000);await p.route(/review-zip|download/i,r=>r.abort()); if(process.argv[2])await p.route(root+'/app.js',route=>route.fulfill({path:process.argv[2],contentType:'application/javascript'})); await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(id=>typeof unit!=='undefined'&&unit?.id===id&&data?.records,uid);await ready();await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable Self mixed order');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();const d=p.locator('dialog[open]').last(),tabs=p.getByRole('group',{name:'Unit dossier categories'});const open=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await tabs.getByRole('button',{name:/^Active Abilities/}).click();const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();await click(c,'Edit ability');await click(d,'Effects');};const read=()=>p.evaluate(id=>{const k='Skill:'+id,r=data.records[k].raw,c=copies[variants[unit.id]?.kit[k]],m=materializeFullFork(unit);return {r,raw:c?m['Skill:'+c.iname]:r,plan:c?.mixedEffectOrder||null,own:(c?.attachments||[]).map(l=>copies[l.to].iname)}},id);const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.innerText());await p.reload();await ready()};const base=await read();await open();await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add self effect');await d.getByRole('searchbox',{name:'Search templates'}).fill(donor);const row=d.locator('[data-catalog-record="'+donor+'"]');await click(row,'Use in TEST');await click(row.getByRole('group',{name:'Assign copied effect'}),'Caster');await save();const attached=await read();a.deepEqual(attached.raw.s_buffs,[...base.raw.s_buffs,...attached.own]);await open();const own=d.locator('[data-mixed-effect-lane="s_buffs"] [data-mixed-effect-token^="a:"]');await click(own,'Move up');await save();const mixed=await read();a.deepEqual(mixed.raw.s_buffs,[...attached.own,...base.raw.s_buffs]);a.deepEqual(mixed.raw.t_buffs,base.raw.t_buffs);a.deepEqual(mixed.r,base.r);await open();await d.getByRole('button',{name:/^Remove attached effect:/}).click();await save();const removed=await read();a.deepEqual(removed.raw.s_buffs,base.raw.s_buffs);a.equal(removed.plan,null);console.log('PASS native Self and owned effect on Hell’s Gate, save/reload/remove, target untouched');}finally{await b.close()}})();
}
