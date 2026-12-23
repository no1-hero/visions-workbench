const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200',wb=root+'/_offline/wotv-record-workbench',id='UN_FF7_P_AERT',skill='SK_LB_FF7_AERT';
const readZip=`import zipfile,sys,json
with zipfile.ZipFile(sys.argv[1],'r') as z:
 assert z.namelist()==['edit-pack.json'] and z.testzip() is None
 print(json.dumps(json.loads(z.read('edit-pack.json'))))`;
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const snapshot=await(await fetch(wb+'/data')).text(),data=JSON.parse(snapshot),k='workshop:tactician-ff7-draft:'+data.revision;
 const source=[['copy:1','Unit:'+id,['status',2,'mnd'],12],['copy:1','Unit:'+id,['status',2,'ama'],20],
 ['copy:2','Skill:'+skill,['count'],2],['copy:2','Skill:'+skill,['cost_ap'],43],['copy:2','Skill:'+skill,['range_l'],5]];
 const fieldsKey=x=>JSON.stringify(x);
 const draft={};
 for(const [key,sourceKey,path,after] of source){
  const f=data.records[sourceKey].fields.find(f=>fieldsKey(f.path)===fieldsKey(path));
  assert(f);
  draft[fieldsKey([id,key,path])]={unit:id,key,path,before:f.before,after};
 }
 const copied={
  'copy:1':{unit:id,source:'Unit:'+id,iname:id+'1'},
  'copy:2':{unit:id,source:'Skill:'+skill,iname:skill+'1'}
 };
 const legacy=JSON.stringify({draft,copies:copied,variants:{[id]:{key:'copy:1',level:140,kit:{['Skill:'+skill]:'copy:2'}}},
   formation:[null,{id,test:false,tmr:''},null],sourceHeld:[]});
 const p=await b.newPage({viewport:{width:900,height:1000},acceptDownloads:true}),errors=[],posts=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.method()==='POST')posts.push(r.url())});
 if(process.env.WB_LEGACY_ZIP_APP)await p.route(wb+'/app.js',r=>r.fulfill({body:fs.readFileSync(process.env.WB_LEGACY_ZIP_APP),contentType:'application/javascript'}));
 await p.addInitScript(({key,value})=>{if(location.origin==='http://127.0.0.1:4200'&&localStorage.getItem(key)===null)localStorage.setItem(key,value)},{key:k,value:legacy});
 await p.goto(wb+'?unit='+id);
 const review=p.locator('#reviewTab');await review.click();
 assert.match(await review.innerText(),/5 proposals/);
 assert.deepEqual(await p.evaluate(()=>Object.keys(copies)),['copy:1','copy:2']);
 const current=()=>p.evaluate(key=>({stored:localStorage.getItem(key),state:testTargetState(),undo:undoStack.length}),k);
 const before=await current();
 const section=p.locator('.review-zip');await section.locator('summary').press('Enter');
 await section.getByLabel('Author').fill('Disposable QA');
 const validate=section.getByRole('button',{name:'Validate',exact:true}),save=section.getByRole('button',{name:'Download ZIP locally',exact:true});
 assert(await save.isDisabled());
 await validate.press('Enter');
 const result=section.getByRole('status');await result.getByText('Passed local validation.',{exact:false}).waitFor({timeout:55000});
 assert.deepEqual(await current(),before);
 const eventual=p.waitForEvent('download');await save.press('Enter');const download=await eventual;
 const unpack=spawnSync(process.env.SystemRoot+'/py.exe',['-3.12','-c',readZip,await download.path()],{encoding:'utf8',windowsHide:true});
 assert.equal(unpack.status,0,unpack.stderr);
 const contents=JSON.parse(unpack.stdout);
 assert.deepEqual(contents.changes,[]);assert.deepEqual(contents.text,[]);
 assert.equal(contents.new_rows.length,3);
 const unit=contents.new_rows.find(x=>x.table==='Unit'),board=contents.new_rows.find(x=>x.table==='UnitAbilityBoard'),ability=contents.new_rows.find(x=>x.table==='Skill');
 const beforeUnit=data.records['Unit:'+id].raw;
 const changedStats=structuredClone(beforeUnit.status);
 changedStats[2].mnd=12;changedStats[2].ama=20;
 assert.deepEqual(unit,{table:'Unit',copy_of:id,iname:id+'1',status:changedStats,limit:skill+'1'});
 assert.deepEqual(board,{table:'UnitAbilityBoard',copy_of:id,iname:id+'1'});
 assert.deepEqual(ability,{table:'Skill',copy_of:skill,iname:skill+'1',count:2,cost_ap:43,range_l:5});
 assert.deepEqual(posts,[wb+'/review-zip']);assert.deepEqual(await current(),before);assert.deepEqual(errors,[]);
 assert.equal(await(await fetch(wb+'/data')).text(),snapshot);
 console.log('Legacy Aerith flagless 2-copy / 5-proposal fixture: real checker, one ZIP member, exact values/IDs plus the paired native board; saved draft, Formation, Undo and original data byte-identical.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});