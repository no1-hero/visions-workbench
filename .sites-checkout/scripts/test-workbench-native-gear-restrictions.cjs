const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const raw=t=>JSON.parse(fs.readFileSync(path.join(process.env.WB_LAUNCHER,'offline/extracted/masterparam/'+t+'.json'),'utf8').replace(/^\uFEFF/,'')).items;
(async()=>{
const baseline=await(await fetch(root+'/data')).json(),candidate=process.env.WB_CANDIDATE;
const d=candidate?JSON.parse(fs.readFileSync(path.join(candidate,'data.json'),'utf8')):baseline;
const native=new Map(raw('Artifact').map(x=>[x.iname,x])),conditions=new Map(raw('ArtifactPassivesCondition').map(x=>[x.iname,x])),units=raw('Unit'),jobs=new Map(raw('Job').map(x=>[x.iname,x]));
let named=0,job=0;
for(const [id,item] of Object.entries(d.formationEquipment)){
 const r=native.get(id),rank=Array.from({length:6},(_,i)=>6-i).map(i=>r['skl'+i]).find(x=>x!==undefined)||[];
 const known=rank.map((sid,j)=>({sid,j,entry:item.grantTiers.find(g=>g.id===sid&&g.ordinal===j+1)})).filter(x=>x.entry?.name);
 a.equal(known.length,item.grants.length);
 for(const [i,g] of item.grants.entries()){
  const cond=conditions.get(r.passives_condition?.[known[i].j]);
  for(const [k,field,table] of [['units','unitCondition',new Set(units.map(u=>u.iname))],['mainjobs','mainJobCondition',jobs]]){
   const allowed=cond&&Object.keys(cond).sort().join(',')===['iname',k].sort().join(',')&&Array.isArray(cond[k])&&cond[k].length&&cond[k].every(v=>table.has(v));
   if(allowed){a.deepEqual(g[field],{id:cond.iname,allowed:cond[k]});if(k==='units')named++;else job++;}
   else a.equal(g[field],undefined);
  }
 }
}
a.equal(named,658);a.equal(job,132);
const names=JSON.parse(fs.readFileSync(path.join(process.env.WB_LAUNCHER,'offline/content/names.json'),'utf8').replace(/^\uFEFF/,'')).units;
const miche=units.find(u=>names[u.iname]?.name==='Miche'&&u.jobsets?.[0]==='JB_LW_BLM_FIRE'),mediena=units.find(u=>names[u.iname]?.name==='Mediena'&&u.jobsets?.[0]==='JB_LW_BLM_ICE');
a(miche&&mediena);const whale=native.get('AF_LW_ROD_032_6'),whaleCond=conditions.get(whale.passives_condition[0]);a(whaleCond.mainjobs.includes(miche.jobsets[0]));a(!whaleCond.mainjobs.includes(mediena.jobsets[0]));
a(jobs.get(miche.jobsets[0]).equips.some(x=>whale.cat.includes(x)));a(jobs.get(mediena.jobsets[0]).equips.some(x=>whale.cat.includes(x)));
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 for(const viewport of [{width:1003,height:638},{width:1440,height:900}]){
 const p=await b.newPage({viewport,acceptDownloads:false});p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route(/review-zip|download/i,r=>r.abort());
 if(candidate){
  await p.route(root+'/app.js',r=>r.fulfill({path:path.join(candidate,'app.js'),contentType:'application/javascript'}));
  // Preserve the production portrait enrichment; replace only condition metadata.
  await p.route(root+'/data',r=>r.fulfill({json:{...baseline,formationEquipment:d.formationEquipment}}));
 }
 const inspect=async(uid,id,expect)=>{
  await p.goto(root+'?unit='+uid);await p.locator('#kitTab').click();
  await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Equipment',exact:true}).click();
  const before=await p.evaluate(()=>localStorage.getItem(storeKey));
  await p.getByRole('button',{name:'Browse eligible gear',exact:true}).click();
  const dialog=p.getByRole('dialog');await dialog.getByRole('searchbox').fill(id);
  const item=dialog.locator('[data-formation-gear="'+id+'"]');await item.getByText('Item attributes',{exact:true}).click();
  const rows=item.locator('[data-gear-grant-state]');a.deepEqual(await rows.evaluateAll(nodes=>nodes.map(n=>n.dataset.gearGrantState)),expect);
  for(const row of await rows.all()){
   if(await row.locator('summary').count()){await row.getByText('Condition source',{exact:true}).click();a.match(await row.innerText(),/ArtifactPassivesCondition: APC_/);}
  }
  a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),before);
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
 };
 await inspect('UN_FF7_P_AERT','AF_LW_ROD_032_6',['nonmatch','nonmatch','unrestricted']);
 await inspect('UN_NIER_P_N2TA','AF_NIER_BSW_000_5',['applies','unrestricted']);
 await inspect('UN_FF7_P_CLUD','AF_NIER_BSW_000_5',['nonmatch','unrestricted']);
 await inspect('UN_FF7_P_SPRT','AF_FF7_KAT_000_5',['applies','unrestricted']);
 await inspect('UN_NIER_P_N2TB','AF_FF7_KAT_000_5',['nonmatch','unrestricted']);
 await inspect('UN_NIER_P_N2TB','AF_LW_KAT_018_5',['applies','unrestricted']);
 await inspect('UN_FF7_P_SPRT','AF_LW_KAT_018_5',['nonmatch','unrestricted']);
 await inspect('UN_FF7_P_AERT','AF_LW_ROD_007_6',['unrestricted','unrestricted','unrestricted']);
 await inspect('UN_FF7_P_SPRT','AF_LW_KAT_008_6',['unrestricted','unrestricted','unrestricted']);
 a.deepEqual(errors,[]);await p.close();console.log('PASS actual equipment picker native named, element and main-job nonmatch at',viewport.width);
 }
 console.log('PASS '+named+' named-unit + '+job+' main-job grant metadata exact native rows; Miche/Mediena native match/nonmatch outside browser cohort.');
}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
