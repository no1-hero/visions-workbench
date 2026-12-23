
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',owner='UN_FF7_P_AERT',itm='AF_CLT_FF7_AERT_1',skill='SK_CLT_FF7_AERT_1',buff='BUFF_CLT_FF7_AERT_1';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:false}),errors=[];
 await p.route(/review-zip|download/i,r=>r.abort());
 p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const cat=n=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:n,exact:true});
 const tabs=p.getByRole('group',{name:'Unit dossier categories'});
 const data=await (await p.request.get(root+'/data')).json();
 const card=p.locator('.workbench-gear-card');
 for(const u of data.units){
   await p.goto(root+'?unit='+u.id);
   await tabs.getByRole('button',{name:'Equipment',exact:true}).click();
   assert.equal(await card.getAttribute('data-workbench-gear'),u.tmr);
   assert(await card.getByText('Trust Master Reward',{exact:true}).isVisible());
   const n=new Set(data.records['Artifact:'+u.tmr].fields.filter(f=>f.kind==='reference'&&f.target==='Skill').map(f=>f.before));
   assert.deepEqual(await card.locator('[data-gear-ability]').evaluateAll(x=>x.map(y=>y.dataset.gearAbility).sort()),[...n].sort(),u.name);
 }
 await p.goto(root+'?unit='+owner);
 await tabs.getByRole('button',{name:'Equipment',exact:true}).click();
 await card.getByText('Equipment navigation',{exact:true}).click();
 await card.getByRole('button',{name:'Open Equipment workspace'}).click();
 assert.equal(await card.getAttribute('data-workbench-gear'),itm);
 assert.match(await card.innerText(),/HP378|378/);
 const granted=card.locator('[data-gear-ability="'+skill+'"]');
 assert.match(await granted.innerText(),/Flowers' Protection/);
 await granted.getByText('Launcher effects and targeting',{exact:true}).click();
 assert.match(await granted.getByRole('region',{name:'Ability effects'}).innerText(),/Unit Attack Res/);
 const snapshot=()=>p.evaluate(()=>JSON.stringify({draft,copies,variants,formation}));
 const baseline=await snapshot();
 await granted.getByRole('button',{name:'Edit ability'}).click();
 await p.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();
 assert.equal(await snapshot(),baseline);
 const effect=granted.locator('[data-gear-effect="'+buff+'"]');
 await effect.getByRole('button',{name:'Edit linked effect in TEST'}).click();
 const dlg=p.getByRole('dialog'),val=dlg.locator('input[data-path=\'["val11"]\']');
 await val.fill('26');await dlg.getByRole('button',{name:'Save to TEST'}).click();
 assert(!(await dlg.isVisible()));
 const state=()=>p.evaluate(({owner,itm,skill,buff})=>{
    const v=variants[owner],graph=materializeFullFork(unit),u='Unit:'+copies[v.key].iname;
    const a=graph['Artifact:'+graph[u].trust],sk=graph['Skill:'+a.skl5[0]],by=graph['Buff:'+sk.t_buffs[0]];
    return {value:by.val11, trust:a.iname, ability:sk.iname, effect:by.iname,
     base:data.records['Buff:'+buff].raw.val11,links:reviewTestLinks(unit).issues,
     original:[data.records['Unit:'+owner].raw.trust,data.records['Artifact:'+itm].raw.skl5[0],data.records['Skill:'+skill].raw.t_buffs[0]]};
 },{owner,itm,skill,buff});
 const actual=await state();assert.equal(actual.value,26);assert.equal(actual.base,25);
 assert.deepEqual(actual.original,[itm,skill,buff]);assert.deepEqual(actual.links,[]);
 for(const [field,id] of [['trust',itm],['ability',skill],['effect',buff]]){assert(actual[field].startsWith(id));assert.notEqual(actual[field],id);}
 await p.reload();await cat('Equipment').click();assert.deepEqual(await state(),actual);
 const found=await p.evaluate(({itm,skill,buff})=>{
   const mat=materializeFullFork(unit),rows=workbenchDirectTestEdges(unit,mat);
   const useBuff=workbenchTestRelationships(unit,'Buff:'+buff,'incoming').rows;
   const useSkill=workbenchTestRelationships(unit,'Skill:'+skill,'incoming').rows;
   const outGear=workbenchTestRelationships(unit,'Artifact:'+itm,'outgoing').rows;
   const gearUse=workbenchTestRelationships(unit,'Artifact:'+itm,'incoming').rows;
   const shared=workbenchTestRelationships(data.units.find(u=>u.id!=='UN_FF7_P_AERT'),'Buff:'+buff,'incoming').rows;
   const panel=workbenchRecordRelationships('Buff:'+buff);panel.open=true;document.body.append(panel);panel.dispatchEvent(new Event('toggle'));
   return {useBuff,useSkill,outGear,gearUse,shared,rows:rows.length};
 },{itm,skill,buff});
 assert.equal(found.useBuff.length,1);
 assert.deepEqual(found.useBuff[0],{from:'Skill:'+actual.ability,to:'Buff:'+actual.effect,path:['t_buffs',0]});
 assert.equal(found.useSkill.length,5);
 assert(found.useSkill.every(e=>e.from==='Artifact:'+actual.trust&&e.to==='Skill:'+actual.ability));
 assert(found.outGear.some(e=>e.path[0]==='skl5'));
 assert(found.gearUse.some(e=>e.path[0]==='trust'));
 assert.deepEqual(found.shared,[]);
 await p.getByRole('region',{name:'Direct TEST links'}).getByText(/Used by in this TEST unit/).waitFor();
 assert.deepEqual(errors,[]);
 console.log('11 native TMR links, card and direct grant/effect editor verified. +25→+26 persisted only on the TEST gear chain; reciprocal exact TEST relationships and no shared assignment.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});

