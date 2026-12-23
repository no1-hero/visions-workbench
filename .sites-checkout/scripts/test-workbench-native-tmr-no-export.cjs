const {chromium}=require('playwright'),a=require('node:assert/strict');
const root=(process.env.WORKBENCH_TEST_ORIGIN||'http://127.0.0.1:4200')+'/_offline/wotv-record-workbench';
const uid='UN_FF7_P_AERT',sid='SK_CLT_FF7_AERT_1',item='AF_CLT_FF7_AERT_1';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.WORKBENCH_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(15000);
  const exports=[];const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route(/\/(review-zip|download(?:\/|$))/i,r=>{exports.push(r.request().url());return r.abort()});
  const page=await p.goto(root+'?unit='+uid);
  const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable TMR link round trip');
  await Promise.all([p.waitForURL(/\bpack=/),click(p,'Start edit pack')]);
  const read=async()=>{
    await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records);
    return p.evaluate(({uid,sid,item})=>{
   const src=data.records['Artifact:'+item].raw,skill=data.records['Skill:'+sid].raw;
   const v=variants[uid],material=v&&materializeFullFork(unit),draftUnit=material?.['Unit:'+copies[v.key]?.iname];
   const testArtifact=draftUnit&&material['Artifact:'+draftUnit.trust];
   const testSkill=testArtifact&&material['Skill:'+testArtifact.skl5[0]];
   const extra=Object.entries(data.formationEquipment).filter(([id])=>id!==item).length;
   return {src,skill,testArtifact,testSkill,draftUnit,extra};
  },{uid,sid,item});};
  const before=await read();
  await click(p.getByRole('group',{name:'Unit dossier categories'}),'Equipment');
  await click(p.locator('[data-gear-ability="'+sid+'"]'),'Edit ability');
  const d=p.locator('dialog[open]').last(),mp=d.locator('input[data-path=\'["cost_mp"]\']');
  const original=Number(await mp.inputValue());a.equal(original,before.skill.cost_mp);
  await mp.fill(String(original+1));await click(d,'Save to TEST');await d.waitFor({state:'hidden'});
  const after=await read();
  a.deepEqual(after.src,before.src);a.deepEqual(after.skill,before.skill);
  a.notEqual(after.testArtifact.iname,item);a.notEqual(after.testSkill.iname,sid);
  a.equal(after.testSkill.cost_mp,original+1);
  a.deepEqual(after.testSkill,{...before.skill,iname:after.testSkill.iname,cost_mp:original+1});
  const expected={...before.src,iname:after.testArtifact.iname};
  for(let i=1;i<=5;i++)expected['skl'+i]=[after.testSkill.iname];
  a.deepEqual(after.testArtifact,expected);
  await p.reload();
  a.deepEqual(await read(),after);
  await p.locator('#reviewTab').click();
  await p.getByRole('button',{name:/Discard proposal:.*(?:TP|Cost).*Flowers/i}).click();
  await p.reload();
  const restored=await read();
  a.deepEqual(restored.src,before.src);a.deepEqual(restored.skill,before.skill);
  a.equal(restored.testArtifact,undefined);a.equal(restored.testSkill,undefined);
  a.deepEqual(exports,[]);a.deepEqual(errors,[]);
  console.log('PASS build '+page.headers()['x-workshop-local-revision']+': Flowers’ Protection TEST copy and all five item links round-trip; discard prunes both; originals unchanged; no export.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
