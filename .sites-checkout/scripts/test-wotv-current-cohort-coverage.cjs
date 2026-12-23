const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{
 const d=await(await fetch(root+'/data')).json();
 a.equal(d.units.length,11);a.equal(d.existingTests.length,7);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 for(const [i,u] of d.units.entries()){
  const p=await b.newPage({viewport:{width:i%2?390:1440,height:900},acceptDownloads:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  const response=await p.goto(root+'?unit='+u.id);
  const btn=(where,label)=>where.getByRole('button',{name:label,exact:true});
  const field=p.getByRole('dialog').locator('input[data-path*="hp"]:visible').first();
  const stat=async()=>{
   await btn(p,'Edit TEST stats').click();
   await btn(p.getByRole('dialog'),'Highest tier').click();await field.waitFor();
  };
  await stat();const [path,before,max]=await field.evaluate(n=>[JSON.parse(n.dataset.path),+n.value,+n.max]);const after=before===max?before-1:before+1;
  a.equal(path.reduce((v,k)=>v[k],d.records['Unit:'+u.id].raw),before);
  await field.fill(String(after));await btn(p.getByRole('dialog'),'Save to TEST').click();await p.getByRole('dialog').waitFor({state:'hidden'});
  const draft=()=>p.evaluate(()=>localStorage.getItem(storeKey)),saved=await draft();
  const id=await p.evaluate(()=>copies[variants[unit.id].key].iname);
  a.ok(id.startsWith(u.id)&&id!==u.id);
  await p.reload();await stat();a.equal(await field.inputValue(),String(after));
  await p.keyboard.press('Escape');a.equal(await draft(),saved);
  a.equal(await p.evaluate(({u,path})=>path.reduce((v,k)=>v[k],data.records['Unit:'+u].raw),{u:u.id,path}),before);
  if(['UN_FF7_P_AERT','UN_NIER_P_N2TB'].includes(u.id)){
    await p.locator('#reviewTab').click();const block=p.locator('.review-zip');
    await block.locator(':scope > summary').press('Enter');await block.getByLabel('Author',{exact:true}).fill('Disposable QA');
    await btn(block,'Validate').click();await block.getByText('Passed local validation.',{exact:false}).waitFor();
    const [dl]=await Promise.all([p.waitForEvent('download'),btn(block,'Download ZIP locally').click()]);
    const py=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await dl.path()],{encoding:'utf8',windowsHide:true});
    a.equal(py.status,0,py.stderr);const pack=JSON.parse(py.stdout),row=pack.new_rows.find(n=>n.table==='Unit'&&n.iname===id);
    a.deepEqual(pack.changes,[]);a.equal(row.copy_of,u.id);a.equal(path.reduce((v,k)=>v[k],row),after);
  }
  a.deepEqual(errors,[]);console.log(response.headers()['x-workshop-local-revision'],u.id,'exact TEST ID/stats/reload/original passed');await p.close();
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
