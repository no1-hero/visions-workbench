
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4200',root=origin+'/_offline/wotv-record-workbench';
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await browser.newPage({viewport:{width:1600,height:1050}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const data=await (await p.request.get(root+'/data')).json();
 const publicRay=await browser.newPage();await publicRay.goto(origin+'/pages/un-ff7-p-aert');
 const clean=s=>s.replace(/\s+/g,' ').trim();
 const read=async card=>card.evaluate(e=>({
   groups:[...e.querySelectorAll('.ability-archive-effect-group')].map(g=>({context:[...g.querySelectorAll('h5 .attack-tag')].map(x=>x.textContent),chips:[...g.querySelectorAll('li')].map(x=>[x.dataset.effectKind,x.querySelector('span')?.textContent,x.querySelector('strong')?.textContent,x.querySelector('small')?.textContent||''])})),
   fields:[...e.querySelectorAll('.ability-targeting figcaption > .unit-fields dt')].map(x=>[x.textContent,x.nextElementSibling.textContent]),
   tiles:[...e.querySelectorAll('.ability-tile-grid span')].map(x=>x.className),
 }));
 const publicAbility=(name)=>publicRay.locator('[data-skill-name='+JSON.stringify(name)+']').first();
 async function open(unit,name,tab,id){
   await p.goto(root+'?unit='+unit);
   const panel=p.locator('.unit-dossier-kit');
   if(tab)await p.getByRole('button',{name:new RegExp('^'+tab+'\\s*\\d*$')}).click();
   const row=id?panel.locator('[data-dossier-skill="'+id+'"]'):panel.locator('.unit-dossier-ability').filter({hasText:name}).first();
   await row.locator('summary').click();
   await row.locator('[data-state="ready"]').waitFor({state:'attached'});
   return row;
 }
 const ray=await open('UN_FF7_P_AERT','Ray of the Ancients','Active Abilities','SK_FF7_EC_AERT_C_01B');
 const ref=publicAbility('Ray of the Ancients');assert(await ref.count());
 const exact=await read(ray),reference=await read(ref);
 assert.deepEqual(exact.groups,reference.groups);
 assert.deepEqual(exact.groups,[{context:['On hit','Target'],chips:[['imperil','AP reduction','−20',''],['status','Immobilize','25% base chance','3 turns']]}]);
 assert.deepEqual(exact.fields,reference.fields);
 assert.equal(new Map(exact.fields).get('Range'),'4 tiles (plus)');
 assert.equal(new Map(exact.fields).get('Target Area'),'One tile per target');
 assert.equal(new Map(exact.fields).get('Range Height'),'2');
 assert.deepEqual(exact.tiles,reference.tiles);assert.equal(exact.tiles.length,169);
 assert.match(await ray.innerText(),/Launcher source/);
 const desc=await ray.locator('.record-description').innerText();assert.equal(clean(desc),clean(await ref.locator('[data-archive-ability-description]').first().innerText()));
 const snapshot=()=>p.evaluate(()=>JSON.stringify({draft,copies,variants,formation}));
 const initial=await snapshot();await ray.getByRole('button',{name:'Open in TEST editor'}).click();
 await p.getByRole('dialog').getByRole('button',{name:'Add target effect'}).waitFor();
 await p.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await snapshot(),initial);
 await ray.screenshot({path:process.env.WBCAND+'/ray-detail.jpg'});
 for(const [name,id,tab] of [['Healing Wind','SK_LB_FF7_AERT','Active Abilities'],['Normal Attack','SK_FF7_AERT_ATK','Active Abilities']]){
   const row=await open('UN_FF7_P_AERT',name,tab,id), native=publicAbility(name), x=await read(row), y=await read(native);
   assert.deepEqual(x.groups,y.groups,name+' effect groups');
   assert.deepEqual(x.tiles,y.tiles,name+' grid');
   assert.deepEqual(x.fields,y.fields,name+' labels');
 }
 await publicRay.goto(origin+'/pages/un-ff7-p-tifa');
 for(const [name,id,tab] of [['True Strike','SK_FF7_TIFA_S_1','Active Abilities'],['Poison Mist','SK_LW_NIN_M_3','Active Abilities'],['Shukuchi','SK_LW_NIN_P_2','Supports']]){
   const row=await open('UN_FF7_P_TIFA',name,tab,id), native=publicAbility(name), x=await read(row), y=await read(native);
   assert.deepEqual(x.groups,y.groups,name+' effect groups');
   assert.deepEqual(x.tiles,y.tiles,name+' grid');
   assert.deepEqual(x.fields,y.fields,name+' labels');
   if(name!=='True Strike')assert.equal(await row.getByRole('button',{name:'Open in TEST editor'}).count(),0,name+' is a shared subjob');
 }
 // Across the entire scoped set, every record must resolve successfully;
 // scope, revision, and method checks must not be bypassed by an unknown ID.
 const url=({id,u,rev=data.revision})=>root+'/ability-detail?'+new URLSearchParams({id,unit:u,revision:rev});
 const unique=new Map();
 for(const u of data.units)for(const k of u.records)if(k.startsWith('Skill:')&&!unique.has(k))unique.set(k,u.id);
 const jobs=[...unique],output=[];
 for(let i=0;i<jobs.length;i+=12)await Promise.all(jobs.slice(i,i+12).map(async ([key,u])=>{
   const id=key.slice(6),r=await p.request.get(url({id,u}));assert.equal(r.status(),200,id+': '+(r.ok()?'':(await r.text()).slice(0,180)));
   const j=await r.json();
   for(const k of ['effects','aim'])assert.equal(typeof j[k],'string',id);
   const skill=data.records[key].raw;
   if(![0,1].includes(skill.type))assert(!j.aim,id);
   if(j.aim.includes('ability-tile-grid'))assert.equal((j.aim.match(/<span class="tile-/g)||[]).length,169,id);
   output.push(j);
 }));
 assert((await p.request.get(url({id:'SK_FF7_EC_AERT_C_01B',u:'UN_FF7_P_TIFA'}))).status()===404);
 assert((await p.request.get(url({id:'SK_FF7_EC_AERT_C_01B',u:'UN_FF7_P_AERT',rev:'old'}))).status()===409);
 assert((await p.request.post(url({id:'SK_FF7_EC_AERT_C_01B',u:'UN_FF7_P_AERT'}))).status()===405);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({compared:['Ray of the Ancients','Healing Wind','Normal Attack','True Strike','Poison Mist','Shukuchi'],abilities:jobs.length,effects:output.filter(j=>j.effects).length,targeting:output.filter(j=>j.aim).length}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});

