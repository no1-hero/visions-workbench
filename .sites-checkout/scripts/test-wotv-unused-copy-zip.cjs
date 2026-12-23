const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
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
 {
  const width=1440,id='UN_FF7_P_AERT';
  const p=await b.newPage({viewport:{width,height:950},acceptDownloads:true}),pageErrors=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>pageErrors.push(e.message));
  const served=await p.goto(wb+'?unit='+id);
  await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Stats',exact:true}).click();
  const field=p.locator('#kitDetail input[type=number][data-path*="hp"]:enabled').first();
  const [v,min,max,fieldPath]=await field.evaluate(x=>[+x.value,+x.min,+x.max,JSON.parse(x.dataset.path)]);
  assert(min<max);
  const expectedHP={fieldPath,after:v<max?v+1:v-1};
  await field.fill(String(expectedHP.after));await field.press('Tab');
  const orphan=await p.evaluate(()=>{
    const k=cloneDraft('Buff:BUFF_MA_FF7_AERT_S');
    if(!k||variants[unit.id].kit['Buff:BUFF_MA_FF7_AERT_S']===k)throw Error('Expected an unassigned copy');
    return copies[k].iname;
  });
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
  assert(!signed.new_rows.some(row=>row.iname===orphan));
  assert.equal(signed.author,'Disposable QA');assert.deepEqual(signed.changes,[]);assert.deepEqual(signed.text,[]);
  assert(signed.new_rows.every(row=>row.iname!==row.copy_of));
  const unitRow=signed.new_rows.find(row=>row.table==='Unit');
  const board=signed.new_rows.find(row=>row.table==='UnitAbilityBoard');
  assert.equal(unitRow.iname,board.iname);
  assert.equal(signed.new_rows.length,2);
  assert.equal(expectedHP.fieldPath.reduce((v,k)=>v[k],unitRow),expectedHP.after);
  const native=block.locator('.native-table-downloads');
  assert.deepEqual(await native.getByRole('button').allTextContents(),['Download Unit.json','Download UnitAbilityBoard.json']);
  const denied=await p.evaluate(async ({revision,pack})=>{
    const r=await fetch('/_offline/wotv-record-workbench/review-zip',{method:'POST',
      headers:{'content-type':'application/json','x-workbench-export':'native-table'},
      body:JSON.stringify({revision,pack,nativeTable:'Skill'})});
    return [r.status,await r.text()];
  },{revision:await p.evaluate(()=>data.revision),pack:signed});
  assert.equal(denied[0],422,denied[1]);
  assert.match(denied[1],/Only files changed/);


  await author.fill('Changed author');
  assert(await dl.isDisabled(),'editing metadata must invalidate checked download');
  assert.equal(await state(),saved);
  assert.deepEqual(pageErrors,[]);
  await p.reload();await p.locator('#reviewTab').click();
  assert(await p.locator('.review-zip').getByRole('button',{name:'Download ZIP locally',includeHidden:true}).isDisabled());
  assert.equal(await state(),saved);
  console.log(served.headers()['x-workshop-local-revision'],width,'Aerith HP ZIP passed; unedited orphan omitted and saved draft unchanged');
  await p.close();
 }

}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});