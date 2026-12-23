const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [390,1440,1920]){
 const c=await browser.newContext({viewport:{width,height:925},acceptDownloads:true});const page=await c.newPage();page.setDefaultTimeout(15000);
 const errors=[],popups=[];page.on('pageerror',e=>errors.push(e.message));page.on('popup',p=>popups.push(p));
 if(process.env.WB_CANDIDATE)await page.route(root+'/app.js',r=>r.fulfill({path:'scripts/wotv-tactician-workbench-client.js',contentType:'text/javascript'}));
 if(process.env.WB_CANDIDATE)await page.route('**/workbench-formation-component.v1.js',async r=>{
   const script=await (await r.fetch()).text(),start=script.indexOf('\nfunction runWorkbenchFormationControllers(');
   if(start<0)throw Error('Cannot resolve scoped controller assets');
   return r.fulfill({body:require('node:fs').readFileSync('worker/workbench-formation-scope.js','utf8')+script.slice(start),contentType:'text/javascript'});
 });
 const response=await page.goto(root+'?unit=UN_FF7_P_AERT');
 await page.getByRole('button',{name:'Formation View',exact:true}).click();
 await page.locator('#workbenchFormationPanel').getByRole('heading',{name:/Unit 1.*Aerith(?!.*TEST)/}).first().waitFor();
 a.equal(await page.locator('#workbenchFormationPanel').getByRole('button',{name:'Show TEST',exact:true}).count(),0);
 await page.locator('#kitTab').click();
 await page.getByRole('button',{name:'Edit TEST stats',exact:true}).click();
 const edit=page.getByRole('dialog');await edit.getByRole('button',{name:'Highest tier',exact:true}).click();
 await edit.locator('input[data-path=\'["status",2,"mnd"]\']').fill('5');
 await edit.getByRole('button',{name:'Save to TEST',exact:true}).click();
 if(process.env.WB_FULL_CHAIN){
   const card=page.locator('[data-dossier-skill="SK_FF7_AERT_M_3"]').first();
   for(const id of ['BUFF_FF7_AERT_M_1','BUFF_FF7_EC_AERT_C_02B']){
     await page.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Buffs/}).click();
     if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
     await card.getByRole('button',{name:'Edit ability',exact:true}).click();
     if(id==='BUFF_FF7_AERT_M_1'){
       await edit.getByRole('button',{name:'Settings',exact:true}).click();
       await edit.locator('input[data-path=\'["eff_l"]\']:visible').fill('2');
     }
     await edit.getByRole('button',{name:'Effects',exact:true}).click();
     await edit.getByRole('button',{name:'Add target effect',exact:true}).click();
     await edit.getByRole('searchbox',{name:'Search templates'}).fill(id);
     await edit.locator('[data-queue-catalog-effect="'+id+'"],[data-copy-catalog-effect="'+id+'"]').first().click();
     await edit.getByRole('button',{name:'Save to TEST',exact:true}).click();
   }
 }
 const saved=await page.evaluate(()=>localStorage.getItem(storeKey)),position=page.url();
 const panel=page.locator('#workbenchFormationPanel');
 const open=()=>page.getByRole('button',{name:'Formation View',exact:true}).click();
 const ready=async name=>{
   try{await panel.getByRole('heading',{name}).first().waitFor();}
   catch(e){throw Error((await panel.innerText())+'\n'+(await panel.locator('h2,h3').allTextContents()).slice(0,20).join(' | ')+'\n'+errors.join('\n'));}
 };
 await page.route('**/unit-builder/import',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Disposable transient failure'})}),{times:1});
 await open();await panel.getByText('Disposable transient failure',{exact:true}).waitFor();
 await panel.getByRole('button',{name:'Retry Formation'}).click();await ready(/Unit 1.*Aerith \(TEST\)/);
 a.equal(page.url(),position);a.equal(popups.length,0);a.equal(await panel.locator('iframe').count(),0);
 const grid=panel.locator('.formation-grid').first();
 const layout=await grid.evaluate(g=>{
   const root=g.getRootNode(),core=g.querySelector('.formation-core');
   const columns=e=>getComputedStyle(e).gridTemplateColumns.split(' ').map(parseFloat);
   return {sheets:Array.from(root.styleSheets,s=>{try{return s.cssRules.length;}catch{return 0;}}),display:getComputedStyle(g).display,
     tracks:columns(g),stats:columns(core),control:getComputedStyle(root.querySelector('.commander-tile')).display,
     overflow:Math.max(g.scrollWidth-g.clientWidth,core.scrollWidth-core.clientWidth),
     coverage:g.clientWidth/document.documentElement.clientWidth};
 });
 a.ok(layout.sheets.length>=3&&layout.sheets.every(Boolean),JSON.stringify(layout));
 a.equal(layout.display,'grid');a.equal(layout.tracks.length,width===390?1:3);
 a.ok(layout.tracks.every(t=>t>250)&&layout.coverage>.75&&layout.overflow<=1,JSON.stringify(layout));
 a.ok(layout.stats.length>=2&&layout.stats.every(t=>t>0));a.equal(layout.control,'grid');
 a.equal(await panel.locator('select[data-formation-mode]:visible,[data-party-copy]:visible').count(),0);
 if(process.env.WB_SCREENSHOTS){
   const capture=label=>page.screenshot({path:require('node:path').join(process.env.WB_SCREENSHOTS,label+'-'+width+'.png')});
   await capture('Formation');
   await grid.evaluate(g=>g.scrollIntoView({block:'start'}));await capture('Loadouts');
 }
 const commander=panel.locator('.commander-tile').first();
 await commander.focus();await page.keyboard.press('Tab');
 a.ok(await panel.locator('#workshop-content :focus-visible').count()>0);
 if(process.env.WB_FULL_CHAIN){
   await panel.getByText('Ability report',{exact:true}).press('Enter');
   await panel.getByRole('button',{name:'Protective Familiar',exact:true}).click();
   const report=panel.locator('dialog[open]').first();
   await report.waitFor();const detail=await report.innerText();
   a.match(detail,/2 tiles/i);a.match(detail,/HP|Recovery/i);a.match(detail,/SPR/i);await page.keyboard.press('Escape');
 }
 await panel.getByRole('button',{name:'Party Buffs',exact:true}).click();
 const buffs=panel.getByRole('dialog',{name:'Party Buffs'});
 await buffs.locator('[data-party-buff-status]').filter({hasText:/\d+ active/}).waitFor();
 await page.keyboard.press('Escape');
 await panel.getByRole('button',{name:/Change Gear 1 for Aerith/}).click();
 const picker=panel.locator('.party-pick-dialog');
 const search=picker.getByRole('searchbox').first();await search.fill("Sage's Staff");
 await picker.getByRole('button',{name:/Sage.s Staff \+6/}).first().click();
 await picker.waitFor({state:'hidden'});
 const gear=()=>panel.locator('[data-party-form]').evaluate(form=>form.workshopBuildUrl().searchParams.get('gear1'));
 a.match(await gear(),/^AF_/);const gearId=await gear();
 const [download]=await Promise.all([page.waitForEvent('download'),panel.getByRole('button',{name:'Export JSON locally'}).click()]);
 const member=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8')).members[0];
 a.equal(member.loadout.gear1,gearId);
 await panel.getByRole('button',{name:'Show Original',exact:true}).click();await ready(/Unit 1.*Aerith(?!.*TEST)/);a.equal(await gear(),gearId);
 await panel.getByRole('button',{name:'Show TEST',exact:true}).click();await ready(/Unit 1.*Aerith \(TEST\)/);a.equal(await gear(),gearId);
 await page.locator('#reviewTab').click();await page.getByRole('region',{name:'Review drafts'}).waitFor();
 await open();await ready(/Unit 1.*Aerith \(TEST\)/);a.equal(await gear(),gearId);
 a.equal(await page.evaluate(()=>localStorage.getItem(storeKey)),saved);
 a.deepEqual(errors,[]);a.equal(popups.length,0);
 const enter=async original=>{
   const [req]=await Promise.all([page.waitForRequest(r=>r.url().endsWith('/unit-builder/import')&&r.postDataJSON()?.privateFormation?.surface==='workbench-calculator'),
     panel.getByRole('button',{name:original?'Open Original Calculator':'Open TEST Calculator'}).press('Enter')]);
   const input=req.postDataJSON().privateFormation;
   a.equal(new URLSearchParams(input.search).get('gear1'),gearId);a.equal(input.original,original);
 };
 const attacker=panel.locator('select[name=attackerSlot] option:checked');
 const loaded=async original=>{
   await panel.locator('.damage-layout').waitFor();
   await attacker.filter({hasText:original?/Aerith(?! \(TEST\))/:/Aerith \(TEST\)/}).waitFor({state:'attached'});
   a.equal(page.url(),position);a.equal(popups.length,0);a.equal(await panel.locator('iframe').count(),0);
   for(const key of ['data-copy-damage-scenario','data-damage-copy-equipped'])a.ok(await panel.locator('['+key+']').first().isDisabled());
 };
 await enter(false);await loaded(false);
 const calc=panel.locator('.damage-layout');
 const visual=await calc.evaluate(e=>{
   const style=getComputedStyle(e),control=getComputedStyle(e.querySelector('button.client-enamel'));
   return [style.display,style.gridTemplateColumns.split(' ').length,getComputedStyle(e.querySelector('.damage-result')).gridRow,
     control.backgroundColor,control.display,e.scrollWidth-e.clientWidth,document.documentElement.scrollWidth-innerWidth];
 });
 a.deepEqual(visual,['grid',width===390?1:2,width===390?'auto':'1 / span 4','rgb(25, 24, 25)','flex',0,0]);
 if(process.env.WB_SCREENSHOTS){
   const capture=label=>page.screenshot({path:require('node:path').join(process.env.WB_SCREENSHOTS,label+'-'+width+'.png')});
   await page.evaluate(()=>scrollTo(0,0));await capture('Calculator');
   await panel.locator('.damage-calc').evaluate(e=>e.scrollIntoView());await capture('Forecast');
 }
 const [statsRequest]=await Promise.all([
   page.waitForRequest(r=>r.url().endsWith('/unit-builder/import')&&r.postDataJSON()?.privateFormation?.search?.includes('damage-formation-stats')),
   panel.locator('[data-damage-formation-inspect=attacker]').click()
 ]);
 a.equal(new URLSearchParams(statsRequest.postDataJSON().privateFormation.search).get('gear1'),gearId);
 const statsDialog=panel.locator('dialog[aria-labelledby=damage-formation-stats-title]');
 await statsDialog.locator('[data-party-stats-body] > *').first().waitFor({state:'attached'});
 await page.keyboard.press('Escape');
 const ability=panel.locator('.damage-forecast-command');
 await ability.press('Enter');
 const choices=panel.locator('#damage-picker[open]');
 await choices.getByRole('button',{name:/Healing Wind/}).first().click();
 await panel.locator('[data-forecast-total]').filter({hasText:/[0-9]/}).waitFor();
 console.log(width,'Healing Wind',await panel.locator('[data-forecast-total]').textContent());
 if(process.env.WB_SCREENSHOTS){
   await panel.locator('.damage-result').evaluate(e=>e.scrollIntoView({block:'center'}));
   await page.screenshot({path:require('node:path').join(process.env.WB_SCREENSHOTS,'Healing-'+width+'.png')});
 }

 await panel.getByRole('button',{name:'Show Original',exact:true}).click();await loaded(true);
 await panel.getByRole('button',{name:'Show TEST',exact:true}).click();await loaded(false);
 await panel.getByRole('button',{name:'Back to Party Formation'}).click();
 a.deepEqual(errors,[]);
 await ready(/Unit 1.*Aerith \(TEST\)/);a.equal(await gear(),gearId);
 a.equal(await page.evaluate(()=>localStorage.getItem(storeKey)),saved);
 const sizes=await panel.locator('.formation-grid').evaluate(node=>({w:node.clientWidth,v:document.documentElement.clientWidth,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
 a.ok(sizes.overflow<=1,JSON.stringify(sizes));a.ok(sizes.w>200,JSON.stringify(sizes));
 console.log(response.headers()['x-workshop-local-revision']+' '+width+'px Formation same Workbench tab, TEST/Original, Party Buffs, exact gear, JSON, Review return verified. ');
 await c.close();
 }
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});


