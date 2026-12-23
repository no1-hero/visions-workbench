const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const rows=[
 ['UN_NIER_P_N2TB','SK_LB_NIER_N2TB_B','SK_LB_NIER_N2TB_B_CH','SK_LB_NIER_N2TB','limit','QE_CH_NIER_N2TB2',75],
 ['UN_NIER_P_N9TS','SK_LB_NIER_N9TS_B','SK_LB_NIER_N9TS_B_CH','SK_LB_NIER_N9TS','limit','QE_CH_NIER_N9TS2',75],
 ['UN_FF7_P_TIFA','SK_FF7_TIFA_M_2_B','SK_FF7_EC_TIFA_C_02B','SK_FF7_TIFA_M_2','nested','SK_FF7_EC_TIFA_C_02',216],
];
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const [uid,id,owner,base,kind,gate,panel] of rows){
  const p=await b.newPage({acceptDownloads:false});p.setDefaultTimeout(10000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route(/review-zip|download/i,r=>r.abort());
  if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
  const ready=()=>p.waitForFunction(id=>typeof unit!=='undefined'&&unit.id===id,uid);
  const res=await p.goto(root+'?unit='+uid);await ready();
  const read=()=>p.evaluate(({id,owner,base,kind,panel,gate})=>{
   const v=variants[unit.id],m=v&&materializeFullFork(unit),native=k=>data.records['Skill:'+k]?.raw;
   const effective=k=>copies[v?.kit['Skill:'+k]]?.iname||k;
   const sourceBoard=data.records['UnitAbilityBoard:'+unit.id]?.raw;
   const liveBoard=m?.['UnitAbilityBoard:'+copies[v?.key]?.iname]||sourceBoard;
   const skill=k=>m?.['Skill:'+effective(k)]||native(k);
   const host=document.createElement('div');
   const pair=upgradePairs('Skill:'+owner,data.records['Skill:'+owner]).find(e=>e.sourceBefore===base);
   renderAbilityUpgrade(host,pair);
   const note=host.querySelector('[data-upgrade-route="'+kind+'"]');
   return {source:[native(id),native(owner),native(gate),sourceBoard.panels.find(p=>p.panel_id===panel)],
    routes:nativeUpgradeRouteProof(unit,owner),wrong:nativeUpgradeRouteProof(unit,base),
    result:skill(id),owner:skill(owner),grant:skill(gate),
    prior:skill(native(gate)?.replace?.find(e=>e.skill_after===owner)?.skill_base),
    board:liveBoard.panels.find(p=>p.panel_id===panel),note:note?.textContent,tooltip:note?.title,
   };
  },{id,owner,base,kind,panel,gate});
  const start=await read();a.equal(start.routes.length,1);a.deepEqual(start.wrong,[]);
  if(kind==='limit'){
   a.deepEqual(start.routes,[{kind,panel,level:15,item:'AB_OP_LB_3',quest:gate}]);
   a.match(start.note,/character quest required/i);a.ok(start.tooltip.includes(gate));
  }else{
   a.equal(start.routes[0].paths[0].through,gate);a.equal(start.routes[0].paths[0].panel,panel);a.match(start.note,/not proof/i);
  }
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable Native Upgrade QA');
  await Promise.all([p.waitForURL(/pack=/),p.getByRole('button',{name:'Start edit pack',exact:true}).click()]);await ready();
  await p.evaluate(id=>popupTestEditor('Skill:'+id,document.querySelector('#kitTab')),id);
  const d=p.locator('dialog[open]').last();
  await d.getByRole('button',{name:'Settings',exact:true}).click();
  const input=d.locator("input[data-path='[\"count\"]']"),before=await input.inputValue(),after=before==='1'?'2':'1';
  await input.fill(after);await d.getByRole('button',{name:'Save to TEST',exact:true}).click();
  if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
  await p.reload();await ready();const x=await read();
  a.equal(x.result.count,Number(after));a.notEqual(x.result.iname,id);a.notEqual(x.owner.iname,owner);
  a.deepEqual(x.source,start.source);
  a.deepEqual(x.owner.replace,start.owner.replace.map(e=>e.skill_base===base?{...e,skill_after:x.result.iname}:e));
  if(kind==='limit'){
   a.deepEqual(x.board,{...start.board,value:x.owner.iname});
  }else{
   a.notEqual(x.grant.iname,gate);a.deepEqual(x.board,{...start.board,value:x.grant.iname});
   a.notEqual(x.prior.iname,start.prior.iname);
   a.deepEqual(x.grant.replace,start.grant.replace.map(e=>e.skill_after===owner?{skill_base:x.prior.iname,skill_after:x.owner.iname}:e));
   a.deepEqual(x.prior.replace,start.prior.replace.map(e=>e.skill_base===base?{...e,skill_after:x.result.iname}:e));
  }
  await p.locator('#reviewTab').click();await p.getByRole('button',{name:/Discard proposal:.*Uses/i}).click();
  await p.reload();await ready();const restored=await read();
  a.deepEqual(restored.source,start.source);a.deepEqual(restored.result,start.result);
  a.deepEqual(restored.board,start.board);a.deepEqual(restored.owner,start.owner);
  a.deepEqual(errors,[]);console.log('PASS',res.headers()['x-workshop-local-revision'],uid,kind,'gate text, owned path, sibling links, reload and discard');
  await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
