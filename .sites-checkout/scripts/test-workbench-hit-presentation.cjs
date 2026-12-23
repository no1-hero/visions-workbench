const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',click=(h,name)=>h.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1500,height:960},acceptDownloads:false});p.setDefaultTimeout(7000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const response=await p.goto(root+'?unit=UN_FF7_P_AERT'),ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable master editor QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),tabs=p.getByRole('group',{name:'Unit dossier categories'});
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready()};
 await p.locator('#kitTab').click();
const active='SK_FF7_EC_AERT_C_01B',openUnit=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await tabs.getByRole('button',{name:/^Active Abilities/}).click();
 const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+active+'"]').first();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await click(card,'Edit ability');await click(d,'Effects');};
const hit=d.locator('select[data-path=\'["hit"]\']'),crit=d.locator('select[data-path=\'["crt_hit"]\']');
const name='Boundary Ray',text='Disposable wording for the edited action.';
const read=()=>p.evaluate(async id=>{
 const graph=(await buildKitEditorFormationSnapshot(unit)).kitEditorGraph;
 const item=graph.active.find(x=>x.original===id);
 return {name:item.name,wording:item.wording,row:item.raw,source:data.records['Skill:'+id].raw};
},active);
await openUnit();await click(d,'Settings');
await hit.selectOption('100');await crit.selectOption('999');
const preview=d.locator('[data-automatic-ability-description]');
a.match(await preview.innerText(),/guaranteed hit/i);a.match(await preview.innerText(),/guaranteed critical hit/i);
await click(d,'Text');await d.locator('[data-path*=SkillName]').fill(name);await d.locator('[data-test-ability-description]').fill(text);
await save();const saved=await read();a.equal(saved.name,name);a.equal(saved.wording,text);
a.equal(saved.row.hit,100);a.equal(saved.row.crt_hit,999);a.equal(saved.source.hit,undefined);
if(!process.argv[2]){
 const results=await p.evaluate(async id=>{
 const snap=await buildPrivateFormationSnapshot(unit);
 const action=snap.actions.find(x=>x.key==='Skill:'+id);
 async function send(){const r=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({privateFormation:{...snap,search:'',surface:'workbench-component'}})});return [r.status,r.ok?'':(await r.text()).slice(0,120)]}
 const valid=await send();action.next.hit=999;const bad=await send();return [valid,bad];},active);
 a.equal(results[0][0],200,results[0][1]);a.equal(results[1][0],400);
}
await openUnit();a.equal(await hit.inputValue(),'100');await hit.selectOption('30');await crit.selectOption('35');await save();
const offset=await read();a.equal(offset.row.hit,30);a.equal(offset.row.crt_hit,35);
await openUnit();await hit.selectOption('0');await crit.selectOption('0');await save();
const back=await read();a.ok(!Object.hasOwn(back.row,'hit')&&!Object.hasOwn(back.row,'crt_hit'));a.equal(back.name,name);
a.deepEqual({...back.row,iname:back.source.iname},back.source);
console.log('Hit and critical controls, authored text and exact field restoration');
a.deepEqual(errors,[]);console.log('PASS',process.argv[2]?'candidate':response.headers()['x-workshop-local-revision']);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
