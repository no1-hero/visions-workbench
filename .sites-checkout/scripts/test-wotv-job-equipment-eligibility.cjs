const assert=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',id='UN_FF7_P_AERT';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];
 p.setDefaultTimeout(11000);p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 if(!process.env.WBTEST_LIVE)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.WB_JOB_CANDIDATE,contentType:'text/javascript'}));
 const d=await (await p.request.get(root+'/data')).json(),main=d.records['Job:JB_FF7_AERT'],rune=d.records['Job:JB_LW_MKN_WATER'];
 assert.deepEqual(main.raw.equips,[5,19,21,22]);
 assert.deepEqual(rune.raw.equips,[2,19,21,22]);
 assert(d.formationEquipment.AF_LW_ROD_007.eligible[id]);
 const tables=n=>JSON.parse(require('fs').readFileSync(path.join(process.env.TACTICIAN,'offline/extracted/masterparam',n+'.json'),'utf8')).items; const sword=tables('Artifact').find(x=>x.iname==='AF_LW_SWO_001'); assert.deepEqual(sword.cat,[2]);assert.equal(sword.equip,'AEC_SWORD');assert(!main.raw.equips.includes(sword.cat[0]));assert(rune.raw.equips.includes(sword.cat[0]));assert(!d.formationEquipment.AF_LW_SWO_001?.eligible[id]);
 await p.goto(root+'?unit='+id);
 const cat=p.getByRole('navigation',{name:'Kit editor sections'});
 if(!await cat.isVisible())await p.locator('#kitTab').click();
 const snapshot=()=>p.evaluate(()=>JSON.stringify({storage:{...localStorage},main:sourceFor('Job:JB_FF7_AERT').raw,rune:sourceFor('Job:JB_LW_MKN_WATER').raw}));
 const before=await snapshot();
 await cat.getByRole('button',{name:'Jobs',exact:true}).click();
 const section=p.getByRole('region',{name:'Equipment eligibility'}),tags=g=>section.getByRole('group',{name:g}).locator('[data-equip-class]').allTextContents();
 assert.deepEqual(await tags('Original main job equipment classes'),['Staff','Hat','Clothing','Accessory']);
 const jobs=p.getByRole('navigation',{name:'Assigned job slots'});
 await jobs.getByRole('button',{name:/Original main job/}).click();
 assert.deepEqual(await tags('Original main job equipment classes'),['Staff','Hat','Clothing','Accessory']);
 await jobs.getByRole('button',{name:/Subjob 2.*Rune Knight/}).click();
 assert.deepEqual(await tags('Subjob 2 equipment classes (reference only)'),['Sword','Hat','Clothing','Accessory']);
 assert.deepEqual(await tags('Original main job equipment classes'),['Staff','Hat','Clothing','Accessory']);
 await section.getByRole('button',{name:'Browse eligible equipment'}).click();
 const modal=p.getByRole('dialog',{name:/Aerith.*eligible equipment/i}),search=modal.getByRole('searchbox',{name:'Search eligible equipment'});
 await search.fill('AF_LW_ROD_007');
 assert.match(await modal.locator('[data-formation-gear="AF_LW_ROD_007"]').textContent(),/Sage.s Staff/i);
 await search.fill('AF_LW_SWO_001');
 assert.equal(await modal.locator('[data-formation-gear="AF_LW_SWO_001"]').count(),0);
 assert.match(await modal.textContent(),/No verified eligible items match/);
 assert.equal(await modal.getByRole('button',{name:'Equip to TEST'}).count(),0);
 await modal.getByRole('button',{name:'Close'}).click();
 await p.getByRole('button',{name:'Open skill set',exact:true}).click();
 const back=p.getByRole('button',{name:'Open job details',exact:true});await back.waitFor();
 await back.click();
 await section.getByRole('group',{name:'Subjob 2 equipment classes (reference only)'}).waitFor();
 assert.equal(await snapshot(),before);assert.deepEqual(errors,[]);
 console.log('PASS Jobs relationship, read-only Staff/Sword controls, Rune Knight Skill Sets round trip, unchanged jobs and localStorage');
 }finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

