// Run against the canonical local server using an ephemeral desktop context.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4200',root=origin+'/_offline/wotv-record-workbench';
const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
const primary={elem_pri:1},fixed=n=>({elem:[n]});
const ray='SK_FF7_EC_AERT_C_01B',normal='SK_FF7_AERT_ATK',blade='SK_LW_MKN_WATR_S_1';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.WORKBENCH_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const errors=[];
  async function editor(uid,id,category=/^Active Abilities/){
   const p=await browser.newPage({viewport:{width:1440,height:925},acceptDownloads:false});
   p.setDefaultTimeout(9000);
   p.on('pageerror',e=>errors.push(e.stack));
   await p.route(/review-zip|download/i,r=>{errors.push(r.request().url());return r.abort()});
   const response=await p.goto(root+'?unit='+uid);
   const build=response.headers()['x-workshop-local-revision'];
   await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable damage fields '+id);
   await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
   const d=p.locator('dialog[open]').last(),tab=name=>click(d,name);
   const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   async function open(){
    await p.locator('#kitTab').click();
    await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:category}).click();
    if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
    await click(card,'Edit ability');await tab('Settings');
   }
   const chip=k=>d.locator('.test-edit-chips [data-chip="'+k+'"]');
   const field=k=>d.locator('[data-path*="'+k+'"]');
   const edit=async(name,value)=>{
    await d.locator('button[title="Edit '+name+'"]').click();
    const selector=d.locator('[data-inline-value][aria-label="'+name+'"]');
    await selector.selectOption(typeof value==='string'?value:JSON.stringify(value));
    await selector.blur();
   };
   const snap=()=>p.evaluate(()=>testTargetState());
   const material=()=>p.evaluate(id=>{
    const k='Skill:'+id,src=data.records[k].raw,kit=variants[unit.id]?.kit;
    const board=kit?.['UnitAbilityBoard:'+unit.id];
    const bindings=Object.values(draft).filter(d=>d.key===board&&d.before===id&&d.path[0]==='panels'&&d.path[2]==='value');
    if(bindings.length>1)throw Error('Ambiguous board edit');
    const c=copies[bindings[0]?.after??kit?.[k]];
    const next=c&&materializeFullFork(unit)?.['Skill:'+c.iname];
    return {src,next,owner:data.records['Unit:'+unit.id].raw.elem};
   },id);
   const save=async()=>{
    await tab('Save to TEST');
    if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
    await p.reload();await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
   };
   const assertSaved=async(element,type)=>{
    const {src,next}=await material();assert.ok(next);
    const expected={...src};
    delete expected.elem_pri;delete expected.elem;
    Object.assign(expected,element,{atk_det:type,iname:next.iname});
    assert.deepEqual(next,expected,id+' changed unrelated fields or retained a stale element');
   };
   await open();
   return {p,d,card,open,build,tab,field,chip,edit,snap,save,material,assertSaved};
  }
  {
   const {p,d,open,build,tab,field,chip,edit,snap,save,material,assertSaved,card}=await editor('UN_FF7_P_AERT',ray);
   const before=await snap(),source=await material();
   const inventory=await p.evaluate(()=>{
    const counts={skills:0,element:0,category:0};
    for(const r of Object.values(data.records).filter(x=>x.table==='Skill')){
     counts.skills++;
     const damage=[2,3].includes(r.raw.eff_type);
     const elements=r.fields.filter(f=>f.path[0]==='$element'),types=r.fields.filter(f=>f.path[0]==='atk_det');
     if(elements.length!==Number(damage)||types.length!==Number(damage&&Object.hasOwn(r.raw,'atk_det')))throw Error(r.id);
     if(!damage)continue;
     counts.element++;counts.category+=types.length;
     const f=elements[0];
     if(f.before!==workbenchElementValue(r.raw))throw Error(r.id);
     for(const choice of f.choices){
      const row=structuredClone(r.raw);
      applyWorkbenchElement(row,choice.value);
      if(workbenchElementValue(row)!==choice.value)throw Error(r.id);
      applyWorkbenchElement(row,f.before);
      if(conditionValueKey(row)!==conditionValueKey(r.raw))throw Error('Failed round trip '+r.id);
     }
    }
    return counts;
   });
   assert.deepEqual(inventory,{skills:407,element:167,category:166});
   console.log('PASS',build,'editor field inventory and element round trips',inventory);
   assert.deepEqual(source.owner,[6]);assert.equal(source.src.elem_pri,1);
   assert.equal(await chip('element').innerText(),'Water');
   for(const [n,label] of ['Non-elemental','Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'].entries()){
    await edit('Damage element',fixed(n));assert.equal(await chip('element').innerText(),label);
   }
   for(const [n,label] of ['No category (0)','Slash','Pierce','Strike','Missile','Magic'].entries()){
    await edit('Damage type',String(n));assert.equal(await chip('type').innerText(),label);
   }
   await tab('Cancel');assert.deepEqual(await snap(),before);await open();
   await edit('Damage type','1');await edit('Damage element',fixed(1));
   await tab('Review changes');
   const delta=d.locator('.ability-workspace-delta');
   assert.match(await delta.innerText(),/Magic → Slash/);
   assert.match(await delta.innerText(),/Use unit element → Fixed · Fire/);
   await edit('Review Damage type','2');await edit('Review Damage element',fixed(8));
   await tab('Sources & advanced');
   assert.equal(await d.locator('[data-test-field="atk_det"]').inputValue(),'2');
   assert.equal(await d.locator('[data-test-field="elem_pri / elem"]').inputValue(),JSON.stringify(fixed(8)));
   await save();await assertSaved(fixed(8),2);
   assert.deepEqual((await material()).src,source.src);assert.deepEqual((await material()).owner,[6]);
   await p.locator('#reviewTab').click();
   const review=await p.locator('#review').innerText();
   assert.match(review,/Fixed · Dark/);assert.match(review,/Pierce/);
   await p.locator('#kitTab').click();
   await click(p.locator('#kit'),'TEST kit');
   await open();assert.equal(await chip('element').innerText(),'Dark');assert.equal(await chip('type').innerText(),'Pierce');
   assert.match(await card.locator(':scope > summary').innerText(),/Dark[\s\S]*Pierce/);
   assert.doesNotMatch(await card.innerText(),/No linked status or buff effects/);
   assert.equal(await field('atk_type').inputValue(),'2');assert.equal(await field('atk_base').inputValue(),'3');
   await tab('Cancel');
   const snapshot=await p.evaluate(()=>buildPrivateFormationSnapshot(unit));
   const send=async patch=>{
    const payload=structuredClone(snapshot);
    Object.assign(payload.actions.find(x=>x.key==='Skill:'+ray).next,patch);
    const result=await p.evaluate(async snap=>{
     const res=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({privateFormation:{...snap,search:'',surface:'workbench-component'}})});
     return [res.status,res.ok?'':(await res.text()).slice(0,250)];
    },payload);
    assert.equal(result[0],patch?400:200,JSON.stringify([patch,result[1]]));
   };
   await send();
   for(const bad of [{elem_pri:1},{elem:[9]},{elem:[1,2]},{elem:[]},{elem:'1'},{elem:[null]},{atk_det:6},{atk_det:'1'},{atk_det:-1}])await send(bad);
   await open();await edit('Damage element',primary);await edit('Damage type','5');await save();
   const reverted=await material();if(reverted.next)await assertSaved(primary,5);
   await open();assert.equal(await chip('element').innerText(),'Water');
   assert.equal(await field('$element').inputValue(),JSON.stringify(primary));await tab('Cancel');
   console.log('PASS',build,'all values, Cancel, Review, exact saved row, Formation + 9 invalid payloads, restore');await p.close();
  }
  for(const [uid,id,element,type,category] of [
    ['UN_FF7_P_AERT',normal,fixed(0),4],
    ['UN_FF7_P_AERT',blade,primary,5],
    ['UN_FF7_P_BART','SK_FF7_EC_BART_C_02B',fixed(3),1],
    ['UN_FF7_P_BART','SK_FF7_BART_R_1',fixed(2),2,/^Reactions/],
    ['UN_NIER_P_N9TS','SK_NIER_N9TS_M_1_B',fixed(7),4],
    ['UN_FF7_P_AERT','SK_LW_MKN_S_3',fixed(4),3]
  ]){
   const {p,build,open,tab,field,edit,save,assertSaved,material}=await editor(uid,id,category);
   const {src}=await material();
   if(id===blade)assert.deepEqual(src.elem,[6]);
   if(id===normal)assert.ok(!('elem' in src)&&!('elem_pri' in src));
   await edit('Damage element',element);await edit('Damage type',String(type));await save();await assertSaved(element,type);
   await open();assert.equal(await field('$element').inputValue(),JSON.stringify(element));
   assert.equal(await field('atk_det').inputValue(),String(type));
   if(id===normal){
    await edit('Damage element',{});await save();await assertSaved({},type);
   }else await tab('Cancel');
   console.log('PASS',build,id,src.elem_pri||src.elem||'absent','→',element,'atk_det',src.atk_det,'→',type);
   await p.close();
  }
  const drain=await editor('UN_NIER_P_N9TS','SK_LW_MSW_S_3');
  assert.equal(await drain.field('atk_det').count(),0);
  assert.equal(await drain.field('$element').inputValue(),JSON.stringify(fixed(0)));
  await drain.p.close();
  const {p,field}=await editor('UN_FF7_P_AERT','SK_LB_FF7_AERT');
  for(const k of ['$element','atk_det'])assert.equal(await field(k).count(),0);
  assert.deepEqual(errors,[]);await p.close();console.log('PASS non-damage control, no script errors or downloads');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
