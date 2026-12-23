
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',owner='UN_FF7_P_AERT',itm='AF_CLT_FF7_AERT_1',skill='SK_CLT_FF7_AERT_1',buff='BUFF_CLT_FF7_AERT_1';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:950}}),errors=[];
 p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 if(!process.env.WBTEST_LIVE){const q=process.env.WBCAND;
   await p.route(root+'?**',r=>r.fulfill({path:path.join(q,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));
   await p.route(root+'/app.js',r=>r.fulfill({path:path.join(q,'scripts/wotv-tactician-workbench-client.js'),contentType:'application/javascript'}));
 }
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
 await card.getByRole('button',{name:'Open Equipment workspace'}).click();
 assert.equal(await card.getAttribute('data-workbench-gear'),itm);
 assert.match(await card.innerText(),/HP378|378/);
 const granted=card.locator('[data-gear-ability="'+skill+'"]');
 assert.match(await granted.innerText(),/Flowers' Protection/);
 await granted.getByText('Launcher effects and targeting',{exact:true}).click();
 assert.match(await granted.getByRole('region',{name:'Ability effects'}).innerText(),/Unit Attack Res/);
 const snapshot=()=>p.evaluate(()=>JSON.stringify({draft,copies,variants,formation}));
 const baseline=await snapshot();
 await granted.getByRole('button',{name:'Edit granted ability in TEST'}).click();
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
 await p.locator('#reviewTab').click();
 assert.match(await p.locator('.local-pack-check summary').innerText(),/needs review/i);
 await p.locator('.local-pack-check summary').click();
 assert.match(await p.locator('.local-pack-check').innerText(),/outside the current edit-pack scope/);
 await p.reload();await cat('Equipment').click();assert.deepEqual(await state(),actual);
 assert.deepEqual(errors,[]);
 console.log('11 native TMR links, card and direct grant/effect editor verified. +25→+26 persisted only on the TEST gear chain; original and pack gate unchanged.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});

