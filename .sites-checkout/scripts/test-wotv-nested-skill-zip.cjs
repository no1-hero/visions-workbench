const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const url='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const uid='UN_NIER_P_N2TB_01', skill='SK_NIER_N2TB_01_S_2_AD', parent='BUFF_NIER_N2TB_01_S_2_3',grant='SK_NIER_N2TB_01_S_2';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:true});p.setDefaultTimeout(10000);
 const err=[];p.on('pageerror',e=>err.push(e.message));
 await p.goto(url+'?unit='+uid);await p.locator('.unit-dossier-editor').waitFor();
 const read=()=>p.evaluate(({skill,parent,grant})=>{
   const ids=[skill,parent,grant].map((id,i)=>copies[formRecord((i===1?'Buff:':'Skill:')+id)]?.iname);
   const rows=variants[unit.id]&&materializeFullFork(unit);const [s,b,g]=ids;
   return {ids,range:rows?.['Skill:'+s]?.range_l,sourceRange:data.records['Skill:'+skill].raw.range_l,
     link:rows?.['Buff:'+b]?.id1,oldLink:data.records['Buff:'+parent].raw.id1,
     grant:[...(rows?.['Skill:'+g]?.s_buffs||[]),...(rows?.['Skill:'+g]?.t_buffs||[])],issues:reviewTestLinks(unit).issues};
 },{skill,parent,grant});
 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true}).click();
 const find=p.getByRole('searchbox',{name:'Find a record'});
 await p.getByRole('button',{name:'Effects',exact:true}).filter({visible:true}).last().click();
 await find.fill(parent);
 await p.locator('[data-record-desk-key="Buff:'+parent+'"]').click();
 const linked=p.locator('[data-record-desk-link="Skill:'+skill+'"]');
 await linked.click();
 const range=p.locator('[data-inline-test-editor] input[data-path=\'["range_l"]\']');
 a.equal(await range.inputValue(),'9');await range.fill('8');
 await p.getByRole('button',{name:'Save to TEST',exact:true}).click();
 const got=await read();a.equal(got.range,8);a.equal(got.sourceRange,9);a.equal(got.link,got.ids[0]);a.equal(got.oldLink,skill);a.ok(got.grant.includes(got.ids[1]));a.deepEqual(got.issues,[]);
 await p.reload();await p.locator('.unit-dossier-editor').waitFor();a.deepEqual(await read(),got);
 await p.locator('#reviewTab').click();const box=p.locator('.review-zip');
 await box.locator('summary').click();await box.getByLabel('Author',{exact:true}).fill('Disposable QA');
 await box.getByRole('button',{name:'Validate',exact:true}).click();
 try{await p.waitForFunction(()=>[...document.querySelectorAll('.review-zip button')].some(x=>x.textContent==='Download ZIP locally'&&!x.disabled),{},{timeout:32000});}
 catch{throw Error(await box.getByRole('status').innerText());}
 const [file]=await Promise.all([p.waitForEvent('download'),box.getByRole('button',{name:'Download ZIP locally'}).click()]);
 const proc=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await file.path()],{encoding:'utf8',windowsHide:true});
 a.equal(proc.status,0,proc.stderr);
 const pack=JSON.parse(proc.stdout),[s,buffId,g]=got.ids;
 a.deepEqual(pack.changes,[]);
 a.deepEqual(pack.new_rows.find(x=>x.table==='Skill'&&x.iname===s),{table:'Skill',copy_of:skill,iname:s,range_l:8});
 a.equal(pack.new_rows.find(x=>x.table==='Buff'&&x.iname===buffId).id1,s);
 const grantRow=pack.new_rows.find(x=>x.table==='Skill'&&x.iname===g);
 a.ok([...(grantRow.s_buffs||[]),...(grantRow.t_buffs||[])].includes(buffId));
 const bad=structuredClone(pack),missing='SK_WORKBENCH_QA_MISSING_NESTED';
 bad.new_rows.find(x=>x.table==='Buff'&&x.iname===buffId).id1=missing;
 const rejected=await p.evaluate(async pack=>{
   const res=await fetch(root+'/review-zip',{method:'POST',credentials:'same-origin',
      headers:{'content-type':'application/json','x-workbench-export':'validate'},body:JSON.stringify({revision:data.revision,pack})});
   return {status:res.status,result:await res.json()};
 },bad);
 a.equal(rejected.status,422,JSON.stringify(rejected.result));
 a.match(JSON.stringify(rejected.result),/SK_WORKBENCH_QA_MISSING_NESTED|id1/);
 a.deepEqual(await read(),got);
 a.deepEqual(err,[]);console.log('PASS 2P follow-up: range 9 -> 8; Skill -> Buff -> Skill; reload; one validated ZIP; dangling link rejected; originals unchanged');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
