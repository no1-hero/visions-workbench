const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await browser.newPage({viewport:{width:1440,height:925},acceptDownloads:false});
 const err=[];p.on('pageerror',e=>err.push(e.message));p.setDefaultTimeout(9000);
 await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 let id='SK_FF7_EC_AERT_C_01B';const uid='UN_FF7_P_AERT',res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data.records&&unit?.id);
 await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable scaling parity QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 await ready();
 const d=p.locator('dialog[open]').last();
 const open=async()=>{await p.evaluate(id=>{
   const k='Skill:'+id,bound=Object.keys(copies).find(x=>copies[x].source===k&&copies[x].unit===unit.id&&copies[x].externalSkillFor);
   popupTestEditor(bound||k,document.querySelector('#kitTab'),{nativeRows:bound||forkGraph(unit).has(k)?[]:nativePanelChoices(unit,k)});
 },id);await click(d,'Settings')};
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready()};
 const source=()=>p.evaluate(id=>structuredClone(data.records['Skill:'+id].raw),id);
 const actual=()=>p.evaluate(id=>{const k='Skill:'+id,c=copies[variants[unit.id]?.kit[k]]||Object.values(copies).find(x=>x.source===k&&x.unit===unit.id&&x.externalSkillFor);return c?materializeFullFork(unit)?.['Skill:'+c.iname]:data.records[k].raw},id);
 const formation=async(invalid=false)=>p.evaluate(async({id,invalid})=>{
   const snapshot=await buildPrivateFormationSnapshot(unit),action=snapshot.actions.find(x=>x.key==='Skill:'+id);
   if(!action)return [0,'No snapshot action'];
   if(invalid)action.next.eff_val1=-1;
   const r=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({privateFormation:{...snapshot,search:'',surface:'workbench-component'}})});
   return [r.status,invalid||!r.ok?(await r.text()).slice(0,500):'ok'];
 },{id,invalid});
 const graphCheck=async edited=>{
   const result=await p.evaluate(async iname=>{
     const graph=await buildKitEditorFormationSnapshot(unit);
     const response=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json','X-Workbench-Record-Graph':'1'},body:JSON.stringify({privateFormation:{...graph,search:'',surface:'workbench-component'}})});
     return [response.status,graph.kitEditorGraph.rows['Skill:'+iname],response.ok?'':(await response.text()).slice(0,300)];
   },edited.iname);
   a.equal(result[0],200,result[2]);a.deepEqual(result[1],edited);
 };
 const start=await source();
 await open();const select=d.locator('[data-path*="$specialScaling"]');
 const labels=await select.locator('option').allTextContents();
 a.ok(!labels.some(s=>/Reaction 102|Target AP damage/.test(s)),labels.join('|'));
 const opt=select.locator('option').filter({hasText:/Fixed HP damage/}).first();await select.selectOption({value:await opt.getAttribute('value')});
 const initial=d.getByRole('spinbutton',{name:'Fixed HP damage (initial rank)',exact:true}),max=d.getByRole('spinbutton',{name:'Fixed HP damage (max rank)',exact:true});
 a.equal(await initial.inputValue(),'1000');a.equal(await max.inputValue(),'1000');
 await max.fill('10000');await max.blur();
 await click(d,'Review changes');
 a.match(await d.locator('.test-edit-chips').innerText(),/10,000 fixed HP damage/i);
 a.doesNotMatch(await d.locator('.test-edit-chips').innerText(),/MAG-based|10100%/);
 a.match(await d.locator('[data-ability-workspace-zone="review"]').innerText(),/10,000 fixed HP damage/);
 await save();let x=await actual();a.deepEqual([x.atk_base,x.eff_val,x.eff_val1],[100,1000,10000]);a.equal(x.atk_formula,undefined);a.deepEqual(x.t_buffs,start.t_buffs);
 if(!process.argv[2]){
  await graphCheck(x);const good=await formation();a.equal(good[0],200,good[1]);
  const invalid=await formation(true);a.equal(invalid[0],400,invalid[1]);a.match(invalid[1],/Invalid fixed damage/);
 }
 await open();a.equal(await max.inputValue(),'10000');await select.selectOption({label:'Target AP absorption'});await save();x=await actual();
 a.deepEqual([x.atk_base,x.eff_type,x.eff_dst,x.eff_val,x.eff_val1],[60,3,2,-85,-75]);a.equal(x.atk_det,undefined);
 if(!process.argv[2]){const y=await formation();a.equal(y[0],200,y[1]);}
 for(const [label,base,delivery,dst] of [
  ['Target maximum HP damage',53,2,0],['Caster maximum HP absorption',52,3,0],
  ['Target TP absorption',56,3,1],['Target AP absorption',60,3,2]]){
   await open();await select.selectOption({label});
   const rank=d.locator('[data-fixed-rank=eff_val1]');
   await rank.fill('101');await click(d,'Save to TEST');a.ok(await d.isVisible());
   await click(d,'Cancel');a.deepEqual(await actual(),x);
   await open();await select.selectOption({label});await rank.fill('35');await rank.blur();
   a.match(await d.locator('[data-ability-workspace-zone="review"]').innerText(),/35%/);
   await save();x=await actual();
   a.deepEqual([x.atk_base,x.eff_type,x.eff_dst,x.eff_val1],[base,delivery,dst,-65]);
   for(const key of Object.keys(start))if(!/^(iname|atk_|eff_(val|type|dst))/.test(key))a.deepEqual(x[key],start[key],key);
   await open();a.equal(await rank.inputValue(),'35');await click(d,'Cancel');
   if(!process.argv[2]){await graphCheck(x);const result=await formation();a.equal(result[0],200,result[1]);}
   console.log('PASS',label,'invalid, cancel, 35%, reload, Formation');
 }
 await open();await select.selectOption({label:'Ordinary scaling / original formula'});await save();x=await actual(); delete x.iname;const orig=structuredClone(start);delete orig.iname; a.deepEqual(x,orig);
 a.deepEqual(await source(),start);a.deepEqual(err,[]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],'fixed 1000→10000, correct tags and Review, save/reload, AP absorption, exact revert, '+(process.argv[2]?'candidate browser':'live positive and negative Formation'));

 const pack=new URL(p.url()).searchParams.get('pack');
 for(const [owner,skill,base] of [
  [uid,'SK_LB_FF7_AERT',null],
  [uid,'SK_FF7_AERT_ATK',1],

  ['UN_FF7_P_CLUD','SK_LW_MSW_S_3',60],
  ['UN_FF7_P_SPRT','SK_LW_SWN_M_5',56],
  ['UN_NIER_P_ADAM','SK_LW_LAN_M_3',1],
  ['UN_FF7_P_CLUD','SK_FF7_CLUD_R_1',102]
 ]){
   id=skill;
   await p.goto(root+'?unit='+owner+'&pack='+encodeURIComponent(pack));await ready();
   a.equal(await p.evaluate(()=>unit.id),owner);
   console.log(skill,await p.evaluate(id=>[forkGraph(unit).has('Skill:'+id),nativePanelChoices(unit,'Skill:'+id).length],id));
   const original=await source();
   await open();
   if(base===null){a.equal(await select.count(),0);await click(d,'Cancel');continue;}
   if(base===102){
     await select.selectOption({label:'Reaction 102 \u00b7 HP damage'});
     a.ok(await d.locator('[data-fixed-rank=eff_val1]').isDisabled());
   }else if(base===1){
     a.equal(original.atk_base,1);
     if(owner!==uid)a.match(await d.locator('.test-edit-chips').innerText(),/ATK-based AP damage/);
     await select.selectOption({value:await opt.getAttribute('value')});
     await max.fill('10000');
   }else{
     const map=d.locator('[data-test-field="$specialScaling.eff_val1"]');
     await map.fill('31');await map.blur();
     a.equal(await d.locator('[data-fixed-rank=eff_val1]').inputValue(),'31');
   }
   await save();const edited=await actual();
   a.equal(edited.atk_base,base===1?100:base);
   if(base===60||base===56)a.equal(edited.eff_val1,-69);
   if(!process.argv[2])await graphCheck(edited);
   if(base!==102&&!process.argv[2]){const result=await formation();a.equal(result[0],200,result[1]);}
   await open();await select.selectOption({index:0});await save();
   const restored=await actual();a.deepEqual({...restored,iname:original.iname},original);
   console.log('PASS',skill,base===102?'reaction serialization + restore':'Formation + exact restore');
 }
 a.deepEqual(err,[]);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
