const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench?unit=UN_FF7_P_AERT';
const cases=[['SK_FF7_AERT_M_1','action',1,1],['SK_FF7_AERT_R_1','reaction',4,2],['SK_FF7_AERT_P_1','support',3,3]];
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const [id,label,slot,type] of cases){
 const p=await b.newPage({viewport:{width:label==='support'?390:1440,height:1000}});p.setDefaultTimeout(12000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route(/review-zip|download/i,r=>r.abort());if(process.env.WB_TYPED_CANDIDATE)await p.route('http://127.0.0.1:4200/_offline/wotv-record-workbench/app.js',r=>r.fulfill({path:process.env.WB_TYPED_CANDIDATE,contentType:'application/javascript'}));const r=await p.goto(root),raw=()=>p.evaluate(()=>testTargetState());
 await p.locator('.unit-dossier-editor').waitFor();
 const open=async()=>{
  const desk=p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true});await desk.click();
  await p.getByRole('searchbox',{name:'Find a record'}).fill(id);
  await p.locator('[data-record-desk-key="Skill:'+id+'"]').click();
 };
 const source=()=>p.evaluate(id=>structuredClone(data.records['Skill:'+id].raw),id),native=await source();
 a.deepEqual([native.slot,native.type],[slot,type]);const prior=await raw();
 const edit=()=>p.getByRole('button',{name:'Copy, customize, and assign',exact:true});
 const snapshot=()=>p.evaluate(id=>{
   const u=unit,k='UnitAbilityBoard:'+u.id,s=data.records[k].raw,v=variants[u.id],boardCopy=copies[v.kit[k]],p=materializeFullFork(u),board=p['UnitAbilityBoard:'+boardCopy.iname];
   const changed=board.panels.flatMap((x,i)=>x.value===s.panels[i].value?[]:[{panel:x.panel_id,original:s.panels[i].value,after:x.value}]);
   const own=p['Skill:'+changed[0]?.after];
   return {changed,own,nativeAssignments:s.panels.filter(x=>x.value===id).map(x=>x.panel_id),remaining:board.panels.filter(x=>x.value===id).map(x=>x.panel_id)};
 },id);
 const assign=async()=>{
  await edit().click();
  const modal=p.getByRole('dialog'), picker=modal.getByLabel('Replace TEST slot'),option=picker.locator('option[data-panel-id]').first();
  a.equal(await modal.locator('input[type=number]').evaluateAll(xs=>xs.every(x=>x.checkValidity()&&x.value!=='')),true);const panel=Number(await option.getAttribute('data-panel-id'));
  const typed=await p.evaluate(panel=>{const b=data.records['UnitAbilityBoard:'+unit.id];const x=skillSetBoardRows(b).find(x=>x.slot.node.panel_id===panel);return [x.slot.slot,x.slot.type];},panel);
  a.deepEqual(typed,[slot,type]);await picker.selectOption(await option.getAttribute('value'));
  await modal.getByRole('button',{name:'Save copy and assign',exact:true}).click();
  if(await modal.isVisible())throw Error(await modal.getByRole('status').innerText());
  const got=await snapshot();
  a.equal(got.changed.length,1);a.equal(got.changed[0].panel,panel);a.notEqual(got.changed[0].original,id);
  a.deepEqual(got.nativeAssignments,got.remaining);a.deepEqual([got.own.slot,got.own.type],[slot,type]);a.deepEqual(await source(),native);
  return got;
 };
 await open();await assign();await p.locator('#reviewTab').click();await p.locator('#undoDraft').click();a.equal(await raw(),prior);
 await p.locator('#kitTab').click();await open();const active=await assign();await p.reload();await p.locator('.unit-dossier-editor').waitFor();a.deepEqual(await snapshot(),active);a.deepEqual(errors,[]);
 console.log(r.headers()['x-workshop-local-revision'],label,'only exact slot changed, source donor and siblings preserved, Undo and reload passed');await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
