// Run against the existing loopback server with disposable desktop TEST packs only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:4200';
const root=origin+'/_offline/wotv-record-workbench';
const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.WORKBENCH_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:925},acceptDownloads:false});
  page.setDefaultTimeout(9000);
  const errors=[],exports=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/\/(review-zip|download(?:\/|$))/i,r=>{exports.push(r.request().url());return r.abort()});
  const uid='UN_FF7_P_AERT',id='SK_FF7_EC_AERT_C_01B';
  const response=await page.goto(root+'?unit='+uid);
  const revision=response.headers()['x-workshop-local-revision'];
  await page.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable special scaling');
  await Promise.all([page.waitForURL(/pack=/),click(page,'Start edit pack')]);
  const dialog=page.locator('dialog[open]').last();
  const open=async()=>{
   await page.locator('#kitTab').click();
   await page.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();
   const card=page.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
   await click(card,'Edit ability');
   await click(dialog,'Settings');
  };
  const save=async()=>{
   await click(dialog,'Save to TEST');
   if(await dialog.isVisible())throw Error(await dialog.locator('.test-edit-feedback').innerText());
   await page.reload();
   await page.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
  };
  await open();
  const special=dialog.locator('[data-path*="$specialScaling"]');
  await special.waitFor({state:'visible'});
  const labels=await special.locator('option').allTextContents();
  assert(labels.some(x=>/Fixed HP damage/.test(x)));
  assert(labels.some(x=>/Target maximum HP damage/.test(x)));
  assert(labels.some(x=>/Caster maximum HP absorption/.test(x)));
  assert(labels.some(x=>/Target TP absorption/.test(x)));
  assert(labels.some(x=>/Target AP/.test(x)));
  assert(!labels.some(x=>/Damage received\s*-\s*HP/.test(x)));
  // Native 104 is an owned child of Highwind, not a standalone damage basis on Ray.
  assert(!labels.some(x=>/Parent total HP damage/.test(x)));
  assert(await page.evaluate(()=>Object.values(data.nativeLinkedAdditionalActions.templates).some(x=>x.child.atk_base===104&&x.extension.add_skill===x.child.iname)));

  const before=await page.evaluate(()=>testTargetState());
  const native=await special.locator('option').evaluateAll(xs=>xs.map(x=>({value:x.value,shape:JSON.parse(x.value)})).find(x=>x.shape.atk_base===60&&x.shape.eff_type===3));assert(native);await special.selectOption(native.value);
  await click(dialog,'Review changes');
  await save();

  await open();
  await dialog.locator('[data-path*="$specialScaling"]').waitFor({state:'visible'});
  const saved=await page.evaluate(id=>{
   const k='Skill:'+id,c=copies[variants[unit.id].kit[k]];
   if(!c)return null;
   return materializeFullFork(unit)['Skill:'+c.iname];
  },id);
  assert(saved);
  assert.equal(saved.atk_base,60);
  assert.equal(saved.eff_type,3);
  assert.equal(saved.eff_dst,2);
  assert.equal(saved.eff_val,native.shape.eff_val);
  assert.equal(saved.eff_val1,native.shape.eff_val1);

  const formation=await page.evaluate(async()=>{
   const snapshot=await buildPrivateFormationSnapshot(unit);
   const action=snapshot.actions.find(x=>x.key==='Skill:'+x.next.iname)||
      snapshot.actions.find(x=>x.key==='Skill:SK_FF7_EC_AERT_C_01B');
   if(!action)return [404,'not found'];
   const bad=structuredClone(snapshot);
   bad.actions.find(x=>x.key==='Skill:SK_FF7_EC_AERT_C_01B').next.atk_base=100;
   bad.actions.find(x=>x.key==='Skill:SK_FF7_EC_AERT_C_01B').next.eff_val=-1;
   bad.actions.find(x=>x.key==='Skill:SK_FF7_EC_AERT_C_01B').next.eff_val1=-1;
   const res=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({privateFormation:{...bad,search:'',surface:'workbench-component'}})});
   return [res.status,res.ok?'ok':(await res.text()).slice(0,260)];
  });
  assert.equal(formation[0],400);

  await dialog.locator('[data-path*="$specialScaling"]').selectOption({label:'Ordinary scaling / original formula'});
  await save();
  await open();
  const reverted=await page.evaluate(id=>{
   const k='Skill:'+id,c=copies[variants[unit.id].kit[k]];
   return c?materializeFullFork(unit)['Skill:'+c.iname]:data.records[k].raw;
  },id);
  assert.equal(reverted.atk_base,3);
  assert.ok(!('eff_dst' in reverted)||reverted.eff_dst===0);
  await click(dialog,'Cancel');

  assert.deepEqual(errors,[]);
  assert.deepEqual(exports,[]);
  console.log('PASS',revision,'special scaling family options, save/reload, ordinary revert, fixed-damage validation');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
