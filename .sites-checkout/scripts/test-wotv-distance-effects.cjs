const {spawnSync}=require('node:child_process');
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',B='UN_FF7_P_BART',A='UN_FF7_P_AERT';
const ext='SkillExc:SKE_UES_2',buff='Buff:BUFF_UES_PYS_SHOT_01_C',linkFields=['id3','id4'],guard='Buff:BUFF_LW_TIM_M_1_T_2';
(async()=>{
 const d=await(await fetch(root+'/data')).json(),key='workshop:tactician-ff7-draft:'+d.revision;
 assert.deepEqual(linkFields.map(f=>d.records[buff].raw[f]),[d.records[ext].id,d.records[ext].id]);
 assert.equal(d.records[ext].raw.reduce_dmg_dist_min,4);assert.equal(d.records[ext].raw.reduce_dmg_dist_max,7);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of (process.env.WB_DISTANCE_ZIP?[1440,390]:[1440,390,320])){
 const p=await b.newPage({viewport:{width,height:900}}),err=[];p.setDefaultTimeout(8500);p.on('pageerror',e=>err.push(e.message));
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
 const review=()=>p.locator('#reviewTab').click(),reload=async()=>{await p.reload();await review()};
 const inspect=name=>p.locator('.review-unit').filter({has:p.getByRole('heading',{name:name+' (TEST)',exact:true})}).getByRole('region',{name:'Distance-effect check'});
 const issues=async name=>Number(await inspect(name).getAttribute('data-issues'));
 const issue=(name,t)=>inspect(name).locator('[data-distance-issue="'+t+'"]');
 const stored=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const write=v=>p.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key,v});
 const effects=()=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
 const find=q=>p.getByRole('searchbox',{name:'Filter Effects records'}).fill(q);
 await p.goto(root+'?unit='+B);
 await p.locator('#recordsTab').click();
 if(width<=730&&!(await p.locator('#recordSearch').isVisible())) await p.locator('#toggleIndex').click();
 await p.locator('#recordSearch').fill(buff.split(':')[1]);
 await p.locator('[data-record="'+buff+'"]').click();
 await p.getByRole('button',{name:'Copy source row',exact:true}).click();
 await review();assert.equal(await issues('Barret'),0);assert.match(await inspect('Barret').innerText(),/2 still use the original/);
 // A new selective draft uses both automatic copied links, not two manual rewires.
 await write({});await p.reload();await effects();await find(d.records[ext].id);
 await p.locator('.effect-tree [data-kit-record="'+ext+'"]').first().click();
 const selectiveMax=p.locator('.effect-editor').locator('input[data-path=\'["reduce_dmg_dist_max"]\']');
 await selectiveMax.fill('8');await selectiveMax.press('Tab');await review();
 assert.equal(await issues('Barret'),0);assert.match(await inspect('Barret').innerText(),/2 explicit links checked; 0 still use the original/);
 const copied=await p.evaluate(({ext,buff,fields})=>{
  const v=variants[unit.id],rows=materializeFullFork(unit);
  const ex=copies[v.kit[ext]].iname,be=copies[v.kit[buff]].iname;
  return {isSelective:v.copyOnWrite,ex,to:fields.map(f=>rows['Buff:'+be][f]),edited:rows['SkillExc:'+ex].reduce_dmg_dist_max,base:data.records[ext].raw.reduce_dmg_dist_max,manual:Object.values(draft).filter(x=>x.key===v.kit[buff]).length};
 },{ext,buff,fields:linkFields});
 assert(copied.isSelective);assert.deepEqual(copied.to,[copied.ex,copied.ex]);assert.equal(copied.edited,8);assert.equal(copied.base,7);assert.equal(copied.manual,0);
 if(process.env.WB_DISTANCE_ZIP){
   await reload();assert.equal(await issues('Barret'),0);
   const box=p.locator('.review-zip');
   await box.locator('summary').click();
   await box.getByLabel('Author',{exact:true}).fill('Disposable QA');
   await box.getByRole('button',{name:'Validate',exact:true}).click();
   const download=box.getByRole('button',{name:'Download ZIP locally'});
   try{await p.waitForFunction(()=>[...document.querySelectorAll('.review-zip button')].some(x=>x.textContent==='Download ZIP locally'&&!x.disabled),{},{timeout:30000});}
   catch{throw Error(await box.getByRole('status').innerText());}
   const [file]=await Promise.all([p.waitForEvent('download'),download.click()]);
   const proc=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await file.path()],{encoding:'utf8',windowsHide:true});
   assert.equal(proc.status,0,proc.stderr);
   const pack=JSON.parse(proc.stdout),effect=pack.new_rows.find(x=>x.table==='Buff'&&x.copy_of===buff.split(':')[1]);
   assert.deepEqual(pack.changes,[]);
   assert.deepEqual(pack.new_rows.find(x=>x.table==='SkillExc'&&x.iname===copied.ex),
     {table:'SkillExc',copy_of:ext.split(':')[1],iname:copied.ex,reduce_dmg_dist_max:8});
   assert(effect);assert.deepEqual(linkFields.map(k=>effect[k]),[copied.ex,copied.ex]);
   assert.deepEqual(err,[]);
   console.log(width+'px PASS Barret distance 7 -> 8, both TEST links and original verified, exact one-JSON ZIP');
   await p.close();continue;
 }
 // Verify previously saved, manually rewired drafts still report each kind of corruption.
 const seedLegacy=()=>p.evaluate(()=>{const k=allocateTestCopy(unit,'Unit:'+unit.id);if(!k)throw Error('Cannot create legacy fixture');variants[unit.id]={key:k,level:140,kit:{}};persist();paint();});
 await write({});await p.reload();await effects();await seedLegacy();await find(d.records[ext].id);
 await p.locator('.effect-tree [data-kit-record="'+ext+'"]').first().click();
 const max=p.locator('.effect-editor').locator(`input[data-path='["reduce_dmg_dist_max"]']`);
 assert.equal(await max.inputValue(),'7');await max.fill('8');await max.press('Tab');
 await review();assert.equal(await issues('Barret'),0);assert.match(await inspect('Barret').innerText(),/2 explicit links checked; 0 still use the original/);
 const good=await stored(),be=Object.keys(good.copies).find(k=>good.copies[k].source===buff),xe=Object.keys(good.copies).find(k=>good.copies[k].source===ext);
 const links=Object.entries(good.draft).filter(([,e])=>e.key===be&&linkFields.includes(e.path[0]));
 assert.equal(links.length,2);assert(links.every(([,e])=>e.after===xe));
 await reload();assert.equal(await issues('Barret'),0);
 const wrong=structuredClone(good);delete wrong.draft[links[0][0]];await write(wrong);await reload();
 assert.equal(await issue('Barret','split').count(),1);assert.equal(await issue('Barret','wrong').count(),1);assert.deepEqual(await stored(),wrong);
 const missing=structuredClone(good);delete missing.copies[xe];await write(missing);await reload();
 assert.equal(await issue('Barret','skipped').count(),1);assert.equal(await issue('Barret','wrong').count(),2);
 const detached=structuredClone(good);for(const [pk] of links)delete detached.draft[pk];
 await write(detached);await reload();assert.equal(await issue('Barret','detached').count(),1);
 const unnamed=structuredClone(good);delete unnamed.copies[xe].iname;await write(unnamed);await reload();
 assert.equal(await issues('Barret'),0);assert.deepEqual(await stored(),unnamed);
 assert.equal(await p.evaluate(({xe,id})=>copies[xe].iname===id,{xe,id:good.copies[xe].iname}),true);
 await p.evaluate(xe=>{delete copies[xe].iname;paintReview();},xe);
 assert.equal(await issue('Barret','missing-id').count(),1);
 await write(good);await p.goto(root+'?unit='+A);await effects();await seedLegacy();await find(d.records[guard].id);
 await p.locator('.effect-tree-branch').filter({has:p.locator('summary').getByText('Guard Haste',{exact:true})}).locator('[data-kit-record="'+guard+'"]').first().click();
 const def=p.locator('.effect-editor').locator(`input[data-path='["val1"]']`).first();
 await def.fill('6');await def.press('Tab');await review();
 assert.match(await inspect('Aerith').innerText(),/No explicit distance links/);assert.equal(await issues('Aerith'),0);assert.equal(await issues('Barret'),0);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(err,[]);
 console.log(width+'px: native shared extension, linked copy, split, missing, detached, missing TEST ID and non-distance control verified');await p.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

