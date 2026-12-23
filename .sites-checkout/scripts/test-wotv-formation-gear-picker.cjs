
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',tifa='UN_FF7_P_TIFA',twoB='UN_NIER_P_N2TB',aerith='UN_FF7_P_AERT',heaven='AF_LW_KAT_004_1';
const launcher='F:/Users/Astranauta/Documents/ChatGPT/War of the Visions/WOTV Collection/Game data and tables/master game folder/Tactician Launcher/offline/extracted/masterparam';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:970}}),errors=[];p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
let d,q=process.env.WBCAND;
if(!process.env.WBTEST_LIVE){
 const ctx={URL,Response};vm.runInNewContext(fs.readFileSync(path.join(q,'worker/wotv-record-workbench-local.js'),'utf8')+';globalThis.api=wotvRecordWorkbenchPrototype;',ctx);
 const response=await ctx.api(new URL(root+'/data'),{method:'GET'});d=await response.json();
 await p.route(root+'?**',r=>r.fulfill({path:path.join(q,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));
 await p.route(root+'/app.js',r=>r.fulfill({path:path.join(q,'scripts/wotv-tactician-workbench-client.js'),contentType:'application/javascript'}));
 await p.route(root+'/data',r=>r.fulfill({json:d}));
}else d=await (await p.request.get(root+'/data')).json();
assert.equal(d.revision,'bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17');
assert(d.formationEquipmentProof.files['offline/extracted/masterparam/ArtifactEquipCondition.json'].sha256);
const gear=d.formationEquipment;
assert(gear[heaven].eligible[twoB]);assert(!gear[heaven].eligible[tifa]);assert(!gear[heaven].eligible[aerith]);
const get=name=>new Map(JSON.parse(fs.readFileSync(path.join(launcher,name+'.json'),'utf8').replace(/^\uFEFF/,'')).items.map(r=>[r.iname,r]));
const artifacts=get('Artifact'),conditions=get('ArtifactEquipCondition'),jobs=get('Job'),units=get('Unit');
for(const [id,row] of Object.entries(gear)){
 const artifact=artifacts.get(id),restrict=conditions.get(artifact.equip);
 assert.equal(row.trust,Boolean(artifact.trust),id);
 assert.deepEqual(Object.keys(row.eligible).sort(),d.units.map(u=>units.get(u.id)).filter(u=>{
   const main=jobs.get(u.jobsets[0]);if(!artifact.cat.some(c=>main.equips.includes(c)))return false;
   if(!artifact.equip)return true;
   if(!restrict||Object.keys(restrict).some(k=>!['iname','jobs','units','sex'].includes(k)))return false;
   const roots=new Set();
   for(const k of [main.iname,...(u.ccsets||[]).map(c=>c.m)]){
     let j=jobs.get(k);while(j&&!roots.has(j.iname)){roots.add(j.iname);j=jobs.get(j.origin);}
   }
   return (restrict.units?.length?restrict.units.includes(u.iname):true)&&
     (restrict.jobs?.length?restrict.jobs.some(j=>roots.has(j)):true)&&
     (restrict.sex===undefined||restrict.sex===u.sex);
 }).map(u=>u.iname).sort(),id);
}
const nav=p.getByRole('navigation',{name:'Kit editor sections'}),dialog=p.getByRole('dialog');
await p.goto(root+'?unit='+tifa);
await nav.getByRole('button',{name:'Equipment',exact:true}).click();
await p.getByRole('button',{name:'Browse eligible gear',exact:true}).click();
await dialog.getByRole('searchbox').fill('Heaven');
assert.equal(await dialog.locator('[data-formation-gear="'+heaven+'"]').count(),0);
assert.equal(await dialog.getByRole('button',{name:'Equip to TEST',exact:true}).count(),0);
await dialog.getByRole('button',{name:'Close',exact:true}).click();
await p.goto(root+'?unit='+twoB+'&formation=1');
await p.getByRole('button',{name:'Create Lv. 140 TEST',exact:true}).click();
await p.getByRole('button',{name:'Choose TEST gear',exact:true}).click();
const search=dialog.getByRole('searchbox',{name:'Search eligible equipment'});
await search.fill("Heaven's Cloud +1");
const item=dialog.locator('[data-formation-gear="'+heaven+'"]');
await item.getByText('Item attributes',{exact:true}).click();
assert.match(await item.innerText(),/Weapon.*Main-job equipment class/s);
await item.getByRole('button',{name:'Equip to TEST',exact:true}).click();
assert.match(await dialog.innerText(),/Currently selected: Heaven's Cloud \+1/);
await dialog.getByRole('button',{name:'Equipment 2',exact:true}).click();
assert(await item.getByRole('button',{name:'In another slot',exact:true}).isDisabled());
await dialog.getByRole('button',{name:'TMR',exact:true}).click();
assert.equal(await item.count(),0);
await search.fill('YoRHa Combat Goggles');
const tmr=d.units.find(u=>u.id===twoB).tmr;
await dialog.locator('[data-formation-gear="'+tmr+'"]').getByRole('button',{name:'Equip to TEST',exact:true}).click();
await dialog.getByRole('button',{name:'Close',exact:true}).click();
assert.match(await p.locator('.form-slot').first().innerText(),/Equipment 1: Heaven's Cloud \+1/);
const first=await p.evaluate(()=>({slot:formation[0],edits:Object.keys(draft).length,base:data.records['Unit:UN_NIER_P_N2TB'].raw.trust}));
assert.equal(first.slot.gear.gear1,heaven);assert.equal(first.slot.tmr,tmr);assert.equal(first.edits,0);assert.equal(first.base,tmr);
await p.reload();assert.match(await p.locator('.form-slot').first().innerText(),/Heaven's Cloud \+1/);
assert.equal(await p.getByRole('combobox',{name:'TMR in slot 1'}).inputValue(),tmr);
await p.getByRole('button',{name:'Swap with 2',exact:true}).first().click();
assert.match(await p.locator('.form-slot').nth(1).innerText(),/Heaven's Cloud \+1/);
await p.locator('#undoDraft').click();assert.match(await p.locator('.form-slot').first().innerText(),/Heaven's Cloud \+1/);
await p.locator('.form-slot').first().getByRole('button',{name:'Choose TEST gear'}).click();
await dialog.getByRole('button',{name:'Clear this slot',exact:true}).click();
assert.match(await dialog.innerText(),/Currently selected: None/);
assert.deepEqual(errors,[]);
console.log(Object.keys(gear).length+' exact scoped gear rows across 11 units. Named rule matrix, 2B vs Tifa katana, attribute link, ordinary/TMR separation, duplicate block, reload, swap, undo, and no pack edits passed.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

