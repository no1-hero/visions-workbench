const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const origin='http://127.0.0.1:4200', uid='UN_FF7_P_AERT',sid='SK_LB_FF7_AERT',bid='BUFF_LB_FF7_AERT_1';
(async()=>{
 const compiled=fs.readFileSync('dist/server/index.js','utf8');
 const moduleFile=path.join(os.tmpdir(),'formation-workbench-qa-'+process.pid+'.mjs');
 fs.writeFileSync(moduleFile,compiled+'\nexport {partyBuilder,formationNativeActionProvider,wbelLocalProjectionDb};');
 try{
 const {partyBuilder,formationNativeActionProvider,wbelLocalProjectionDb:db}=await import(pathToFileURL(moduleFile));
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 const editor=await browser.newPage({viewport:{width:1440,height:960}});
 await editor.goto(origin+'/_offline/wotv-record-workbench?unit='+uid);
 await editor.locator('.unit-dossier-editor').waitFor();
 await editor.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
 await editor.getByRole('searchbox',{name:'Filter Effects records'}).fill(bid);
 await editor.locator('[data-kit-record="Buff:'+bid+'"]').first().click();
 const modifier=editor.locator('#kitDetail input[data-path=\'["val11"]\']').first();
 a.equal(await modifier.inputValue(),'310');await modifier.fill('320');await modifier.press('Tab');
 const ray='SK_FF7_EC_AERT_C_01B';
 await editor.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Unit',exact:true}).click();
 const categories=editor.getByRole('group',{name:'Unit dossier categories'});
 const card=editor.locator('[data-dossier-skill="'+ray+'"]').first();
 if(!await card.count())await categories.getByRole('button',{name:/^Active Abilities/}).click();
 if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
 await card.getByRole('button',{name:'Edit ability',exact:true}).click();
 const dialog=editor.getByRole('dialog');
 const settings=dialog.getByRole('button',{name:'Settings',exact:true});
 if(await settings.isVisible())await settings.click();
 const cost=dialog.locator('input[data-path=\'["cost_ap"]\']:visible').first();
 a.equal(await cost.inputValue(),'20');await cost.fill('21');
 await dialog.getByRole('button',{name:'Save to TEST',exact:true}).click();
 await editor.reload();await editor.locator('.unit-dossier-editor').waitFor();
 const input=await editor.evaluate(({uid,sid})=>{
   const u=findUnit(uid),material=materializeFullFork(u),action=data.records['Skill:'+sid].raw;
   const id=copies[variants[uid].kit['Skill:'+sid]].iname,replacement=material['Skill:'+id];
   const nativeBuffs=Object.fromEntries([...new Set([...action.t_buffs,...replacement.t_buffs])].map(k=>[k,material['Buff:'+k]||data.records['Buff:'+k].raw]));
   return {unitId:uid,action,replacement,nativeBuffs,exactText:{name:'Healing Wind',description:exactRecordText(data.records['Skill:'+sid],'Expr')}};
 },{uid,sid});
 a.equal(input.nativeBuffs[input.replacement.t_buffs[0]].val11,320);
 const rayInput=await editor.evaluate(({uid,ray})=>{
   const k='Skill:'+ray,record=data.records[k],action=record.raw,material=materializeFullFork(findUnit(uid));
   const replacement=material['Skill:'+copies[variants[uid].kit[k]].iname];
   const ids=[...action.s_buffs??[],...action.t_buffs??[],...replacement.s_buffs??[],...replacement.t_buffs??[]];
   const nativeBuffs=Object.fromEntries(ids.map(id=>[id,material['Buff:'+id]||data.records['Buff:'+id].raw]));
   return {unitId:uid,action,replacement,nativeBuffs,exactText:{name:record.name,description:exactRecordText(record,'Expr')}};
 },{uid,ray});
 const healProvider=formationNativeActionProvider(input),rayProvider=formationNativeActionProvider(rayInput);
 const provider=tables=>rayProvider(healProvider(tables));
 const builder=(url,overlay)=>partyBuilder(new URL(url,origin),db,false,'',false,overlay);
 const params='/party-formation?unit='+uid;
 const exact=await builder(params,provider);
 a.equal(exact.status,200);
 const draftHtml=await exact.text();
 a.match(draftHtml,/Active TEST action/);
 a.match(draftHtml,/Aerith \(TEST\)/);
 const normal=await (await builder(params)).text();
 a.doesNotMatch(normal,/Active TEST action|Aerith \(TEST\)/);
 a.equal((await builder(params+'&view=party-export',provider)).status,400);
 a.equal((await builder(params+'&view=lab-pin',provider)).status,400);
 a.equal((await builder('https://example.invalid'+params,provider)).status,400);
 const damaged=structuredClone(input);damaged.replacement.slot=1;
 a.throws(()=>formationNativeActionProvider(damaged),/match the receiving ability type and slot/);
 const unresolved=structuredClone(input);delete unresolved.nativeBuffs[input.replacement.t_buffs[0]];
 a.throws(()=>formationNativeActionProvider(unresolved),/effect link could not be resolved/);
 const read=async(overlay,id)=>(await(await builder(params+'&view=damage-inputs',overlay)).json()).attacker.moves.find(x=>x.id===id);
 const before=await read(null,sid),after=await read(provider,input.replacement.iname);
 a.equal(before.heal.value,310);a.equal(after.heal.value,320);
 const amounts=await editor.evaluate(heals=>heals.map(h=>forecastWorkshopHealing(h,
   {mag:2436,casterFaith:97,targetFaith:50,healingPower:0}).potential),[before.heal,after.heal]);
 a.deepEqual(amounts,[11099,11458]);
 const capped=await editor.evaluate(heals=>heals.map(h=>forecastWorkshopHealing(h,
   {mag:2436,casterFaith:97,targetFaith:50,maxHp:5000,currentHp:4500}).restored),[before.heal,after.heal]);
 a.deepEqual(capped,[500,500]);
 const [rayBefore,rayAfter]=await Promise.all([read(null,ray),read(provider,rayInput.replacement.iname)]);
 a.equal(rayBefore.modifier,185);
 a.equal(rayAfter.modifier,rayBefore.modifier);
 a.ok(rayBefore.cardTags.some(tag=>tag.label==='20 AP'));
 a.ok(rayAfter.cardTags.some(tag=>tag.label==='21 AP'));
 a.deepEqual(rayAfter.cardEffects,rayBefore.cardEffects);
 const attacker=async (overlay,gear='')=>(await(await builder(params+'&view=damage-inputs'+gear,overlay)).json()).attacker;
 const gear='&gear1=AF_LW_ROD_007_6';
 const [equipped,empty,normalEquipped]=await Promise.all([attacker(provider,gear),attacker(provider),attacker(null,gear)]);
 a.equal(equipped.approximateLoadout,false);
 a.equal(equipped.stats.mag-empty.stats.mag,255);
 a.deepEqual(equipped.stats,normalEquipped.stats);
 a.equal(equipped.moves.find(x=>x.id===input.replacement.iname).heal.value,320);
 for(const width of [390,1440]){
   const check=await browser.newPage({viewport:{width,height:1000}});
   await check.route('**/party-formation?*',async route=>{
     const u=new URL(route.request().url());
     if(u.pathname!=='/party-formation')return route.continue();
     const r=await builder(u,provider);
     await route.fulfill({status:r.status,contentType:r.headers.get('content-type'),body:await r.text()});
   });
   await check.goto(origin+params);
   await check.getByText('Units and loadouts',{exact:true}).first().waitFor();
   const inspect=page=>page.evaluate(()=>({
     grid:document.querySelectorAll('.formation-grid [data-party-formation-card]').length,
     form:document.querySelectorAll('[data-party-form]').length,
     dialogs:[...document.querySelectorAll('dialog')].map(d=>d.getAttribute('aria-labelledby'))
   }));
   const reference=await browser.newPage({viewport:{width,height:1000}});
   await reference.goto(origin+params);
   await reference.getByText('Units and loadouts',{exact:true}).first().waitFor();
   const [observed,expected]=await Promise.all([inspect(check),inspect(reference)]);
   await reference.close();
   a.deepEqual(observed,expected);
   a.ok(await check.locator('[data-party-form]').count());
   a.match(await check.locator('.formation-grid').innerText(),/Aerith \(TEST\)/);
   a.equal(await check.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await check.close();
 }
 await editor.close();
 console.log('PASS: canonical Formation renderer, disposable Workbench draft after reload, Healing Wind 310 to 320, capped heal unchanged, Ray 20 to 21 AP, equipped MAG +255, unchanged Original, no private share, 390/1440 layouts.');
 } finally{await browser.close();}
 } finally{fs.unlinkSync(moduleFile);}
})().catch(e=>{console.error(e);process.exitCode=1;});

