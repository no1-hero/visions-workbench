const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:950}});p.setDefaultTimeout(7000);
 const r=await p.goto(root+'?unit='+uid);console.log('build',r.headers()['x-workshop-local-revision']);
 const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable support settings');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const d=p.getByRole('dialog'),area=d.locator('[data-support-settings]');
 const open=async id=>{
   const menu=p.getByRole('group',{name:'Unit dossier categories'});
   await menu.getByRole('button',{name:id==='SK_FF7_AERT_S_2'?/^Buffs/:/^Active Abilities/}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   await click(c,'Edit ability');await click(d,'Effects');
 };
 for(const [id,name,base,after] of [['SK_LB_FF7_AERT','HP recovery',310,305],['SK_FF7_AERT_S_2','AP recovery',20,18]]){
  await open(id);a.match(await area.innerText(),new RegExp(name+' '+base));
  const input=area.locator('[data-effect-record]').filter({hasText:name}).locator('[data-effect-value=val11]');
  a.equal(await input.inputValue(),String(base));await input.fill(String(after));
  await d.getByRole('button',{name:'Save to TEST',exact:true}).click();if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
  await p.reload();await open(id);a.match(await area.innerText(),new RegExp(name+' '+after));await d.getByRole('button',{name:'Cancel',exact:true}).click();
 }
 const q=await p.evaluate(()=>({pack:wholeEditPack({title:'QA',author:'QA',notes:'Disposable'}),revision:data.revision}));
 const res=await p.request.post(root+'/review-zip',{headers:{origin:'http://127.0.0.1:4200','x-workbench-export':'validate'},data:{revision:q.revision,pack:q.pack},timeout:60000});if(!res.ok())throw Error(await res.text());
 const z=require('node:child_process').spawnSync('python',['-c','import sys,zipfile,io;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.namelist()==["edit-pack.json"];sys.stdout.buffer.write(z.read("edit-pack.json"))'],{input:await res.body(),windowsHide:true});
 a.equal(z.status,0,String(z.stderr));const payload=JSON.parse(z.stdout);
 a.equal(payload.new_rows.find(x=>x.copy_of==='BUFF_LB_FF7_AERT_1').val11,305);
 a.equal(payload.new_rows.find(x=>x.copy_of==='BUFF_FF7_AERT_S_2').val11,18);
 a.deepEqual(payload.changes,[]);
 console.log('PASS exact Healing Wind and Refocus recovery settings, isolated links, reload and ZIP');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
