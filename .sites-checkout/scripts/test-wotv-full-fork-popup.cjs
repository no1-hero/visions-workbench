
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const id='UN_FF7_P_AERT';
(async()=>{
 const c=process.env.WBCAND, live=process.env.WBTEST_LIVE;
 let payload;
 if(!live){const api={Response};vm.runInNewContext(fs.readFileSync(path.join(c,'worker/wotv-record-workbench-local.js'),'utf8')+';this.serve=wotvRecordWorkbenchPrototype',api);payload=await(await api.serve(new URL(root+'/data'),{method:'GET'})).text();}
 const d=payload?JSON.parse(payload):await(await fetch(root+'/data')).json();
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  if(payload){
   await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));
   await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));
   await p.route(root+'/data',r=>r.fulfill({body:payload,contentType:'application/json'}));
  }
  await p.goto(root+'?unit='+id);
  const dossier=p.locator('.unit-dossier-editor');await dossier.waitFor();
  const seedLegacyFull=()=>p.evaluate(()=>{
 const u=unit,src='Unit:'+u.id;
 const key=allocateTestCopy(u,src);
 if(!key)throw Error('legacy unit fixture has no ID');
 const v=variants[u.id]={key,level:140,kit:{},fullFork:true};
 for(const source of forkGraph(u).keys())if(source!==src){const copy=allocateTestCopy(u,source);if(!copy)throw Error(source);v.kit[source]=copy;expectTestBinding(v,source,copy);}
 persist();paint();
});
  await seedLegacyFull();
  const dlg=p.getByRole('dialog');
  const opens=dossier.getByRole('button',{name:'Edit TEST stats'});
  const store=()=>p.evaluate(()=>JSON.stringify({draft,copies,variants,formation}));
  const before=await store();
  await opens.click();
  const field=dlg.locator('input[data-path=\'["status",2,"mnd"]\']');
  await field.fill('12');await p.keyboard.press('Escape');assert.equal(await store(),before);
  await opens.click();await field.fill('12');await dlg.getByRole('button',{name:'Save to TEST'}).click();
  if(await dlg.isVisible())throw Error(await dlg.locator('.test-edit-feedback').textContent());
  assert.equal(await p.evaluate(()=>Object.keys(draft).length),1);
  assert.match(await dossier.innerText(),/Aerith \(TEST\) · Lv. 140/);
  assert.deepEqual(JSON.parse(await store()).formation,JSON.parse(before).formation);
  const count=[];
  for(const u of d.units){
   await p.locator('#units').locator('[data-unit="'+u.id+'"]').click();
   if(u.id!==id)await seedLegacyFull();
   const x=await p.evaluate(()=>{
     const u=unit, us='Unit:'+u.id, bs='UnitAbilityBoard:'+u.id, v=variants[u.id], original=data.records[us].raw, board=data.records[bs].raw;
     const tally=fullForkStats(u), raw=materializeFullFork(u);
     if(!raw)return {error:document.querySelector('#status').textContent};
     const target=copies[v.key].iname, base=raw['Unit:'+target], next=raw['UnitAbilityBoard:'+target];
     const own=(table,id)=>Object.hasOwn(raw,table+':'+id);
     return {tally,sub:base.jobsets.slice(1),unchanged:original.jobsets.slice(1),boardSame:JSON.stringify(next.lines)===JSON.stringify(board.lines),allNodes:next.panels.length===board.panels.length,
       actual:next.panels.filter(p=>p.panel_effect_type===1&&[2,3].includes(p.get_job??p.applicable_job)).map(p=>p.value),
       shared:board.panels.filter(p=>p.panel_effect_type===1&&[2,3].includes(p.get_job??p.applicable_job)).map(p=>p.value),
       main:own('Job',base.jobsets[0])&&own('Job',base.ccsets[0].m),roots:own('Skill',base.atkskl)&&base.mstskl.every(id=>own('Skill',id))&&(!base.limit||own('Skill',base.limit))&&own('Artifact',base.trust),
       dream:own('UnitExStar',base.ex_star.id)&&own('UnitExStarSkillSet',base.ex_star.skill_set_id)&&own('UnitExStarReincarnation',base.ex_star.re_id)&&own('UnitExStarLvup',base.ex_star.lvup_item_id),
       source:original.status[2].mnd, cloned:base.status[2].mnd, paired:Object.keys(raw).filter(k=>k.startsWith('BuffCustomCondition:')).every(k=>own('Buff',raw[k].iname))};
   });
   assert(!x.error,u.name+': '+x.error);assert.deepEqual(x.tally.missing,[],u.name);
   assert.deepEqual(x.actual,x.shared,u.name);assert.deepEqual(x.sub,x.unchanged,u.name);
   assert(x.boardSame&&x.allNodes&&x.main&&x.roots&&x.dream&&x.paired,u.name+JSON.stringify(x));
   if(u.id===id){assert.equal(x.source,0);assert.equal(x.cloned,12);}
   count.push([u.name,x.tally.count]);
  }
  await p.goto(root+'?unit='+id);await dossier.waitFor();
  assert.deepEqual(await p.evaluate(()=>data.units.flatMap(u=>fullForkStats(u)?.missing||[u.id])),[]);
  assert.equal(await p.evaluate(()=>{
    const v=variants[unit.id],id=v.kit['UnitAbilityBoard:'+unit.id], saved=copies[id];
    delete copies[id];try{return reviewTestLinks(unit).issues.some(x=>x.type==='missing');}finally{copies[id]=saved;}
  }),true);
  assert.equal(await p.evaluate(()=>{
    const u=unit,sub=sourceFor('Unit:'+u.id).raw.jobsets[1],v=variants[u.id],r=sourceFor(v.key);
    const f=r.fields.find(x=>x.path[0]==='jobsets'&&x.path[1]===1);
    return stage(v.key,f.path,sourceFor(v.key).raw.jobsets[2],false)||Boolean(ensureTestTarget(u,'Job:'+sub));
  }),false);
  await opens.click();assert.equal(await field.inputValue(),'12');await dlg.getByRole('button',{name:'Cancel'}).click();
  await dossier.locator('[data-dossier-skill="SK_FF7_AERT_M_1"]').locator('summary').click();
  await dossier.locator('[data-dossier-skill="SK_FF7_AERT_M_1"]').getByRole('button',{name:'Open in TEST editor'}).click();
  assert(await dlg.isVisible());assert(await dlg.locator('input[data-path=\'["cost_mp"]\']').isVisible());await p.keyboard.press('Escape');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(count)); console.log('Desktop: full fork, native board links, exact shared subjobs, Dream, TMR, masteries, popup save/cancel and reload passed.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

