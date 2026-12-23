const {chromium}=require('playwright'), a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1440,height:950}}),errs=[];p.on('pageerror',e=>{errs.push(e.message);console.log('PAGE:',e.message)});p.setDefaultTimeout(9500);
 const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',f=process.env.WB_CROSS,donor='BUFF_FF7R_RFUS_S_2_2',owner='SK_CLT_FF7_AERT_1';
 if(f){
 const w=fs.readFileSync(path.join(f,'worker','wotv-record-workbench-local.js'),'utf8');
 const m=w.match(/const model=JSON\.parse\((.+)\);/);a(m);
 const d=JSON.parse(JSON.parse(m[1]));console.log('registry',Object.keys(d.crossKitEffects).length,d.crossKitEffects['Buff:'+donor]?.uses);
 await p.route(root+'/data',r=>r.fulfill({body:JSON.stringify(d),contentType:'application/json'}));
 await p.route(root+'/app.js',r=>r.fulfill({path:path.join(f,'scripts','wotv-tactician-workbench-client.js'),contentType:'application/javascript'}));
 }
 await p.goto(root+'?unit=UN_FF7_P_AERT');
 const open=async()=>{await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Equipment',exact:true}).click();await p.locator('[data-gear-ability="'+owner+'"]').getByRole('button',{name:'Edit ability',exact:true}).click();await p.getByRole('dialog').getByRole('group',{name:'Ability editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();};
 const modal=p.getByRole('dialog');
 const peek=()=>p.evaluate(({donor,owner})=>{const v=variants[unit.id],k=formRecord('Skill:'+owner),copy=copies[k],x=copy&&scanAttachments(unit,k).good[0],t=x&&copies[x.to],mat=v&&materializeFullFork(unit),d=data.crossKitEffects['Buff:'+donor];return {copy:copy?.iname,t,material:t&&mat?.['Buff:'+t.iname],attachment:copy&&mat?.['Skill:'+copy.iname]?.t_buffs,original:data.records['Skill:'+owner].raw.t_buffs,donor:d.raw}}, {donor,owner});
 await open();await modal.getByRole('button',{name:'Add target effect'}).click();await modal.getByRole('searchbox',{name:'Search templates'}).fill(donor);
 await modal.locator('[data-copy-catalog-effect="'+donor+'"]').dragTo(modal.locator('[data-effect-drop-lane="t_buffs"]'));
 a.equal(await modal.getByRole('button',{name:'Cancel addition'}).count(),1);await modal.getByRole('button',{name:'Save to TEST'}).click();
 if(await modal.isVisible())throw Error(await modal.locator('.test-edit-feedback').innerText());
 const first=await peek();console.log('Receiver-owned copy',first.t.iname);
 a.match(first.t.iname,/^BUFF_CLT_FF7_AERT_1[1-9]\d*$/);a.deepEqual(first.material,{...first.donor,iname:first.t.iname});a.deepEqual(first.attachment,[...first.original,first.t.iname]);
 await p.reload();await p.getByRole('group',{name:'Unit dossier categories'}).waitFor();a.deepEqual(await peek(),first);
 await p.locator('#reviewTab').click(); const pack=p.locator('.review-zip');await pack.locator('summary').click();
 await pack.getByLabel('Author',{exact:true}).fill('Disposable QA');await pack.getByRole('button',{name:'Validate',exact:true}).click();
 const hold=await pack.getByRole('status').innerText();console.log('honest export hold',hold);a.match(hold,/equipment row|Cross-kit attachments/i);a(await pack.getByRole('button',{name:'Download ZIP locally'}).isDisabled());
 await p.goto(root+'?unit=UN_FF7_P_AERT');await open();await modal.getByRole('button',{name:/Remove attached effect/}).click();await modal.getByRole('button',{name:'Save to TEST'}).click();await p.reload();await p.getByRole('group',{name:'Unit dossier categories'}).waitFor();a.equal((await peek()).t,undefined);
 a.deepEqual(errs,[]);
 console.log('PASS exact card, receiver ID, untouched donor, reload, explicit ZIP hold, remove/reload');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
