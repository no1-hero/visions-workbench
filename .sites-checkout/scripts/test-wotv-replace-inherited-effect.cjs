const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',skill='SK_LB_FF7_AERT',alt='BUFF_CLT_FF7_AERT_1';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:true}),errs=[];p.setDefaultTimeout(10000);p.on('pageerror',e=>{errs.push(e.message);console.log(e.message)});
 if(process.env.WB_REPLACE_APP)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.WB_REPLACE_APP,contentType:'application/javascript'}));
 const stored=()=>p.evaluate(()=>testTargetState());
 const modal=p.getByRole('dialog');
 await p.goto(root+'?unit='+uid);
 async function open(){
   const card=p.locator('[data-dossier-skill="'+skill+'"]');
   if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
   await card.getByRole('button',{name:'Manage TEST effects',exact:true}).click();
   await modal.getByRole('button',{name:'Replace inherited effect',exact:true}).click();
 }
 const inspect=()=>p.evaluate(({uid,skill,alt})=>{
   const v=variants[uid],holder=formRecord('Skill:'+skill),c=copies[holder],base=data.records['Skill:'+skill].raw.t_buffs;
   const mat=v&&materializeFullFork(unit),row=c&&mat?.['Skill:'+c.iname],id=row?.t_buffs[0],proposed=mat?.['Buff:'+id];
   return {base,row:row?.t_buffs,id,proposed,source:data.records['Buff:'+alt].raw,issues:v?reviewTestLinks(unit).issues:[]};
 },{uid,skill,alt});
 await p.locator('.unit-dossier-editor').waitFor();const before=await stored();
 await open();await modal.getByRole('button',{name:'Cancel',exact:true}).click();a.equal(await stored(),before);
 await modal.getByRole('button',{name:'Replace inherited effect',exact:true}).click();
 const slot=modal.getByLabel('Inherited effect slot');
 await slot.selectOption(await slot.locator('option[data-effect-index="0"]').getAttribute('value'));
 const sel=modal.getByLabel('Replacement template');
 a.equal(await sel.locator('option[value="BUFF_FF7_AERT_M_2"]').count(),0,'enemy-target effect is excluded');
 await sel.selectOption(alt);
 await modal.getByRole('button',{name:'Save replacement to TEST'}).click();
 if(await modal.isVisible())throw Error(await modal.getByRole('status').innerText());
 const got=await inspect();console.log(got.id,got.row,got.issues);a.match(got.id,/^BUFF_LB_FF7_AERT_1[1-9]\d*$/);
 a.deepEqual(got.row,[got.id,...got.base.slice(1)]);a.deepEqual(got.proposed,{...got.source,iname:got.id});a.deepEqual(got.issues,[]);
 await p.reload();await p.locator('.unit-dossier-editor').waitFor();a.deepEqual(await inspect(),got);
 await p.locator('#reviewTab').click();const box=p.locator('.review-zip');await box.locator('summary').click();await box.getByLabel('Author',{exact:true}).fill('Disposable QA');
 await box.getByRole('button',{name:'Validate',exact:true}).click();
 await p.waitForFunction(()=>document.querySelector('.review-zip button[type=submit]')&&!document.querySelector('.review-zip button[type=submit]').disabled);
 const download=box.getByRole('button',{name:'Download ZIP locally'});
 if(await download.isDisabled())throw Error(await box.getByRole('status').innerText());
 const [file]=await Promise.all([p.waitForEvent('download'),download.click()]);
 const proc=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await file.path()],{encoding:'utf8',windowsHide:true});
 a.equal(proc.status,0,proc.stderr);const pack=JSON.parse(proc.stdout);
 a.deepEqual(pack.changes,[]);a.deepEqual(pack.new_rows.find(x=>x.table==='Skill'&&x.copy_of===skill).t_buffs,got.row);
 a.deepEqual(pack.new_rows.find(x=>x.table==='Buff'&&x.iname===got.id),{table:'Buff',copy_of:alt,iname:got.id});
 a.equal(pack.new_rows.some(x=>x.table==='Artifact'),false);a.deepEqual(errs,[]);
 console.log('PASS Healing Wind one-for-one effect replacement, incompatible donor rejected, original/donor unchanged, reload, one-JSON ZIP');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
