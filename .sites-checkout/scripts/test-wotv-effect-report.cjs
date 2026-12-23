const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',A='UN_FF7_P_AERT',owner='Skill:SK_UES_FF7_AERT',stats='Buff:BUFF_UES_FF7_AERT';
(async()=>{
 const d=await(await fetch(root+'/data')).json(),row=d.records[stats].raw;
 assert.deepEqual([row.type1,row.calc1,row.val1,row.val11,row.type2,row.calc2,row.val2,row.val21],[1,2,3,15,311,1,3,15]);
 assert.deepEqual(d.records[owner].raw.replace,[{skill_base:'SK_FF7_EC_AERT_A_01',skill_after:'SK_FF7_EC_AERT_A_01B'}]);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [1440,390,320]){
  const p=await b.newPage({viewport:{width,height:900}}),err=[];p.on('pageerror',e=>err.push(e.message));p.setDefaultTimeout(8500);
  if(process.env.WB_ASSIGN_SPLIT_APP)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.WB_ASSIGN_SPLIT_APP,contentType:'application/javascript'}));
  else if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
  await p.goto(root+'?unit='+A);
  const effects=()=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
  await effects();
  const section=p.locator('.effect-tree-branch').filter({has:p.locator('summary').getByText('Aerith Reincarnation Passive Ability',{exact:true})});
  await section.locator('summary').click();
  const pick=section.locator('[data-kit-record="'+stats+'"]');assert.match(await pick.innerText(),/^Direct effects: Max HP \(%\) \/ Area Attack Res$/);
  const upgrade=section.getByRole('button',{name:'Ability upgrade: Reraise → Reraise+',exact:true});assert(await upgrade.isVisible());
  await pick.click();
  const detail=p.locator('#kitDetail'),editor=detail.locator('.effect-editor');
  assert.match(await detail.locator('h2').textContent(),/Direct effects: Max HP.*Area Attack Res/);
  assert.equal(await detail.locator('.record-description').count(),0);
  assert.deepEqual(await editor.locator('.effect-lane h3').allTextContents(),['Max HP (%)','Area Attack Res']);
  assert.deepEqual(await editor.locator('.effect-lane input').evaluateAll(x=>x.map(y=>y.value)),['3','15','3','15']);
  assert.equal(await detail.locator('.ability-upgrades').count(),0,'Effects must not render an inline ability upgrade');
  await detail.getByRole('button',{name:/Open Aerith Reincarnation Passive Ability ability/}).click();
  const upgradeCard=detail.locator('.ability-upgrades');
  await upgradeCard.getByText('Show upgrade details',{exact:true}).press('Enter');
  assert.match(await upgradeCard.innerText(),/Adds CT Up after Reviving \(S\)[\s\S]*100 \/ 200[\s\S]*Raises revival HP/);
  await upgradeCard.getByRole('button',{name:'Open effect',exact:true}).first().click();
  assert.equal(await detail.locator('.effect-lane h3').first().textContent(),'CT Up after Reviving');
  assert.equal(await detail.locator('.ability-upgrades').count(),0);
  const find=p.getByRole('searchbox',{name:'Filter Effects records'});
  await find.fill(stats.slice(5));
  await section.locator('[data-kit-record="'+stats+'"]').waitFor();
  assert.equal(await p.locator('.effect-tree [data-effect-upgrade]').count(),0,'exact Buff searches never surface a neighboring upgrade');
  await find.fill('Ability upgrade Reraise');await upgrade.click();
  assert.match(await detail.locator('.ability-upgrades .upgrade-summary').first().textContent(),/Adds CT Up after Reviving/);
  // Same UI rule applies to another unit's direct buff plus replacement.
  await p.goto(root+'?unit=UN_FF7_P_CLUD');await effects();
  const other=await p.evaluate(()=>effectRoots().find(k=>{
   const s=sourceFor(k);
   return upgradePairs(k,s).length&&effectOutgoing(k).some(({to})=>sourceFor(to)?.table==='Buff');
  }));
  assert(other);
  const audit=await p.evaluate(()=>{
   let rooted=0,matched=0,invalid=0;
   for(const u of data.units){
     const previous=unit;unit=u;
     try{
       for(const k of u.records){
         const r=sourceFor(k);
         if(r.table==='Skill')for(const link of upgradePairs(k,r)){
           rooted++;const pair={skill_base:link.sourceBefore,skill_after:link.sourceAfter};
           if(!r.raw.replace.some(x=>x.skill_base===pair.skill_base&&x.skill_after===pair.skill_after))invalid++;
         }
         if(r.table==='Buff')for(const source of effectReportOwners(k)){
           matched++;
           if(!effectOutgoing(source).some(({f,to})=>to===k&&['s_buffs','t_buffs'].includes(f.path[0])))invalid++;
         }
       }
     }finally{unit=previous;}
   }
   return {rooted,matched,invalid};
  });
  assert(audit.rooted>0&&audit.matched>0);assert.equal(audit.invalid,0);
  const rootName=await p.evaluate(k=>recordPresentation(sourceFor(k)).name,other);
  await find.fill('Ability upgrade');
  const cloud=p.locator('.effect-tree-branch').filter({has:p.locator('summary').getByText(rootName,{exact:true})}).first();
  assert(await cloud.locator('[data-effect-upgrade]').count()>0);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(err,[]);
  console.log(width+'px: Aerith direct stat record and Reraise replacement separate; CT effect opens exact record; second-unit parity and layout pass');await p.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

