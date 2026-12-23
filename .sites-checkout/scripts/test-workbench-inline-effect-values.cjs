const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin=process.env.WORKBENCH_TEST_ORIGIN||'http://127.0.0.1:4200';
const root=origin+'/_offline/wotv-record-workbench', uid='UN_FF7_P_AERT';
const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
(async()=>{
 let rev;
 for(let i=0;i<90;i++){
  const s=await fetch(origin+'/_offline/status').then(r=>r.json());
  if(s.build==='failed')throw Error('Build failed');
  const app=await fetch(root+'/app.js',{cache:'no-store'});
  if(s.build==='ready'&&(await app.text()).includes('An upgrade needs its own activation route')){rev=app.headers.get('x-workshop-local-revision');break;}
  await new Promise(r=>setTimeout(r,1600));
 }
 a.ok(rev,'candidate not ready');
 const b=await chromium.launch({executablePath:process.env.WORKBENCH_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const p=await b.newPage({viewport:{width:Number(process.env.TEST_WIDTH||1440),height:925},acceptDownloads:false});p.setDefaultTimeout(14000);
  const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route(/\/(review-zip|download(?:\/|$))/i,r=>{exports.push(r.request().url());return r.abort()});
  await p.goto(root+'?unit='+uid);
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable inline effect regression');
  await Promise.all([p.waitForURL(/\bpack=/),click(p,'Start edit pack')]);
  const d=p.locator('dialog[open]').last(),menu=p.getByRole('group',{name:'Unit dossier categories'});
  const open=async id=>{
   await menu.getByRole('button',{name:/^Active Abilities/}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   await click(c,'Edit ability');await click(d,'Effects');
  };
  await open('SK_LB_FF7_AERT');
  const effect=(id,key)=>d.locator('[data-effect-record="Buff:BUFF_LB_FF7_AERT_'+id+'"] [data-effect-value="'+key+'"]');
  const heal=effect(1,'val11'),turn=effect(2,'turn');
  const snapshot=()=>p.evaluate(()=>testTargetState());
  const before=await snapshot();
  a.equal(await heal.inputValue(),'310');a.equal(await turn.inputValue(),'3');
  const heading=d.locator('[data-effect-record="Buff:BUFF_LB_FF7_AERT_1"] > strong');
  await click(heading,'310');
  const sentence=heading.getByRole('spinbutton');
  await sentence.fill('305');
  a.equal(await heal.inputValue(),'305');a.ok(await sentence.evaluate(x=>x===document.activeElement));
  await turn.fill('0');
  await click(d,'Save to TEST');a.equal(await snapshot(),before);a.ok(await turn.evaluate(x=>document.activeElement===x));
  await turn.fill('4');await click(d,'Review changes');
  a.match(await d.innerText(),/310 → 305/);a.match(await d.innerText(),/3 → 4/);
  await click(d,'Cancel');a.equal(await snapshot(),before);
  await open('SK_LB_FF7_AERT');a.equal(await heal.inputValue(),'310');a.equal(await turn.inputValue(),'3');
  const chip=d.locator('.test-edit-chips [data-chip=heal]');
  await chip.locator('button').click();
  await chip.locator('input').fill('304');
  const defense=d.locator('[data-effect-record="Buff:BUFF_LB_FF7_AERT_2"] > strong');
  await click(defense,'3');
  await defense.getByRole('spinbutton').fill('4');
  a.equal(await turn.inputValue(),'4');a.equal(await heal.inputValue(),'304');
  await click(d,'Review changes');
  const delta=d.locator('.ability-workspace-delta li').filter({hasText:'310 → 304'});
  await delta.locator('button').click();
  await d.locator('.ability-workspace-delta input').fill('305');
  await click(d,'Settings');await click(d,'Effects');a.equal(await heal.inputValue(),'305');
  await click(d,'Save to TEST');
  if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
  await p.reload();await open('SK_LB_FF7_AERT');
  a.equal(await heal.inputValue(),'305');a.equal(await turn.inputValue(),'4');
  a.deepEqual(await p.evaluate(()=>{
    const x=materializeFullFork(unit),k=variants[unit.id].kit['Skill:SK_LB_FF7_AERT'];
    const ids=x['Skill:'+copies[k].iname].t_buffs;
    return [x['Buff:'+ids[0]].val11,x['Buff:'+ids[1]].turn,data.records['Buff:BUFF_LB_FF7_AERT_1'].raw.val11,data.records['Buff:BUFF_LB_FF7_AERT_2'].raw.turn];
  }),[305,4,310,3]);
  await click(d,'Cancel');
  await open('SK_FF7_EC_AERT_C_01B');
  const attackBefore=await snapshot(),text=d.locator('.record-description');
  a.match(await d.locator('[data-effect-record]').first().innerText(),/Shared source/);
  const status=d.locator('[data-effect-record]').filter({hasText:'Immobilize'});
  await click(status.locator(':scope > strong'),'25');
  await status.locator('strong input').fill('40');
  a.equal(await status.locator('[data-effect-value=rate]').inputValue(),'40');
  await text.locator('button').click();await text.locator('textarea').fill('Temporary ability wording');
  await click(d,'Text');
  a.equal(await d.locator('[data-test-ability-description]').inputValue(),'Temporary ability wording');
  const cost=d.locator('.test-edit-chips [data-chip=ap]');
  await cost.locator('button').click();await cost.locator('input').fill('21');
  await click(d,'Settings');
  a.equal(await d.locator('input[data-path*=cost_ap]').inputValue(),'21');
  await click(d,'Cancel');a.equal(await snapshot(),attackBefore);
  a.deepEqual(errors,[]);a.deepEqual(exports,[]);
  console.log('PASS',rev,'Healing Wind inline values, invalid duration, cancel, review, save and reload');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
