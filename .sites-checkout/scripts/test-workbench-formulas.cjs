const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin='http://127.0.0.1:4200';
const root=origin+'/_offline/wotv-record-workbench', uid='UN_FF7_P_AERT';
const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
(async()=>{
 let rev;
 for(let i=0;i<90;i++){
  const s=await fetch(origin+'/_offline/status').then(r=>r.json());
  if(s.build==='failed')throw Error('Build failed');
  const app=await fetch(root+'/app.js',{cache:'no-store'});
  if(s.build==='ready'&&(await app.text()).includes('drawFormula')){rev=app.headers.get('x-workshop-local-revision');break;}
  await new Promise(r=>setTimeout(r,1600));
 }
 a.ok(rev,'candidate not ready');
 const b=await chromium.launch({executablePath:process.env.WORKBENCH_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const p=await b.newPage({viewport:{width:Number(process.env.TEST_WIDTH||1440),height:925},acceptDownloads:false});p.setDefaultTimeout(6000);
  const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route(/\/(review-zip|download(?:\/|$))/i,r=>{exports.push(r.request().url());return r.abort()});
  const served=await p.goto(root+'?unit='+uid);
  a.equal(served.headers()['x-workshop-local-revision'],rev);
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable page regression');
  await Promise.all([p.waitForURL(/\bpack=/),click(p,'Start edit pack')]);
  const d=p.locator('dialog[open]').last(),menu=p.getByRole('group',{name:'Unit dossier categories'});
  const open=async id=>{
   await menu.getByRole('button',{name:/^Active Abilities/}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   await click(c,'Edit ability');await click(d,'Effects');
  };
  const id='SK_FF7_EC_AERT_C_01B',tab=name=>click(d,name);
  const field=key=>d.locator('[data-path]').filter({visible:true}).and(d.locator('[data-path*="'+key+'"]')).first();
  const source=key=>d.locator('[data-test-field="'+key+'"]');
  const edit=async(name,value)=>{
    await d.locator('button[title="Edit '+name+'"]').click();
    const input=d.locator('[data-inline-value][aria-label="'+name+'"]');
    if(await input.evaluate(x=>x.tagName==='SELECT'))await input.selectOption(value);
    else await input.fill(value);
    await input.blur();
  };
  const save=async()=>{
    await tab('Save to TEST');
    if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
    await p.reload();await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
  };
  const state=()=>p.evaluate(()=>testTargetState());
  const notes=d.locator('[data-formula-notes]');
  const formula=d.locator('select[data-path]').and(d.locator('[data-path*=atk_formula]'));
  const read=()=>p.evaluate(id=>{
    const k='Skill:'+id,c=copies[variants[unit.id].kit[k]];
    return materializeFullFork(unit)['Skill:'+c.iname];
  },id);
  await open(id);await tab('Settings');
  a.match(await notes.innerText(),/MAG.*30%.*DEX.*20%.*AGI.*10%.*Luck/);
  a.match((await formula.locator('option').allTextContents()).join(' / '),/Type 0 · Weighted DEX\/AGI\/Luck/);
  a.match((await formula.locator('option').allTextContents()).join(' / '),/Type 1 · ATK\/MAG with T1 parameter/);
  const initial=await state();
  await edit('Formula T2','999');await tab('Save to TEST');
  a.ok(await d.isVisible());await tab('Cancel');a.deepEqual(await state(),initial);
  await open(id);await tab('Settings');
  await edit('Formula scaling stat','1');
  await edit('Formula T1','35');await edit('Formula T2','15');await edit('Formula T3','5');
  await tab('Review changes');await edit('Review Formula T2 value','10');
  await save();
  const weighted=await read();
  a.deepEqual([weighted.atk_base,weighted.atk_formula,weighted.atk_formula_t1,weighted.atk_formula_t2,weighted.atk_formula_t3,weighted.atk_det,weighted.atk_type],[1,0,35,10,5,5,2]);
  await open(id);await tab('Settings');
  await formula.selectOption('1');
  a.match(await notes.innerText(),/ATK[\s\S]*T1 stored value: 20/);
  a.match(await notes.innerText(),/Confirmed Type 1 rule: T1 is a percentage bonus to base ATK\/MAG/);
  a.match(await notes.innerText(),/T1=20 gives 120% of base ATK\/MAG.*current T1=20 gives 120%/);
  a.doesNotMatch(await notes.innerText(),/200%/);
  await edit('Formula T1 parameter','25');await save();
  const bonus=await read();
  a.equal(bonus.atk_formula,1);a.equal(bonus.atk_formula_t1,25);
  a.ok(!('atk_formula_t2' in bonus||'atk_formula_t3' in bonus));
  await open(id);await tab('Settings');a.match(await notes.innerText(),/T1 stored value: 25/);a.match(await notes.innerText(),/current T1=25 gives 125%/);await tab('Cancel');
  const results=await p.evaluate(async()=>{
    const snap=await buildPrivateFormationSnapshot(unit),results=[];
    for(const patch of [{},{atk_formula_t2:15},{atk_formula_t1:999},{atk_formula:3}]){
     const z=structuredClone(snap);Object.assign(z.actions[0].next,patch);
     const res=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({privateFormation:{...z,surface:'workbench-component',search:''}})});
     results.push(res.status);
    }
    return results;
  });
  a.deepEqual(results,[200,400,400,400]);
  await open('SK_FF7_AERT_ATK');await tab('Settings');
  a.match(await notes.innerText(),/No formula recorded/);await tab('Cancel');
  await open('SK_LB_FF7_AERT');a.equal(await notes.count(),0);
  a.deepEqual(errors,[]);a.deepEqual(exports,[]);
  console.log('PASS',rev,'weights, scaling, Review, bonus, reopen, absent, healing, validation, Formation');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});