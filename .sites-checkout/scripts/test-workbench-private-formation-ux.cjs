const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs');
const origin='http://127.0.0.1:4200',root=origin+'/_offline/wotv-record-workbench';
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of process.env.WB_QA_WIDTH?[Number(process.env.WB_QA_WIDTH)]:[390,1280,1440,1920]){
   const c=await browser.newContext({viewport:{width,height:980},acceptDownloads:true});
   const p=await c.newPage();p.setDefaultTimeout(14000);
   const response=await p.goto(root+'?unit=UN_FF7_P_AERT');
   await p.getByRole('button',{name:'Edit TEST stats',exact:true}).click();
   const d=p.getByRole('dialog');await d.getByRole('button',{name:'Highest tier',exact:true}).click();
   await d.locator('input[data-path=\'["status",2,"mnd"]\']').fill('5');
   await d.getByRole('button',{name:'Save to TEST',exact:true}).click();
   const saved=()=>p.evaluate(()=>localStorage.getItem(storeKey)),originalDraft=await saved();
   const [q]=await Promise.all([p.waitForEvent('popup'),p.evaluate(()=>openPrivateFormation(unit)) /* separate preview compatibility; sidebar covered by native suite */]);
   q.setDefaultTimeout(14000);
   const banner=q.getByLabel('Private Formation comparison');
   await banner.getByText('SPR · Original 0 → TEST 5 (+5)',{exact:true}).waitFor();
   a.equal(await banner.getByText(/status\.2\.mnd/).isVisible(),false);
   await banner.getByText('Technical details',{exact:true}).click();
   await banner.getByText(/status\.2\.mnd/).waitFor();
   a.ok(await q.getByRole('button',{name:'Copy share link',exact:true}).isDisabled());
   a.equal(await q.getByRole('button',{name:'Copy party link',exact:true}).count(),0);
   await q.getByText('Incomplete formation · 1/3 units',{exact:true}).waitFor();
   const check=q.locator('[data-party-validation]');await check.locator('summary').press('Enter');
   await check.getByText('No build conflicts',{exact:true}).waitFor();
   a.ok(await q.getByRole('button',{name:'Load',exact:true}).isDisabled());
   a.ok(await q.getByRole('button',{name:'Manage saved',exact:true}).isDisabled());
   for(const label of ['Gear 1','Gear 2','TMR','Esper','Main Card','Sub Card'])
     await q.getByRole('button',{name:new RegExp('Change '+label+' for Aerith')}).filter({hasText:label}).waitFor();
   await q.getByText('Stat key:',{exact:false}).waitFor();
   const rec=q.locator('[data-private-recommendations-fold]');a.equal(await rec.getAttribute('open'),null);
   await rec.locator(':scope > summary').press('Enter');
   const panel=rec.locator('[data-recommendation-unit]');
   const empty=rec.locator('[data-formation-role-empty]');
   const verify=async(role,present)=>{
     await rec.getByRole('button',{name:role,exact:true}).click();
     a.equal(await panel.isVisible(),present,role+' match');a.equal(await empty.isVisible(),!present,role+' empty');
     if(!present)return;
     const data=await panel.evaluate(x=>{
       const groups=[...x.querySelectorAll('[data-formation-stat-group]')].filter(g=>!g.hidden);
       return groups.map(g=>[g.querySelector('[data-formation-group-coverage]').textContent,
          [...g.querySelectorAll('[data-job25-key]')].filter(r=>!r.hidden).map(r=>r.querySelector('summary').textContent)]);
     });
     let mag=0;for(const [counts,rows] of data){a.ok(rows.length>0);a.equal(Number(counts.split('/')[1]),rows.length);mag+=rows.filter(n=>n.startsWith('MAG %')).length;}
     a.ok(mag<=1);
     if(role==='All roles'){a.equal(mag,1);a.match(await panel.locator('[data-job25-key]').filter({hasText:/^MAG %/}).first().locator(':scope > summary').innerText(),/Healer.*DPS|DPS.*Healer/s);}
   };
   await verify('Tank',false);await verify('Healer',true);await verify('DPS',true);await verify('All roles',true);
   const list=rec.locator('.formation-rec-options').first();
   if(await list.count())a.equal(await list.getAttribute('open'),null);
   const [file]=await Promise.all([q.waitForEvent('download'),q.getByRole('button',{name:'Export JSON locally',exact:true}).click()]);
   const portable=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
   a.equal(portable.members[0].loadout.unit,'UN_FF7_P_AERT');a.ok(!JSON.stringify(portable).includes('status.2.mnd'));
   const failBuff='**/formation-buff-catalog.v7.json?*',failSearch='**/search?*';
   if(width===1440)await q.route(failBuff,r=>r.fulfill({status:503,body:'Unavailable'}),{times:1});
   await q.getByRole('button',{name:'Party Buffs',exact:true}).click();
   if(width===1440){
     const retry=q.getByRole('button',{name:'Retry Party Buffs',exact:true});
     await retry.waitFor();await retry.click();await retry.waitFor({state:'hidden'});
   }
   const buffs=q.locator('dialog[open] [data-party-buff-status]');
   await buffs.filter({hasText:/\d+ active/}).waitFor();
   await q.keyboard.press('Escape');
   if(width===1440){
     const search=q.getByRole('searchbox',{name:'Search Workshop'});
     const retry=q.locator('[data-workshop-jump] [data-live-submit]');
     a.equal(await retry.isVisible(),false);
     await q.route(failSearch,r=>r.fulfill({status:503,body:'Unavailable'}),{times:1});
     await search.fill('Aerith');
     await retry.waitFor();
     await q.locator('#formation-loadouts').click();
     a.equal(await retry.isVisible(),false);
     await search.fill('Aer');
     await q.locator('[data-workshop-jump-status]').filter({hasText:/matches available/}).waitFor();
     a.equal(await retry.isVisible(),false);
     await search.fill('');
   }
   a.equal(await saved(),originalDraft);
   a.equal((await c.request.get(origin+'/party-formation?view=private-party-export&unit=UN_FF7_P_AERT')).status(),404);
   const layout=await q.evaluate(()=>{
     const box=s=>document.querySelector(s).getBoundingClientRect();
     const main=box('#workshop-content'),sidebar=box('#workshop-sidebar'),grid=box('.formation-grid');
     return {main:main.width,mainTop:main.top,sidebar:sidebar.width,leftOfMain:sidebar.right<=main.left+1,
       grid:grid.width,overflow:document.documentElement.scrollWidth-innerWidth};
   });
   a.ok(layout.overflow<=1);a.ok(layout.main>width*.63,JSON.stringify(layout));a.ok(layout.grid>layout.main*.79,JSON.stringify(layout));
   if(width>=1280){a.ok(layout.leftOfMain,JSON.stringify(layout));a.ok(layout.mainTop<16,JSON.stringify(layout));}
   if(width===1440){
     const storage=()=>p.evaluate(()=>({
       regular:localStorage.getItem('visions-workshop:formation-templates:v1'),
       private:localStorage.getItem('workbench:private-formation-names:v1:'+data.revision+':UN_FF7_P_AERT')
     }));
     const start=await storage();
     await q.getByRole('button',{name:'Save a named copy',exact:true}).click();
     const name=q.getByRole('dialog',{name:'Save a named formation'});
     await name.getByRole('textbox',{name:'Formation name'}).fill('Aerith QA private');
     await name.getByRole('button',{name:'Save copy',exact:true}).click();
     await name.waitFor({state:'hidden'});
     a.equal((await storage()).regular,start.regular);
     a.match((await storage()).private,/Aerith QA private/);
     a.equal(await q.getByRole('button',{name:'Load',exact:true}).isDisabled(),false);
     a.equal(await q.getByRole('button',{name:'Manage saved',exact:true}).isDisabled(),false);
     await q.getByRole('button',{name:'Load',exact:true}).click();
     await q.getByText('Aerith QA private is already loaded.',{exact:true}).waitFor();
     await q.locator('.formation-mode-quick button').filter({hasText:'Quest'}).click();
     await q.waitForFunction(()=>document.querySelector('[data-party-format-mode]')?.textContent.startsWith('Quest'));
     await q.getByRole('button',{name:'Load',exact:true}).click();
     const load=q.getByRole('dialog',{name:'Load saved formation'});
     await load.getByRole('button',{name:'Load into draft',exact:true}).waitFor();
     await q.waitForFunction(()=>document.querySelector('[data-formation-confirm-load]')?.disabled===false);
     await load.getByRole('button',{name:'Cancel',exact:true}).click();
     a.equal(await saved(),originalDraft);
   }
   const data=await q.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,mode:[...document.querySelectorAll('[data-formation-mode]')].filter(n=>n.getClientRects().length>0&&!n.closest('[hidden]')).length,sidebars:document.querySelectorAll('#workshop-sidebar').length}));
   if(process.env.WB_LAYOUT_ARTIFACTS){await q.evaluate(()=>window.scrollTo(0,0)); await q.screenshot({path:process.env.WB_LAYOUT_ARTIFACTS+'/formation-'+width+'.png',fullPage:false});}
   console.log(JSON.stringify({build:response.headers()['x-workshop-local-revision'],data,layout,role:'Tank absent, Healer/DPS present',localJSON:true,unchanged:true}));
   await c.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});