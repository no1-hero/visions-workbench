const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench?unit=UN_FF7_P_AERT';
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of [390,1440,1920]){
 const page=await browser.newPage({viewport:{width,height:925}}),errors=[];
 page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));page.on('popup',()=>errors.push('Popup'));
 const response=await page.goto(root);
 const panel=page.locator('#workbenchFormationPanel');
 const btn=(n,r=panel)=>r.getByRole('button',{name:n,exact:typeof n==='string'}),dlg=panel.locator('dialog[open]').last();const pick=async (n,q,re)=>{await btn(n).click();await dlg.getByRole('searchbox').first().fill(q);await btn(re,dlg).first().click();await dlg.waitFor({state:'hidden'})};
 await btn('Edit TEST stats',page).click();
 const edit=page.getByRole('dialog');await btn('Highest tier',edit).click();
 await edit.locator('input[data-path=\'["status",2,"mnd"]\']').fill('5');
 await btn('Save to TEST',edit).click();
 const draft=()=>page.evaluate(()=>localStorage.getItem(storeKey)),saved=await draft();
 const open=async()=>{await btn('Formation View',page).click();await panel.locator('.formation-grid').waitFor()};
 const loadout=()=>panel.locator('[data-party-form]').evaluate(f=>Object.fromEntries(f.workshopBuildUrl().searchParams));
 const sets=[['Staff A',/Witch.s Staff .*Magic/,'AF_LW_ROD_023','7,538','1,251'],['Staff B',/Witch.s Staff .*Option 2/,'AF_ROD_LW_HLNA_01_2','7,806','1,317']];
 const tools=async()=>{const toggle=panel.locator('summary:visible').filter({hasText:/^Saved formations/}).first();if(await toggle.isVisible()&&!await panel.locator('[data-formation-command=save]').isVisible())await toggle.click()};
 const check=async([name,re,id,hp,mag])=>{
   await panel.getByRole('heading',{name:/Unit 2.*Tifa/}).first().waitFor();
   await panel.locator('.formation-grid').filter({hasText:hp}).waitFor();
   const q=await loadout();a.equal(q.gear1,id);a.equal(q['p2-unit'],'UN_FF7_P_TIFA');
   a.ok((await panel.locator('.formation-grid').innerText()).includes(mag));
 };
 await open();await pick('Choose Unit 2','Tifa',/^Tifa/);
 for(const set of sets){
   await panel.getByRole('heading',{name:/Unit 2.*Tifa/}).first().waitFor();
   await pick(/Change Gear 1 for Aerith/,"Witch's Staff",set[1]);await check(set);
   await tools();await btn('Save a named copy').click();await dlg.getByRole('textbox').fill(set[0]);await btn('Save copy',dlg).click();await dlg.waitFor({state:'hidden'});
 }
 for(const set of sets){
   await page.reload();await open();await tools();
   await panel.locator('[data-saved-formation-picker]').click();await btn(new RegExp(set[0]),dlg).click();
   await panel.locator('[data-formation-template-load]').click();
   await btn('Cancel',dlg).click();a.ok(!(await loadout()).gear1);
   await panel.locator('[data-formation-template-load]').click();await btn('Load into draft',dlg).click();await check(set);
   const before=await loadout();
   await btn('Open TEST Calculator').click();
   await panel.locator('select[name=attackerSlot] option').filter({hasText:/Slot 2.*Tifa/}).waitFor({state:'attached'});
   const [req]=await Promise.all([page.waitForRequest(r=>r.url().endsWith('/unit-builder/import')&&r.postDataJSON().privateFormation?.search.includes('damage-formation-stats')),btn('Attacker Stats Details').click()]);
   const q=new URLSearchParams(req.postDataJSON().privateFormation.search);a.equal(q.get('gear1'),set[2]);a.equal(q.get('p2-unit'),before['p2-unit']);
   await dlg.locator('[data-party-stats-body] > *').first().waitFor({state:'attached'});
   const stats=(await dlg.innerText()).replaceAll(',','');
   for(const number of set.slice(3))a.ok(stats.includes(number.replace(',','')),stats.slice(500,950));
   await page.keyboard.press('Escape');
   await btn('Back to Party Formation').click();await check(set);a.deepEqual(await loadout(),before);
   a.equal(await draft(),saved);a.equal(page.url(),root);a.deepEqual(errors,[]);
   a.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   console.log(response.headers()['x-workshop-local-revision'],width,set[2],set.slice(3),'Tifa, reload, Cancel, Stats Details, return OK');
 }
 await page.close();
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
