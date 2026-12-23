const {chromium}=require('playwright');
const a=require('node:assert/strict');
const origin=process.env.WORKBENCH_TEST_ORIGIN||'http://127.0.0.1:4200';
const root=origin+'/_offline/wotv-record-workbench',seph='UN_FF7_P_SPRT',sid='SK_FF7_EC_SPRT_C_01B';
const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
(async()=>{
 let revision;
 for(let i=0;i<100;i++){
  const status=await fetch(origin+'/_offline/status').then(r=>r.json());
  if(status.build==='failed')throw Error('Workbench build failed');
  const app=await fetch(root+'/app.js',{cache:'no-store'});
  if(status.build==='ready'&&(await app.text()).includes('Unit skill sets using this job')){
   revision=app.headers.get('x-workshop-local-revision');break;
  }
  await new Promise(r=>setTimeout(r,1500));
 }
 a.ok(revision,'candidate UI not served');
 const browser=await chromium.launch({executablePath:process.env.WORKBENCH_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:false});
  const p=await ctx.newPage();p.setDefaultTimeout(15000);
  const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route(/\/(review-zip|download(?:\/|$))/i,r=>{exports.push(r.request().url());return r.abort()});
  await p.goto(root+'?unit='+seph);
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable native parity regression');
  await Promise.all([p.waitForURL(/\bpack=/),click(p,'Start edit pack')]);
  const menu=p.getByRole('group',{name:'Unit dossier categories'}),dialog=p.locator('dialog[open]').last();
  const field=dialog.locator('input[data-path=\'["barrier","val"]\']');
  const open=async()=>{
   const area=p.getByRole('navigation',{name:'Kit editor sections'});
   await click(area,'Abilities');
   const entry=p.locator('[data-kit-record="Skill:'+sid+'"]').first();
   const mobile=p.locator('.ability-mobile-browser');
   if(await mobile.isVisible()&&await mobile.getAttribute('open')===null)await mobile.locator(':scope > summary').click();
   await entry.click();
   await click(p.locator('#kitDetail'),'Edit ability');
  };
  const read=()=>p.evaluate(({seph,sid})=>{
   const key='Skill:'+sid,src=data.records[key].raw,draft=copies[variants[seph]?.kit?.[key]];
   const next=draft&&materializeFullFork(unit)?.['Skill:'+draft.iname];
   return {source:src.barrier,current:next?.barrier,nextID:draft?.iname,other:next&&Object.keys(src).filter(k=>!['iname','barrier'].includes(k)).filter(k=>JSON.stringify(src[k])!==JSON.stringify(next[k]))};
  },{seph,sid});
  await open();
  await click(dialog,'Effects');
  await dialog.getByText('Add effect or link a template',{exact:true}).click();
  await dialog.locator('[data-add-lane="t_buffs"]').click();
  await click(dialog,'Effect templates');
  const group=dialog.getByRole('group',{name:'Effect templates'});
  await group.getByRole('searchbox').fill('all damage');
  await click(group,'Barrier');
  a.equal(await field.inputValue(),'3');
  a.equal(await field.isVisible(),true);
  a.equal(await field.evaluate(x=>document.activeElement===x),true);
  await field.fill('4');
  await click(dialog,'Save to TEST');await dialog.waitFor({state:'hidden'});
  const saved=await read();
  a.equal(saved.source.val,3);a.deepEqual(saved.current,{...saved.source,val:4});
  a.deepEqual(saved.other,[]);
  await p.reload();await p.locator('#kitTab').click();
  a.deepEqual(await read(),saved);
  await open();await click(dialog,'Effects');await field.fill('3');await click(dialog,'Save to TEST');await dialog.waitFor({state:'hidden'});
  await p.reload();await p.locator('#kitTab').click();
  const reverted=await read();
  a.equal(reverted.source.val,3);if(reverted.current)a.deepEqual(reverted.current,reverted.source);
  console.log('PASS Sephiroth native barrier Type 3 / recipient code unchanged; 3 hits Ã¢â€ â€™ 4 Ã¢â€ â€™ 3 across reload, all other original Skill fields unchanged');
  let d=await fetch(root+'/data').then(r=>r.json());
  const sleep=d.formationEquipment['AF_LW_KAT_008'];
  a.deepEqual(sleep.grantTiers.map(x=>[x.id,x.tiers]),[['SK_LW_KAT_008_1',[1,2,3,4]],['SK_LW_KAT_008_5',[5]]]);
  const eligible=Object.keys(sleep.eligible)[0];
  await p.goto(root+'?unit='+eligible);
  const nav=p.getByRole('navigation',{name:'Kit editor sections'});
  await click(nav,'Equipment');await click(p,'Browse eligible gear');
  const gear=p.getByRole('dialog');await gear.getByRole('searchbox').fill('AF_LW_KAT_008');
  const item=gear.locator('[data-formation-gear="AF_LW_KAT_008"]');
  await item.getByText('Item attributes',{exact:true}).click();
  await item.getByText('Native granted abilities by rank',{exact:true}).click();
  for(const [gid,ranks] of [['SK_LW_KAT_008_1','1, 2, 3, 4'],['SK_LW_KAT_008_5','5']]){
   const result=item.locator('[data-gear-rank-grant="'+gid+'"]');
   a.ok((await result.innerText()).includes('Recorded ranks '+ranks));
   await result.getByText('Exact grant record',{exact:true}).click();
   a.ok((await result.innerText()).includes('Skill:'+gid));
  }
  console.log('PASS Purple Lightning: ranks 1Ã¢â‚¬â€œ4 vs 5 read-only Skill links preserved');
  await p.goto(root+'?unit=UN_FF7_P_AERT');await click(nav,'Jobs');
  const rank=p.locator('[data-job-rank-table]').first();await rank.getByText('View stats by job level',{exact:true}).click();
  await rank.locator('table').waitFor();
  const agi=await p.evaluate(()=>baseJobSubtotal('Unit:'+unit.id,'spd',false));
  a.ok(Number.isSafeInteger(agi));a.ok((await rank.innerText()).includes('AGI '+agi));
  a.match(await rank.innerText(),/Base \+ max jobs only/);
  console.log('PASS Aerith max-job subtotal exposes the verified AGI field');
  const cloud='UN_FF7_P_CLUD',nine='UN_NIER_P_N9TS',job='Job:JB_LW_MSW_THUN';
  await p.goto(root+'?unit='+cloud);
  await click(nav,'Jobs');
  await p.locator('.job-slots [data-kit-record="'+job+'"]').click();
  const uses=p.locator('.job-shared-board-uses');
  await uses.locator('summary').click();
  a.equal(await uses.locator('[data-shared-job-unit="'+cloud+'"]').getAttribute('data-shared-job-role'),'Subjob 2');
  const other=uses.locator('[data-shared-job-unit="'+nine+'"]');
  a.equal(await other.getAttribute('data-shared-job-role'),'Subjob 1');
  const beforeDraft=await p.evaluate(()=>JSON.stringify({draft,copies,variants}));
  await other.click();
  const set=p.locator('.assigned-skill-set');
  a.equal(await set.locator('[data-skill-set-role="Subjob 1"]').getAttribute('aria-pressed'),'true');
  await set.locator('[data-skill-set-slot="53"]').waitFor();
  a.equal(await set.locator('[data-skill-set-slot="45"]').count(),0);
  a.equal(await p.evaluate(()=>unit.id),nine);
  a.equal(await p.evaluate(()=>JSON.stringify({draft,copies,variants})),beforeDraft);
  await click(set,'Open job details');
  await p.locator('.job-shared-board-uses').waitFor();
  a.equal(await p.locator('.job-slots [data-kit-record="'+job+'"]').getAttribute('aria-pressed'),'true');
  a.equal(await p.locator('.assigned-job [data-job-board-unit="'+nine+'"]').getAttribute('data-job-board-group'),'2');
  console.log('PASS shared Job reciprocal links route Cloud and 9S to different exact unit-board groups without a write');
  const readOnly=await p.evaluate(()=>{
   const receiver=data.records['Skill:SK_LB_FF7_AERT'];const none=data.records['Skill:SK_UES_FF7_AERT'];
   return [[...abilityPresentationReferences(receiver).querySelectorAll('dd')].map(x=>x.textContent),[...abilityPresentationReferences(none).querySelectorAll('dd')].map(x=>x.textContent),effectLaneDisplay({type1:84,calc1:21,rate:25,turn:3,val1:5,val11:15},1,{rankRange:true}),effectLaneDisplay({type1:89,calc1:40,rate:200},1)];
  });
  a.deepEqual(readOnly[0],['LB/AERT','ef_FF07aert_LB1','Not recorded']);a.deepEqual(readOnly[1],Array(3).fill('Not recorded'));
  a.match(readOnly[2],/Poison 25% base chance \(3 turns\).*5.15% max HP per tick/);a.equal(readOnly[3],'');
  a.deepEqual(errors,[]);a.deepEqual(exports,[]);
  console.log('PASS Poison infliction vs immunity, native presentation vs missing fields. No exports. Build '+revision);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
