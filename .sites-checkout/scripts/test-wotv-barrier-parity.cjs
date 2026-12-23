const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const origin='http://127.0.0.1:4200',root=origin+'/_offline/wotv-record-workbench';
const uid='UN_FF7_P_AERT',id='SK_FF7_AERT_M_3',key='Skill:'+id;
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [390,1440]){
  const p=await b.newPage({viewport:{width,height:950},acceptDownloads:true});p.setDefaultTimeout(14000);
  const served=await p.goto(root+'?unit='+uid);
  const menu=p.getByRole('group',{name:'Unit dossier categories'});
  await menu.getByRole('button',{name:/^Buffs/}).click();
  const card=p.locator('[data-dossier-skill="'+id+'"]').first();
  if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
  await card.getByRole('button',{name:'Edit ability',exact:true}).click();
  const d=p.getByRole('dialog'),settings=d.getByRole('group',{name:'Ability editor sections'}).getByRole('button',{name:'Settings',exact:true});
  if(await settings.isVisible())await settings.click();
  const mag=d.locator('input[data-path=\'["barrier","ecut"]\']:visible'),hits=d.locator('input[data-path=\'["barrier","val"]\']:visible');
  a.equal(await mag.inputValue(),'35');a.equal(await hits.inputValue(),'3');
  a.equal(await d.locator('[data-path=\'["barrier","scut"]\']').count(),0);
  await mag.fill('51');a.ok(await mag.evaluate(n=>n.validity.rangeOverflow));
  await mag.fill('50');await hits.fill('4');
  await d.getByRole('button',{name:'Save to TEST',exact:true}).click();
  await p.reload();await menu.waitFor();
  const state=await p.evaluate(({key,uid})=>{
    const source=data.records[key].raw,copy=copies[variants[uid].kit[key]].iname;
    return {old:source.barrier,next:materializeFullFork(unit)['Skill:'+copy],copy,revision:data.revision,saved:localStorage.getItem(storeKey)};
  },{key,uid});
  a.deepEqual(state.next.barrier,{...state.old,ecut:50,val:4});
  a.deepEqual([state.old.ecut,state.old.val],[35,3]);
  await menu.getByRole('button',{name:/^Buffs/}).click();
  if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
  const report=card.getByRole('region',{name:'Active TEST changes'});
  a.match(await report.innerText(),/Magic barrier reduction \(%\)\s+50%/);
  a.match(await report.innerText(),/Barrier hit count\s+4/);
  const [q]=await Promise.all([p.waitForEvent('popup'),p.evaluate(()=>openPrivateFormation(unit)) /* separate preview compatibility; sidebar covered by native suite */]);
  try{await q.getByRole('heading',{name:/Unit 1.*Aerith \(TEST\)/}).waitFor({timeout:12000});}
  catch(e){throw Error(await q.locator('body').innerText());}
  await q.getByText('Ability report',{exact:true}).press('Enter');
  await q.getByRole('button',{name:'Protective Familiar',exact:true}).click();
  const text=await q.locator('dialog[open]').first().innerText();
  a.match(text,/Magic barrier\s+50% reduction\s*·\s*4 hits/);
  a.doesNotMatch(text,/35% reduction/);
  a.match(text,/1 tile from the center/);
  if(width===1440){
   for(const [field,value] of [['ecut',51],['val',5],['tar',2],['scut',20]]){
    const next=structuredClone(state.next);next.barrier[field]=value;
    const r=await p.request.post(origin+'/unit-builder/import',{headers:{origin},data:{privateFormation:{revision:state.revision,unitId:uid,actions:[{key,next,buffs:{}}],search:'?unit='+uid}}});
    a.equal(r.status(),400,field);a.match((await r.json()).error,/barrier range|Unsupported TEST ability/);
   }
  }
  await p.locator('#reviewTab').click();
  const box=p.locator('.review-zip');await box.locator('summary').click();
  await box.getByLabel('Author',{exact:true}).fill('Disposable QA');
  await box.getByRole('button',{name:'Validate',exact:true}).click();
  const dl=box.getByRole('button',{name:'Download ZIP locally'});
  try{await p.waitForFunction(()=>[...document.querySelectorAll('.review-zip button')].some(x=>x.textContent==='Download ZIP locally'&&!x.disabled),{},{timeout:20000});}
  catch{throw Error(await box.getByRole('status').innerText());}
  const [f]=await Promise.all([p.waitForEvent('download'),dl.click()]);
  const proc=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await f.path()],{encoding:'utf8',windowsHide:true});
  a.equal(proc.status,0,proc.stderr);const pack=JSON.parse(proc.stdout),row=pack.new_rows.find(x=>x.table==='Skill'&&x.iname===state.copy);
  a.deepEqual(row.barrier,state.next.barrier);a.deepEqual(pack.changes,[]);a.equal(row.copy_of,id);
  a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),state.saved);
  console.log(served.headers()['x-workshop-local-revision']+' / '+width+'px PASS editable 50% / four hits, unchanged physical 15%, exact Formation and local ZIP');
  await p.context().close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});