
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench', uid='UN_FF7_P_AERT';
const args=process.argv.slice(2);
const fixtures=[['SK_LB_FF7_AERT','Active Abilities'],['SK_FF7_EC_AERT_C_01B','Active Abilities'],['SK_FF7_AERT_M_3','Buffs'],['SK_FF7_EC_AERT_A_01B','Buffs']];
const click=(box,name)=>box.getByRole('button',{name,exact:true}).click();
async function run(b,asset,after){
 const p=await b.newPage({viewport:{width:Number(process.env.WB_EDITOR_WIDTH||1440),height:Number(process.env.WB_EDITOR_HEIGHT||900)},acceptDownloads:false});
 const faults=[],exports=[];p.on('pageerror',e=>faults.push(e.stack));
 await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 if(asset)await p.route(root+'/app.js',r=>r.fulfill({body:fs.readFileSync(asset),contentType:'application/javascript'}));
 await p.goto(root+'?unit='+uid);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable full ability editor QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const dialog=p.locator('dialog[open]').last();
 const inv=[];
 for(const [id,tab] of fixtures){
   await p.locator('#kitTab').click();
   await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:new RegExp('^'+tab)}).click();
   const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
   const origin=card.getByRole('button',{name:'Edit ability',exact:true});
   await origin.click();
   await dialog.locator('[data-live-targeting][data-state="ready"]').waitFor();
   const result=await dialog.locator('.test-edit-body').evaluate(body=>[...body.querySelectorAll('button,input,select,textarea,summary')].map(n=>[
      n.tagName,n.getAttribute('aria-label'),n.dataset.path,n.disabled??false,
      n.tagName==='SELECT'?[...n.options].map(o=>[o.value,o.textContent]):null,
      ['BUTTON','SUMMARY'].includes(n.tagName)?n.textContent.trim():n.value
   ]).filter(x=>!(x[0]==='SUMMARY'&&['Exact original Launcher record','TEST field map'].includes(x[5]))).map(x=>JSON.stringify(x)).sort());
   inv.push(result);
   if(after&&id===fixtures[0][0]){
     const nav=dialog.getByRole('navigation',{name:'Ability editor pages'});
     const pages=await nav.getByRole('button').allTextContents();
     for(const page of ['Settings','Targeting','Effects','Text','Sources & advanced','Review changes'])assert.ok(pages.includes(page),page);
     await click(nav,'Targeting');
     assert.equal(await p.evaluate(()=>document.activeElement.dataset.abilityWorkspaceZone),'targeting');
     const zone=dialog.locator('[data-ability-workspace-zone="targeting"]');
     const [top,bar]=await Promise.all([zone.boundingBox(),nav.boundingBox()]);
     assert.ok(top.y>=bar.y+bar.height-1,'Section heading must not be hidden beneath the sticky navigation');
     const preview=dialog.getByRole('region',{name:'Live targeting preview'});
     if(process.env.WB_EDITOR_IMAGE)await p.screenshot({path:process.env.WB_EDITOR_IMAGE});
     const cast=dialog.getByRole('region',{name:'Targeting editor section'}).locator(`[data-path='["range_l"]'],input[aria-label="Cast range"]`).first();
     assert.equal(await cast.count(),1);await cast.fill('3');await preview.locator('dd').getByText(/3 tiles/).waitFor();
     await click(nav,'Settings');
     const uses=dialog.locator(`input[data-path='["count"]']`);
     assert.equal(await uses.count(),1);await uses.fill('2');
     await click(nav,'Sources & advanced');
     await dialog.getByText('Exact original Launcher record',{exact:true}).click();
     const raw=JSON.parse(await dialog.locator('[data-ability-workspace-zone="source"] pre').innerText());
     assert.equal(raw.iname,id);
     await click(nav,'Text');
     await dialog.locator('[data-test-ability-description]').fill('Disposable comparison only');
     await click(nav,'Review changes');
     await dialog.getByRole('region',{name:'Review changes editor section'}).getByText(/Disposable comparison only/).waitFor();
     assert.equal(await dialog.locator('.ability-workspace-plot').count(),1);
     assert.equal(await dialog.locator('[data-live-targeting]').count(),1);
     assert.equal(await dialog.evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
     await p.keyboard.press('Escape');
     assert.equal(await origin.evaluate(n=>document.activeElement===n),true);
     assert.equal(await p.evaluate(()=>Object.keys(draft).length),0);
   }else await click(dialog,'Cancel');
 }
 assert.deepEqual(faults,[]);assert.deepEqual(exports,[]);await p.close();return inv;
}
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try {
 const before=await run(b,args[0],false),after=await run(b,args[1],true);
 for(let i=0;i<fixtures.length;i++)assert.deepEqual(after[i],before[i],fixtures[i][0]);
 console.log('PASS retained controls/options and original source, keyboard jump/Escape, review, and draft isolation',before.map(x=>x.length).join('/'));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
