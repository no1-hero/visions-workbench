const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench?unit=UN_FF7_P_AERT';
const quest=process.env.WB_PARTY_QUEST==='1',lastSlot=quest?5:3;
const units=[
 {slot:1,key:'unit',id:'UN_FF7_P_AERT',name:'Aerith',gear:'AF_LW_ROD_007_6',button:/Change Gear 1 for Aerith/,search:"Sage's Staff",result:/Sage.s Staff \+6/,move:/Healing Wind/},
 {slot:2,key:'p2-unit',id:'UN_FF7_P_TIFA',name:'Tifa',gear:'AF_LW_FIS_004_6',button:/Change Gear 1 for Tifa/,search:'Kaiser Knuckles',result:/Kaiser Knuckles \+6/,move:/Omnistrike/},
 {slot:3,key:'p3-unit',id:'UN_FF7_P_CLUD',name:'Cloud',gear:'AF_FF7_BSW_000_6',button:/Change Gear 1 for Cloud/,search:'Buster Sword',result:/^Buster Sword \+6/,move:/Cross-Slash/}
];
if(quest)units.push(
 {slot:4,key:'p4-unit',id:'UN_FF7_P_BART',name:'Barret',gear:null,move:/Focused Shot/},
 {slot:5,key:'p5-unit',id:'UN_FF7_P_SPRT',name:'Sephiroth',gear:null,move:/Shadow Flare/}
);
const gearKey=n=>n===1?'gear1':'p'+n+'-gear1';
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of process.env.WB_PARTY_WIDTH?[Number(process.env.WB_PARTY_WIDTH)]:[390,1440,1920]){
 const ctx=await browser.newContext({viewport:{width,height:925},acceptDownloads:false}),p=await ctx.newPage(),errors=[];
 p.setDefaultTimeout(14000);p.on('pageerror',e=>errors.push(e.message));p.on('popup',()=>errors.push('Unexpected popup'));
 await p.route(/review-zip|download/i,r=>{errors.push('Unexpected export');return r.abort()});
 const res=await p.goto(root),revision=res.headers()['x-workshop-local-revision'],panel=p.locator('#workbenchFormationPanel');
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable full party QA');
 await Promise.all([p.waitForURL(/pack=/),p.getByRole('button',{name:'Start edit pack',exact:true}).click()]);
 const packURL=p.url();
 const at=(n,r=panel)=>r.getByRole('button',{name:n,exact:typeof n==='string'}),dlg=panel.locator('dialog[open]').last();
 const pick=async(n,q,key)=>{await at(n).click();await dlg.getByRole('searchbox').first().fill(q);try{await at(key,dlg).first().click();}catch(e){throw Error(n+' '+key+': '+(await dlg.innerText()).slice(0,2800));}await dlg.waitFor({state:'hidden'});};
 const getParams=()=>panel.locator('[data-party-form]').evaluate(f=>Object.fromEntries(f.workshopBuildUrl().searchParams));
 const draft=()=>p.evaluate(()=>localStorage.getItem(storeKey));
 await at('Edit TEST stats',p).click();const edit=p.getByRole('dialog');await at('Highest tier',edit).click();
 await edit.locator('input[data-path=\'["status",2,"mnd"]\']').fill('5');await at('Save to TEST',edit).click();const saved=await draft();
 await at('Formation View',p).click();await panel.locator('.formation-grid').waitFor();
 if(quest){
   await at('Quest',panel.getByRole('group',{name:'Battle mode'})).click();
   await at('Choose Unit 5').waitFor();
 }
 for(const one of units){
   if(one.slot!==1)await pick('Choose Unit '+one.slot,one.name,new RegExp('^'+one.name));
   await panel.getByRole('heading',{name:new RegExp('Unit '+one.slot+'.*'+one.name)}).first().waitFor();
   if(one.gear)await pick(one.button,one.search,one.result);
   a.strictEqual((await getParams())[gearKey(one.slot)]??null,one.gear);
 }
 const baseline=await getParams();
 if(quest)a.equal(baseline.mode,'1');
 for(const one of units)a.equal(baseline[one.key],one.id);
 const tools=async()=>{const toggle=panel.locator('summary:visible').filter({hasText:/^Saved formations/}).first();if(await toggle.isVisible()&&!await panel.locator('[data-formation-command=save]').isVisible())await toggle.click()};
 await tools();await at('Save a named copy').click();await dlg.getByRole('textbox').fill('Disposable full party');await at('Save copy',dlg).click();await dlg.waitFor({state:'hidden'});
 await p.reload();await at('Formation View',p).click();await panel.locator('.formation-grid').waitFor();await tools();
 await panel.locator('[data-saved-formation-picker]').click();await at(/^Disposable full party/,dlg).click();await panel.locator('[data-formation-template-load]').click();await at('Load into draft',dlg).click();await panel.getByRole('heading',{name:new RegExp('Unit '+lastSlot+'.*'+units.at(-1).name)}).first().waitFor();
 a.deepEqual(await getParams(),baseline);
 const expectedResponse=p.waitForResponse(r=>{
   if(!r.url().endsWith('/unit-builder/import')||r.request().method()!=='POST')return false;
   return r.request().postDataJSON()?.privateFormation?.surface==='workbench-calculator';
 });
 await at('Open TEST Calculator').click();
 const response=await expectedResponse;a.equal(response.status(),200);const archived=await response.json();a.equal(archived.kind,'workbench-calculator');const forecast=archived.inputs;
 a.deepEqual(forecast.unresolvedSlots,[]);
 a.deepEqual(forecast.attackers.map(x=>[x.slot,x.id,x.name]),units.map(x=>[x.slot,x.id,x.slot===1?'Aerith (TEST)':x.name]));
 const choice=panel.locator('select[name="attackerSlot"]'),picker=panel.locator('#damage-picker[open]');
 for(const one of [...units.slice(1),units[0]]){
   await panel.locator('[data-forecast-pick="attacker"]').press('Enter');
   const card=picker.getByRole('button',{name:new RegExp(one.name+'.*Formation slot '+one.slot)});
   try{await card.first().click();}catch(e){throw Error(one.name+' picker: '+(await picker.innerText()).slice(0,2200));}
   a.equal(await choice.inputValue(),String(one.slot));
   const [req]=await Promise.all([p.waitForRequest(r=>r.url().endsWith('/unit-builder/import')&&r.postDataJSON()?.privateFormation?.search.includes('damage-formation-stats')),at('Attacker Stats Details').click()]);
   const q=new URLSearchParams(req.postDataJSON().privateFormation.search);
   a.equal(q.get('inspect'),String(one.slot));for(const src of units){a.equal(q.get(src.key),src.id);a.equal(q.get(gearKey(src.slot)),src.gear);}
   const stats=panel.locator('dialog[aria-labelledby=damage-formation-stats-title]');
   await stats.locator('[data-party-stats-body] > *').first().waitFor({state:'attached'});
   a.match(await stats.innerText(),new RegExp(one.name));
   await p.keyboard.press('Escape');
   await panel.locator('.damage-forecast-command').press('Enter');
   const ability=picker.getByRole('button',{name:one.move}).first();await ability.click();
   const selected=panel.locator('[data-forecast-move]');
   a.match(await selected.innerText(),one.move);
 }
 const recipient=panel.locator('select[name="healRecipient"]');
 const ally='ally:'+lastSlot;
 await recipient.locator('option[value="'+ally+'"]').waitFor({state:'attached'});
 await recipient.selectOption(ally);a.equal(await recipient.inputValue(),ally);
 await panel.locator('[data-forecast-total]').filter({hasText:/\d/}).waitFor();
 a.equal(await panel.locator('[data-copy-damage-scenario]').first().isDisabled(),true);
 await at('Back to Party Formation').click();await panel.getByRole('heading',{name:new RegExp('Unit '+lastSlot+'.*'+units.at(-1).name)}).first().waitFor();
 a.deepEqual(await getParams(),baseline);a.equal(await draft(),saved);a.equal(p.url(),packURL);a.deepEqual(errors,[]);
 if(process.env.WB_PARTY_PERSIST==='1'){
   const waitCalculator=()=>panel.locator('[data-damage-calc],.damage-calc').first().waitFor();
   await at('Open TEST Calculator').click();await waitCalculator();
   await recipient.locator('option[value="'+ally+'"]').waitFor({state:'attached'});
   a.equal(await choice.inputValue(),'1');
   a.match(await panel.locator('[data-forecast-move]').innerText(),units[0].move);
   a.equal(await recipient.inputValue(),ally,'same TEST formation restores healing recipient');
   await at('Show Original').click();
   await at('Show TEST').waitFor();
   a.notEqual(await recipient.inputValue(),ally,'Original must not inherit TEST forecast');
   await at('Show TEST').click();await at('Show Original').waitFor();
   await recipient.locator('option[value="'+ally+'"]').waitFor({state:'attached'});
   a.equal(await recipient.inputValue(),ally,'returning to TEST restores its own forecast');
   await at('Back to Party Formation').click();
   await pick(units[0].button,"Sage's Crimson Plume",/^Sage.s Crimson Plume \+6/);
   a.notEqual((await getParams()).gear1,baseline.gear1);
   await at('Open TEST Calculator').click();await waitCalculator();await at('Show Original').waitFor();
   a.notEqual(await recipient.inputValue(),ally,'different equipped formation must start fresh');
   a.equal(await draft(),saved);
   a.equal(await p.evaluate(()=>localStorage.getItem('visions-workshop:damage-calc:v1')),null);
 }
 if(process.env.WB_PARTY_NEGATIVE==='1'&&!quest){
   await panel.locator('[data-party-remove-slot="3"][data-party-remove-field="unit"]').click();
   const confirms=dlg.getByRole('button',{name:/Unequip|Remove unit/i});
   if(await confirms.first().isVisible())await confirms.first().click();
   await panel.getByRole('heading',{name:/Unit 3.*Empty slot/i}).first().waitFor();
   const after=await getParams();a.equal(after['p3-unit'],undefined);a.equal(after['p3-gear1'],undefined);
   await at('Open TEST Calculator').click();
   const available=panel.locator('select[name="attackerSlot"] optgroup[label="Current Formation"] option');
   await available.first().waitFor({state:'attached'});
   a.deepEqual(await available.evaluateAll(options=>options.map(o=>o.value)),['1','2']);
   a.equal(await draft(),saved);
 }
 console.log(revision,width,(quest?'Quest five-member':'Three-member')+' IDs preserved in Formation, all attacker selections, Stats Details, healing recipient, named save/reload and return',process.env.WB_PARTY_NEGATIVE==='1'?'plus removed-slot rejection':'');
 await ctx.close();
 }}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});


