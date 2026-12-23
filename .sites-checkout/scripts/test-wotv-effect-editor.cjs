const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',aert='UN_FF7_P_AERT',dpath=process.env.WBCAND;
const sourceId='BUFF_FF7_EC_AERT_A_01B_EN',guardId='BUFF_LW_TIM_M_1_T_2';
(async()=>{let body;
 if(!process.env.WBTEST_LIVE){const ctx={Response};vm.runInNewContext(fs.readFileSync(path.join(dpath,'worker/wotv-record-workbench-local.js'),'utf8')+';this.serve=wotvRecordWorkbenchPrototype',ctx);body=await(await ctx.serve(new URL(root+'/data'),{method:'GET'})).text();}
 const d=body?JSON.parse(body):await(await fetch(root+'/data')).json();
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{for(const width of [1440,390,320]){
 const p=await b.newPage({viewport:{width,height:850}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7000);
 if(body){await p.route(root+'?**',r=>r.fulfill({path:path.join(dpath,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(dpath,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));await p.route(root+'/data',r=>r.fulfill({body,contentType:'application/json'}));}
 const cat=()=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
 const store=()=>p.evaluate(rev=>JSON.parse(localStorage.getItem('workshop:tactician-ff7-draft:'+rev)||'{}'),d.revision);
 const filter=q=>p.getByRole('searchbox',{name:'Filter Effects records'}).fill(q);
 const open=async(id,rootLabel)=>{await filter(id);let tree=p.locator('.effect-tree-branch');if(rootLabel)tree=tree.filter({has:p.locator('summary').getByText(rootLabel,{exact:true})});await tree.locator('[data-kit-record="Buff:'+id+'"]').first().click();};
 for(const u of d.units){await p.goto(root+'?unit='+u.id);await cat();assert.equal(await p.locator('.effect-editor').count(),0);assert.equal(await p.locator('.effect-tree [aria-pressed="true"]').count(),0);assert.equal(await p.locator('.effect-tree-branch[open]').count(),0);assert.equal(await p.locator('#kitDetail h2').textContent(),'Choose an effect');
 const branch=p.locator('.effect-tree-branch').filter({has:p.locator('[data-kit-record]')}).first();await branch.locator('summary').click();await branch.locator('[data-kit-record]').first().click();assert(await p.locator('.effect-editor').isVisible());assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await p.goto(root+'?unit='+aert);await cat();
 await open(sourceId,'Reraise+');
 const ed=p.locator('.effect-editor');
 assert.equal(await ed.locator('.effect-lane h3').textContent(),'CT Up after Reviving');
 const val=ed.getByLabel('CT Up after Reviving · first source value',{exact:false}).first();
 assert.equal(await val.inputValue(),'100');await val.fill('101');await val.press('Tab');
 let s=await store(),rows=Object.values(s.draft||{});assert(s.variants?.[aert],JSON.stringify(s));const k=v=>Object.keys(s.copies).find(k=>s.copies[k].source===v);
 const leaf=k('Buff:'+sourceId),trigger=k('Buff:BUFF_FF7_EC_AERT_A_01B_2'),linked=k('Skill:SK_FF7_EC_AERT_A_01B_EN'),owner=k('Skill:SK_FF7_EC_AERT_A_01B');
 assert(leaf&&trigger&&linked&&owner);assert.equal(s.copies[leaf].iname,sourceId+'1');
 assert.equal(s.variants[aert].kit['Skill:SK_FF7_EC_AERT_A_01B'],owner);
 const ref=async(key,field,to)=>assert(await p.evaluate(({key,field,to})=>sourceFor(key).fields.some(f=>f.path[0]===field&&kitVal(key,f)===to),{key,field,to}));
 await ref(owner,'t_buffs',trigger);await ref(trigger,'id1',linked);await ref(linked,'t_buffs',leaf);await ref(leaf,'val1',101);
 assert(rows.every(x=>x.unit===aert&&x.key.startsWith('copy:')));
 assert.equal(rows.length,1);
 const originalTotal=Object.keys(s.copies).length;
 assert(Object.values(s.copies).some(x=>x.source==='UnitAbilityBoard:'+aert));
 await p.reload();await cat();await filter(sourceId+'1');await p.locator('.effect-tree [data-kit-record="'+leaf+'"]').first().click();
 assert.equal(await val.inputValue(),'101');await val.fill('102');await val.press('Tab');
 s=await store();assert.equal(Object.keys(s.copies).length,originalTotal);assert(Object.values(s.draft).some(x=>x.key===leaf&&x.after===102));
 await p.locator('#undoDraft').click();assert(Object.values((await store()).draft).some(x=>x.key===leaf&&x.after===101));
 await open(guardId,'Guard Haste');const def=ed.getByLabel('DEF Up while Haste is active · first source value',{exact:false}).first();
 assert.equal(await def.inputValue(),'5');await def.fill('6');await def.press('Tab');
 s=await store();rows=Object.values(s.draft);
 assert.equal(await def.inputValue(),'5');assert.match(await p.locator('#status').innerText(),/shared or unverified record/);
 assert.equal(rows.length,1);assert(!k('Buff:'+guardId));assert(!k('Skill:SK_LW_TIM_M_1'));
 const editorText=await ed.innerText();assert(!/Launcher type|\/ calculation|\bval11?\b/.test(editorText));assert.deepEqual(errors,[]);
 await p.close();console.log(width+'px: all 11 Effects editors; linked CT copy and Guard Haste branches verified; reload, reuse and undo passed');
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
