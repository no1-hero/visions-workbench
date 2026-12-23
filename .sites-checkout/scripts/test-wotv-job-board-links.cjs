const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{
 const asset=await fetch(root+'/app.js'),build=asset.headers.get('x-workshop-local-revision');
 a.ok((await asset.text()).includes('function jobBoardAssignmentLinks'),'Jobs candidate not served yet');
 const data=await (await fetch(root+'/data')).json();
 const fixtures=[
  {uid:'UN_FF7_P_AERT',key:'JB_LW_MKN_WATER',group:3,role:'Subjob 2',width:1440},
  {uid:'UN_FF7_P_CLUD',key:'JB_LW_MSW_THUN',group:3,role:'Subjob 2',width:390},
  {uid:'UN_NIER_P_N9TS',key:'JB_LW_MSW_THUN',group:2,role:'Subjob 1',width:1440},
  {uid:'UN_FF7_P_AERT',key:'JB_FF7_AERT',group:1,role:'EX main job',width:390}
 ];
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const f of fixtures){
  const page=await b.newPage({viewport:{width:f.width,height:980}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
  await page.goto(root+'?unit='+f.uid);
  const state=()=>page.evaluate(()=>JSON.stringify({draft,copies,variants,formation}));
  await page.locator('.unit-dossier-editor').waitFor();const before=await state();
  await page.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Jobs',exact:true}).click();
  await page.locator('.job-slots [data-kit-record="Job:'+f.key+'"]').click();
  const scope=page.locator('.assigned-job .job-board-links');
  const nativeUnit=data.records['Unit:'+f.uid].raw;
  a.equal(nativeUnit.jobsets[f.group-1],f.key);
  a.equal(await scope.getAttribute('data-job-board-unit'),f.uid);
  a.equal(await scope.getAttribute('data-job-board-group'),String(f.group));
  await scope.locator('summary').press('Enter');
  const native=data.records['UnitAbilityBoard:'+f.uid].raw.panels.filter(x=>{
    const r=data.records['Skill:'+x.value]?.raw;
    return (x.get_job??x.applicable_job)===f.group&&x.panel_effect_type===1&&
      Boolean(r&&((r.type===1&&[1,2].includes(r.slot))||(r.type===2&&r.slot===4)||(r.type===3&&r.slot===3)));
  });
  const found=await scope.locator('[data-job-board-panel]').evaluateAll(els=>els.map(el=>[+el.dataset.jobBoardPanel,el.dataset.jobBoardSkill]));
  a.deepEqual(found.sort((x,y)=>x[0]-y[0]),native.map(x=>[x.panel_id,x.value]).sort((x,y)=>x[0]-y[0]));
  if(f.group===1)a.match(await scope.innerText(),/Links open the EX main job set/);
  const picked=found.at(-1);a.ok(picked);
  await scope.locator('[data-job-board-panel="'+picked[0]+'"]').press('Enter');
  const set=page.locator('.assigned-skill-set');
  a.equal(await set.locator('[data-skill-set-role="'+f.role+'"]').getAttribute('aria-pressed'),'true');
  const row=set.locator('[data-skill-set-slot="'+picked[0]+'"]');
  a.equal(await row.evaluate(el=>document.activeElement===el),true);
  a.equal(await row.getByRole('combobox').inputValue(),picked[1]);
  await set.getByRole('button',{name:'Open job details',exact:true}).press('Enter');
  a.equal(await page.locator('.job-slots [data-kit-record="Job:'+f.key+'"]').getAttribute('aria-pressed'),'true');
  a.equal(await state(),before);a.deepEqual(errors,[]);
  a.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log(build+' / '+f.width+'px PASS '+f.uid+' '+f.role+' → '+found.length+' exact board slots; keyboard focus and return; no draft changes');
  await page.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
