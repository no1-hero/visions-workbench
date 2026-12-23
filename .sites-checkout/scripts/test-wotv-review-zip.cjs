const {chromium,request}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200',wb=root+'/_offline/wotv-record-workbench';
const zip=wb+'/review-zip',revision='bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17';
const readZip=`import pathlib,sys,zipfile,json
with zipfile.ZipFile(sys.argv[1],'r') as z:
 assert z.namelist()==['edit-pack.json']
 assert z.testzip() is None
 print(json.dumps(json.loads(z.read('edit-pack.json'))))`;
const run=(filename)=>{
 const r=spawnSync(process.env.SystemRoot+'/py.exe',['-3.12','-c',readZip,filename],{encoding:'utf8',windowsHide:true});
 assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
};
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const ctx=await request.newContext({baseURL:root});
 const snapshot=await(await ctx.get(wb+'/data')).text(),pristine=JSON.parse(snapshot);
 const rejection=await Promise.all([
  ctx.get(zip),ctx.post(zip,{headers:{Origin:'https://example.invalid','x-workbench-export':'validate'},data:{revision,pack:{}}}),
  ctx.post(zip,{headers:{Origin:root,'x-workbench-export':'validate'},data:{revision:'0'.repeat(64),pack:{}}})
 ]);
 assert.deepEqual(rejection.map(r=>r.status()),[405,403,409]);
 await ctx.dispose();
 for(const [width,fixture] of [[1440,'tifa'],[860,'aerith']]){
  const p=await b.newPage({viewport:{width,height:950},acceptDownloads:true}),pageErrors=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>pageErrors.push(e.message));
  const id=fixture==='tifa'?'UN_FF7_P_TIFA':'UN_FF7_P_AERT';
  await p.goto(wb+'?unit='+id+(fixture==='tifa'?'&formation=1':''));
  let expectedHP;
  if(fixture==='tifa'){
   await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true}).click();
   for(const record of ['SK_FF7_TIFA_M_2','SK_FF7_TIFA_M_2_B']){
     await p.getByRole('searchbox',{name:'Find a record'}).fill(record);
     await p.locator('[data-record-desk-key="Skill:'+record+'"]').click();
     const range=p.locator('[data-inline-test-editor] input[data-path=\'["range_l"]\']');
     assert.equal(await range.inputValue(),'1');
     await range.fill('2');
     await p.getByRole('button',{name:'Save to TEST',exact:true}).click();
   }
  }else{
   await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Stats',exact:true}).click();
   const field=p.locator('#kitDetail input[type=number][data-path*="hp"]:enabled').first();
   const [v,min,max,fieldPath]=await field.evaluate(x=>[+x.value,+x.min,+x.max,JSON.parse(x.dataset.path)]);
   assert(min<max);expectedHP={fieldPath,before:v,after:v<max?v+1:v-1};
   await field.fill(String(expectedHP.after));await field.press('Tab');
  }
  const state=()=>p.evaluate(k=>localStorage.getItem(k),'workshop:tactician-ff7-draft:'+revision);
  const saved=await state();assert(saved);
  await p.locator('#reviewTab').click();
  const block=p.locator('.review-zip');
  await block.locator('summary').press('Enter');
  const author=block.getByLabel('Author',{exact:true});
  await author.fill('Disposable QA');
  await block.getByLabel('Notes',{exact:true}).fill('Fixture only. Do not send or apply.');
  const validate=block.getByRole('button',{name:'Validate',exact:true}),dl=block.getByRole('button',{name:'Download ZIP locally'});
  assert(await dl.isDisabled());
  const wait=p.waitForResponse(r=>r.url()===zip,{timeout:55000});
  await validate.press('Enter');const outcome=await wait;
  assert.equal(outcome.status(),200,outcome.ok()?'':await outcome.text());
  await block.getByText('Passed local validation.',{exact:false}).waitFor();
  assert(await dl.isEnabled());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const sent=outcome.request().postDataJSON();
  const eventual=p.waitForEvent('download');await dl.press('Enter');const downloaded=await eventual;
  const signed=run(await downloaded.path());assert.deepEqual(signed,sent.pack);
  assert.equal(signed.author,'Disposable QA');assert.deepEqual(signed.changes,[]);assert.deepEqual(signed.text,[]);
  assert(signed.new_rows.every(row=>row.iname!==row.copy_of));
  const unitRow=signed.new_rows.find(row=>row.table==='Unit');
  const board=signed.new_rows.find(row=>row.table==='UnitAbilityBoard');
  assert.equal(unitRow.iname,board.iname);
  if(fixture==='tifa'){
   const rangeRows=signed.new_rows.filter(row=>Object.hasOwn(row,'range_l'));
   assert.deepEqual(rangeRows.map(row=>[row.copy_of,row.range_l]).sort(),[['SK_FF7_TIFA_M_2',2],['SK_FF7_TIFA_M_2_B',2]]);
   assert.deepEqual(signed.new_rows.map(row=>row.table).sort(),['Skill','Skill','Skill','Skill','Skill','Unit','UnitAbilityBoard']);
   for(const row of rangeRows)assert.equal(pristine.records['Skill:'+row.copy_of].raw.range_l,1);
   const mapped=new Map(signed.new_rows.filter(r=>r.table==='Skill').map(r=>[r.copy_of,r.iname]));
   const preserved=pristine.records['UnitAbilityBoard:'+id].raw.panels;
   assert.deepEqual(board.panels,preserved.map(panel=>mapped.has(panel.value)?{...panel,value:mapped.get(panel.value)}:panel));
   const bad=structuredClone(signed);
   const changed=bad.new_rows.find(row=>row.copy_of==='SK_FF7_TIFA_M_2'&&row.table==='Skill');
   const mirror='UN_FF7_P_TIFA_TEST_999';
   const badBoard=bad.new_rows.find(row=>row.table==='UnitAbilityBoard');
   changed.range_s=11;
   bad.new_rows.push({table:'Unit',copy_of:id,iname:mirror},
     {...structuredClone(badBoard),iname:mirror});
   const wrongSlot=badBoard.panels.find(panel=>panel.value===changed.iname);
   assert(wrongSlot);
   wrongSlot.value='SK_FF7_TIFA_P_1';
   const result=await p.evaluate(async ({zip,revision,pack})=>{
     const r=await fetch(zip,{method:'POST',headers:{'content-type':'application/json','x-workbench-export':'validate'},
       body:JSON.stringify({revision,pack})});
     return {status:r.status,body:await r.text()};
   },{zip,revision,pack:bad});
   assert.equal(result.status,422,result.body);
   for(const reason of ['range_s is not recorded with this ability shape','shared by multiple TEST/Custom units','must match the native ability type and slot'])assert(result.body.includes(reason),result.body);
  }else{
   assert.equal(signed.new_rows.length,2);
   assert.equal(expectedHP.fieldPath.reduce((v,k)=>v[k],pristine.records['Unit:'+id].raw),expectedHP.before);
   assert.equal(expectedHP.fieldPath.reduce((v,k)=>v[k],unitRow),expectedHP.after);
  }
  await author.fill('Changed author');
  assert(await dl.isDisabled(),'editing metadata must invalidate checked download');
  assert.equal(await state(),saved);
  assert.deepEqual(pageErrors,[]);
  await p.reload();await p.locator('#reviewTab').click();
  assert(await p.locator('.review-zip').getByRole('button',{name:'Download ZIP locally',includeHidden:true}).isDisabled());
  assert.equal(await state(),saved);
  console.log(width+'px '+fixture+': keyboard validation/download, exact 1-JSON readback, TEST-only links, no draft mutation.');
  await p.close();
 }
 assert.equal(await(await fetch(wb+'/data')).text(),snapshot);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});