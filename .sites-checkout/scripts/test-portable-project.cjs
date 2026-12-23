const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
async function fresh(){
 const p=await b.newPage({viewport:{width:1440,height:950}});p.setDefaultTimeout(6500);
 p.on('pageerror',e=>console.error(e.message));
 if(!process.env.WBTEST_LIVE)await p.route(root+'/app.js',async route=>{
 const response=await route.fetch(),js=await response.text(),i=js.indexOf('const $=selector=>document.querySelector(selector), root=');
 a.ok(i>0);await route.fulfill({response,body:js.slice(0,i)+fs.readFileSync(__dirname+'/wotv-tactician-workbench-client.js','utf8')});
 });
 await p.goto(root+'?unit='+uid);await p.waitForFunction(()=>typeof unit!=='undefined'&&unit?.id);return p;
}
try{
 let p=await fresh();
 const firstDelta=await p.evaluate(()=>{
 const src='Skill:SK_LW_TIM_M_3',original=testTargetState(),k=bindNativePanel(unit,src,nativePanelChoices(unit,src)[0]);
 if(!stage(k,['cost_ap'],16,false))throw Error('Comet');pushTestUndo(original);const cometDelta=canonicalProject(wholeEditPack({title:"QA",author:"QA",notes:"QA"}));
 const before=testTargetState();
 for(const key of forkGraph(unit).keys()){
 const f=data.records[key].fields.find(f=>f.path[0]==='$trigger');
 const v=f?.choices.find(c=>c.value!==f.before&&JSON.parse(c.value).companion);
 if(!v)continue;
 const t=ensureTestTarget(unit,key);
 if(t&&stage(t,f.path,v.value,false)&&copies[t].conditionPair&&materializeFullFork(unit)){
 pushTestUndo(before);persist();return cometDelta;}
 restoreTestTargetState(before);
 }
 throw Error('No condition');
 });

 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Equipment',exact:true}).click();
 const card=p.locator('[data-gear-ability="SK_CLT_FF7_AERT_1"]');
 await card.getByRole('button',{name:'Edit ability',exact:true}).click();
 const dlg=p.getByRole('dialog');
 await dlg.locator('input[data-path*=cost_mp]').fill('25');
 await dlg.getByRole('button',{name:'Save to TEST',exact:true}).click();
 await dlg.waitFor({state:'hidden'});
 const snapshot=()=>p.evaluate(()=>canonicalProject(portableProject()));
 const exportDelta=()=>p.evaluate(()=>{try{return canonicalProject(wholeEditPack({title:'QA',author:'QA',notes:'QA'}))}catch(e){return 'Held '+e.message}});
 const delta=await exportDelta();console.log('adapter',delta.slice(0,200));
 const expected=await snapshot(),obj=JSON.parse(expected);
 console.log(Object.keys(obj.records),obj.undo.length);
 a.equal(obj.records['Skill:SK_LW_TIM_M_31'].cost_ap,16);
 a.ok(Object.keys(obj.records).some(x=>x.startsWith('BuffCustomCondition:')));
 a.ok(Object.entries(obj.records).some(([k,v])=>k.startsWith('Skill:SK_CLT_FF7_AERT_1')&&v.cost_mp===25));
 const pending=p.waitForEvent('download');await p.getByRole('button',{name:'Save project',exact:true}).click();
 const buffer=fs.readFileSync(await (await pending).path());a.equal(buffer.toString(),expected);
 await p.context().close();p=await fresh();
 const upload=buffer=>p.getByLabel('Workbench project',{exact:true}).setInputFiles({name:'test.json',mimeType:'application/json',buffer});
 for(const [label,mutate] of [['baseline differs',x=>Object.values(x.state.draft).find(d=>d.path[0]==='cost_ap').before++],['missing typed row',x=>delete x.records[Object.keys(x.records).find(k=>k.startsWith('BuffCustomCondition:'))]]]){
 const bad=structuredClone(obj);mutate(bad);await upload(Buffer.from(JSON.stringify(bad)));
 await p.getByText(label,{exact:false}).first().waitFor();a.equal(await p.evaluate(()=>activeEditPack),null);
 }
 await upload(buffer);await p.waitForURL(/pack=/);await p.waitForFunction(()=>typeof unit!=='undefined'&&unit?.id);
 a.ok(await snapshot()===expected,'reopened exact project');a.equal(await exportDelta(),delta);a.equal(obj.undo.length,3);
 await p.reload();await p.waitForFunction(()=>typeof unit!=='undefined'&&unit?.id);
 a.ok(await snapshot()===expected,'reload');
 await p.locator('#undoDraft').click();a.notEqual(await snapshot()===expected,true);
 const paired=JSON.parse(await exportDelta()),buff=paired.new_rows.find(r=>r.table==='Buff'),condition=paired.new_rows.find(r=>r.table==='BuffCustomCondition');
 a.equal(buff.copy_of,'BUFF_MA_LW_SAKR_3_3');a.equal(condition.copy_of,buff.copy_of);a.equal(buff.iname,condition.iname);a.equal(buff.val1,100);
 const response=await p.request.post(root+'/review-zip',{headers:{origin:'http://127.0.0.1:4200','x-workbench-export':'validate'},data:{revision:obj.revision,pack:paired},timeout:60000});
 if(!response.ok())throw Error((await response.text()).slice(0,600));
 const unpack=require('node:child_process').spawnSync('python',['-c','import sys,zipfile,io;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));sys.stdout.buffer.write(z.read("edit-pack.json"))'],{input:await response.body(),windowsHide:true});
 a.deepEqual(JSON.parse(unpack.stdout).new_rows,paired.new_rows);console.log('PASS companion ZIP',buff,condition);
 await p.locator('#undoDraft').click();
 const comet=await exportDelta();a.ok(comet===firstDelta,'exact Comet adapter delta');
 const rows=JSON.parse(comet).new_rows;
 a.equal(rows.length,3);
 a.deepEqual(rows.find(x=>x.table==='Skill'),{table:'Skill',copy_of:'SK_LW_TIM_M_3',iname:'SK_LW_TIM_M_31',cost_ap:16});
 const validation=await p.evaluate(async pack=>{
 const res=await fetch('/_offline/wotv-record-workbench/review-zip',{method:'POST',headers:{'content-type':'application/json','x-workbench-export':'validate'},body:JSON.stringify({revision:data.revision,pack})});
 return [res.status,Array.from(new Uint8Array(await res.arrayBuffer()))];
 },JSON.parse(comet));a.equal(validation[0],200);
 const zip=require('node:child_process').spawnSync('python',['-c','import sys,zipfile,io;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.namelist()==["edit-pack.json"];sys.stdout.buffer.write(z.read("edit-pack.json"))'],{input:Buffer.from(validation[1]),windowsHide:true});
 a.equal(zip.status,0,String(zip.stderr));const packed=JSON.parse(zip.stdout);
 a.deepEqual(packed.new_rows,rows);a.deepEqual(packed.changes,[]);a.deepEqual(packed.text,[]);
 console.log('Comet ZIP exact rows passed');
 await p.locator('#redoDraft').click();await p.locator('#redoDraft').click();a.ok(await snapshot()===expected,'redo');
 console.log('PASS exact portable project, stale and missing row diagnostics, undo/redo');
}finally{await b.close()}})();
