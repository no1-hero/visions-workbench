const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench', id=process.env.CASE_ID||'SK_FF7_EC_AERT_C_01B', owner='Skill:'+id, uid=process.env.CASE_UNIT||'UN_FF7_P_AERT', lane=process.env.CASE_LANE||'t_buffs';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1440,height:925},acceptDownloads:false});p.setDefaultTimeout(14000);
 const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 await p.goto(root+'?unit='+uid);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable shared effect isolation check');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const d=p.locator('dialog[open]').last(), group=p.getByRole('group',{name:'Unit dossier categories'});
 const open=async()=>{await group.getByRole('button',{name:/^Active Abilities/}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   await click(c,'Edit ability');await click(d,'Effects');};
 await p.locator('.unit-dossier-editor').waitFor();
 const fixture=await p.evaluate(({owner,lane})=>{
   const g=forkGraph(unit), edge=g.get(owner).edges.find(e=>e.path[0]===lane&&e.path[1]===0);
   const owners=[...g].filter(([k,node])=>k.startsWith('Skill:')&&node.edges.some(e=>e.target===edge.target)).map(([k])=>k);
   const buff=data.records[edge.target];const f=buff.fields.find(f=>f.path.length===1&&/^val[1-8]1?$/.test(f.path[0])&&Number.isFinite(f.min)&&Number.isFinite(f.max)&&f.min<f.max);
   return {source:edge.target,owners,field:f.path[0],before:f.before,after:f.before===f.max?f.before-1:f.before+1, min:f.min, max:f.max};
 },{owner,lane});
 a.ok(fixture.owners.length>1,JSON.stringify(fixture));console.log('Shared source and exact linked abilities',fixture);
 const snapshot=()=>p.evaluate(()=>testTargetState());
 await open();
 const card=d.locator('[data-effect-record="'+fixture.source+'"]');
 a.match(await card.innerText(),/Shared source/);
 const input=card.locator('[data-effect-value="'+fixture.field+'"]');
 a.equal(await input.inputValue(),String(fixture.before));
 const pre=await snapshot();
 const stored=await p.evaluate(()=>localStorage.getItem(storeKey));
 await input.fill(String(fixture.max+1));await click(d,'Save to TEST');a.equal(await snapshot(),pre);
 await input.fill(String(fixture.after));await click(d,'Cancel');a.equal(await snapshot(),pre);
 await open();
 // Fail only this disposable pack write, after the private copy has been staged.
 await input.fill(String(fixture.after));
 await p.evaluate(()=>{const put=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
   if(k===storeKey){Storage.prototype.setItem=put;throw new DOMException('test','QuotaExceededError')}
   return put.call(this,k,v);
 }});
 await click(d,'Save to TEST');a.equal(await snapshot(),pre);
 a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),stored);
 await click(d,'Cancel');await open();
 const direct=card.locator(':scope > strong button').filter({hasText:new RegExp('^[+]?'+fixture.before+'$')});
 if(await direct.count()){
   await direct.first().click();
   await card.locator(':scope > strong input').fill(String(fixture.after));
 }else await input.fill(String(fixture.after));
 a.equal(await input.inputValue(),String(fixture.after));
 await click(d,'Save to TEST');
 if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
 const checked=()=>p.evaluate(({owner,fixture,lane})=>{
   const v=variants[unit.id],result=materializeFullFork(unit),target=result['Skill:'+copies[v.kit[owner]].iname],id=target[lane][0];
   const key=Object.keys(copies).find(k=>copies[k].iname===id);
   const other=fixture.owners.filter(x=>x!==owner).map(x=>{
      const mat=v.kit[x]&&result['Skill:'+copies[v.kit[x]].iname];
      return [...(mat?.s_buffs||data.records[x].raw.s_buffs||[]),...(mat?.t_buffs||data.records[x].raw.t_buffs||[])];
   });
   return {id,key,edited:result['Buff:'+id][fixture.field],native:data.records[fixture.source].raw[fixture.field],other,original:data.records[fixture.source].id,slot:copies[key].effectSlotFor,unitWide:v.kit[fixture.source]||null,count:Object.values(copies).filter(c=>c.effectSlotFor?.owner===owner&&c.source===fixture.source).length};
 },{owner,fixture,lane});
 const first=await checked();
 a.notEqual(first.id,first.original);a.equal(first.edited,fixture.after);a.equal(first.native,fixture.before);
 a.ok(first.other.every(ids=>ids.includes(first.original)&&!ids.includes(first.id)));
 a.deepEqual(first.slot,{owner,path:[lane,0]});a.equal(first.count,1);a.equal(first.unitWide,null);
 await p.locator('#reviewTab').click();
 const review=p.locator('#review');
 a.ok((await review.textContent()).includes(first.id));
 a.equal(await review.locator('.test-link-check[data-issues]:not([data-issues="0"])').count(),0);
 await p.reload();await p.locator('#kitTab').click();await open();a.equal(await input.inputValue(),String(fixture.after));a.deepEqual(await checked(),first);
 const again=fixture.after===fixture.max?fixture.before-1:fixture.after+1;
 a.ok(again>=fixture.min&&again<=fixture.max&&again!==fixture.before);
 await input.fill(String(again));await click(d,'Save to TEST');
 if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
 const second=await checked();a.deepEqual(second,{...first,edited:again});
 await p.reload();await open();a.equal(await input.inputValue(),String(again));
 await click(d,'Cancel');
 const snap=await p.evaluate(()=>buildPrivateFormationSnapshot(unit));
 const action=snap.actions.find(x=>x.key===owner);a.equal(action.next[lane][0],first.id);
 a.equal(action.buffs[first.id].row[fixture.field],again);
 p.on('response',async r=>{if(r.url().endsWith('/unit-builder/import')&&!r.ok())console.log((await r.text()).slice(0,220))});
 await p.getByText('Formation View',{exact:true}).first().click();
 await p.locator('[data-workbench-formation-mount] [data-party-form]').waitFor({state:'attached'});
 a.deepEqual(exports,[]);a.deepEqual(errors,[]);
 console.log('PASS: invalid and cancel keep state unchanged; selected shared Buff is isolated per slot; other linked abilities retain original; save, reload and repeat reuse the exact copy.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

