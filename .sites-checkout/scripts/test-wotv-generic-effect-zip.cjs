const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const url='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',skill='SK_FF7_AERT_M_2',twin='SK_FF7_EC_AERT_C_01B',buff='BUFF_FF7_EC_AERT_C_01B';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:true});p.setDefaultTimeout(7000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 if(process.env.WB_GENERIC_APP)await p.route(url+'/app.js',r=>r.fulfill({path:process.env.WB_GENERIC_APP,contentType:'application/javascript'}));
 await p.goto(url+'?unit='+uid);await p.locator('.unit-dossier-editor').waitFor();
 const snapshot=()=>p.evaluate(()=>testTargetState()),before=await snapshot();
 const card=p.locator('[data-dossier-skill="'+skill+'"]');
 let scope;
 if(await card.isVisible()&&await card.locator('summary').count()){await card.locator('summary').click();await card.getByRole('button',{name:'Edit ability',exact:true}).click();scope=p.getByRole('dialog');}
 else{
   await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true}).click();
   await p.getByRole('searchbox',{name:'Find a record'}).fill(skill);
   await p.locator('[data-record-desk-key="Skill:'+skill+'"]').click();scope=p.getByRole('region',{name:'Selected record editor'});
 }
 const tabs=scope.getByRole('group',{name:'Ability editor sections'});
 if(await tabs.getByRole('button',{name:'Effects'}).getAttribute('aria-pressed')!=='true')await tabs.getByRole('button',{name:'Effects'}).click();
 await scope.getByRole('button',{name:'Add target effect',exact:true}).click();
 await scope.getByRole('button',{name:'Generic effects',exact:true}).click();
 const generic=scope.getByRole('group',{name:'Generic effects',exact:true});
 await generic.getByRole('button',{name:'Immobilize',exact:true}).click();
 await generic.getByLabel('Base chance (%)',{exact:true}).fill('30');
 await generic.getByRole('button',{name:'Queue generic effect',exact:true}).click();
 a.equal(await snapshot(),before);
 await scope.getByRole('button',{name:'Save to TEST',exact:true}).click();
 const read=()=>p.evaluate(({uid,skill,buff})=>{
   const holder=formRecord('Skill:'+skill),c=copies[holder],again=materializeFullFork(unit);
   const after=c&&again?.['Skill:'+c.iname]?.t_buffs,id=after?.at(-1);
   return {base:data.records['Skill:'+skill].raw.t_buffs,after,id,rate:again?.['Buff:'+id]?.rate,original:data.records['Buff:'+buff].raw.rate};
 },{uid,skill,buff});
 const got=await read();a.deepEqual(got.after,[...got.base,got.id]);a.equal(got.rate,30);a.equal(got.original,25);
 await p.reload();await p.locator('.unit-dossier-editor').waitFor();a.deepEqual(await read(),got);
 const upgraded=p.locator('[data-dossier-skill="'+twin+'"]');
 if(await upgraded.getAttribute('open')===null)await upgraded.locator(':scope > summary').click();
 const reveal=upgraded.getByText(/Show ability versions/);
 a.equal(await p.locator('.unit-dossier-job-group > [data-dossier-skill="'+skill+'"]').count(),0,'base is not a separate top-level card');
 a.match(await upgraded.locator(':scope > summary').innerText(),/EX upgrade/);
 await reveal.click();
 const active=upgraded.locator('[data-dossier-skill="'+skill+'"]');
 const testLine=active.getByRole('region',{name:'Active TEST changes'});
 a.match(await testLine.innerText(),/Immobilize.*30%/,'saved generic effect is visible on the unit card');
 await p.locator('#reviewTab').click();const box=p.locator('.review-zip');await box.locator('summary').click();await box.getByLabel('Author',{exact:true}).fill('Disposable QA');
 await box.getByRole('button',{name:'Validate',exact:true}).click();const download=box.getByRole('button',{name:'Download ZIP locally'});
 try{await p.waitForFunction(()=>Array.from(document.querySelectorAll('.review-zip button')).some(x=>x.textContent==='Download ZIP locally'&&!x.disabled));}
 catch{throw Error(await box.getByRole('status').innerText());}
 const [file]=await Promise.all([p.waitForEvent('download'),download.click()]);
 const proc=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await file.path()],{encoding:'utf8',windowsHide:true});
 a.equal(proc.status,0,proc.stderr);const pack=JSON.parse(proc.stdout);
 a.deepEqual(pack.changes,[]);a.deepEqual(pack.new_rows.find(x=>x.table==='Skill'&&x.copy_of===twin).t_buffs,got.after);
 a.deepEqual(pack.new_rows.find(x=>x.table==='Buff'&&x.iname===got.id),{table:'Buff',copy_of:buff,iname:got.id,rate:30});
 a.deepEqual(errors,[]);
 console.log('PASS generic effect, no donor selection, 30% Immobilize, unchanged AP reduction and originals, save/reload, validated one-JSON ZIP');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
