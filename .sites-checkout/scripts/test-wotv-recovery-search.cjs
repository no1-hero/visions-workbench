const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{let body;
 if(!process.env.WBTEST_LIVE){
  const c=process.env.WBCAND,ctx={Response};vm.runInNewContext(fs.readFileSync(path.join(c,'worker/wotv-record-workbench-local.js'),'utf8')+';this.serve=wotvRecordWorkbenchPrototype',ctx);body=await(await ctx.serve(new URL(root+'/data'),{method:'GET'})).text();
 }
 const d=body?JSON.parse(body):await(await fetch(root+'/data')).json();
 const heal=Object.entries(d.recoverySearch.Skill).filter(([,v])=>v.healback).map(([id])=>id).sort();
 assert.deepEqual(heal,['SK_FF7_AERT_R_1','SK_FF7_TIFA_R_1','SK_LW_VIK_R_1']);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [1440,390,320]){
  const p=await b.newPage({viewport:{width,height:900}}),err=[];p.setDefaultTimeout(8500);p.on('pageerror',e=>err.push(e.message));
  if(body){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));await p.route(root+'/data',r=>r.fulfill({body,contentType:'application/json'}));}
  const effects=async id=>{await p.goto(root+'?unit='+id);await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click()};
  const search=p.getByRole('searchbox',{name:'Filter Effects records'}),tree=p.locator('.effect-tree');
  const groups=()=>tree.locator('.effect-tree-branch summary').allTextContents();
  const row=key=>tree.locator('[data-kit-record="'+key+'"]');
  await effects('UN_FF7_P_AERT');await search.fill('healbacks');assert.deepEqual(await groups(),['Reactionary Heal']);
  await row('Buff:BUFF_FF7_AERT_R_1').click();assert.match(await p.locator('#kitDetail').innerText(),/when taking Dmg/);
  await search.fill('heal on hit');assert.deepEqual(await groups(),['Drain Evocation']);
  assert.equal(await tree.locator('[data-kit-record]').count(),0);
  await search.fill('Reraise');assert((await groups()).some(n=>n.includes('Reraise')));
  await effects('UN_FF7_P_TIFA');await search.fill('HP recovery when taking damage');
  assert.deepEqual(await groups(),['Counter Chakra']);assert.equal(await row('Buff:BUFF_FF7_TIFA_R_1').count(),1);
  await effects('UN_NIER_P_N9TS');await search.fill('heal when attacked');assert.deepEqual(await groups(),['Fighting Spirit']);
  assert.equal(await row('Buff:BUFF_LW_VIK_R_1_T').count(),1);assert.equal(await row('Buff:BUFF_LW_VIK_R_1_T_2').count(),0);
  await search.fill('HP Absorb');assert((await groups()).includes('Drain Rush'));
  await tree.locator('[data-recovery-ability="Skill:SK_LW_MSW_M_1_SUB"]').click();
  const title=p.locator('#kitDetail h2');assert.equal(await title.textContent(),'Drain Rush');
  await effects('UN_NIER_P_N2TB');await search.fill('heal on hit');
  assert.deepEqual((await groups()).sort(),['Auto Absorb','Auto Absorb+']);
  assert.equal(await row('Buff:BUFF_NIER_N2TB_P_1').count(),1);
  await search.fill('healback');assert.equal((await groups()).length,0);
  await effects('UN_NIER_P_N2TB_01');await search.fill('healback');assert.equal((await groups()).length,0);
  assert.match(await tree.innerText(),/No matching effects in this unit/);
  await search.fill('Auto Repair');assert((await groups()).includes('Auto Repair'));
  assert.deepEqual(err,[]);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  console.log(width+'px: three healback abilities, separate HP Absorb, scoped tagged buffs, intrinsic absorb action link, and negatives verified');await p.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

