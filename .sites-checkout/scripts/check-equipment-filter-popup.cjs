const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const origin=process.env.WORKSHOP_QA_ORIGIN||'http://127.0.0.1:4200';
const executablePath=process.env.WORKSHOP_QA_CHROME||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined);
(async()=>{
 const browser=await chromium.launch({executablePath});
 try{
  for(const width of [320,390,1920]){
   const page=await browser.newPage({viewport:{width,height:925},hasTouch:width===390});
   try{
     await page.goto(origin+'/equipment');
     const form=page.locator('form[data-reference-filters]');
     await form.getByText('Filters & sort',{exact:true}).click();
     const bank=form.locator('[data-choice-name=sort]');
     const browse=bank.getByRole('button',{name:'Browse sort by options'});
     const search=bank.getByRole('searchbox',{name:'Find sort by'});
     await browse.waitFor({state:'visible'});
     const [left,right,head]=await Promise.all([browse.boundingBox(),search.boundingBox(),bank.locator('legend').boundingBox()]);
     assert.ok(left.x+left.width<=right.x+1 && Math.abs(left.y+left.height/2-right.y-right.height/2)<=2,'Browse and search are on the same line, Browse first');
     assert.ok(head.y<left.y,'selection sits above the search row');
     assert.equal(await bank.locator('legend .equipment-choice-current').textContent(),'Category, then rarity');
     assert.ok(await bank.locator('.roster-choice-buttons').isHidden());
     await (width===390?browse.tap():browse.click());
     const popup=page.getByRole('dialog',{name:'Sort by options'});
     const modalSearch=popup.getByRole('searchbox',{name:'Search sort by options'});
     assert.ok(await modalSearch.evaluate(e=>e===document.activeElement),'search focused on opening');
     assert.ok(await popup.getByRole('button',{name:'Category, then rarity',exact:true}).getAttribute('aria-pressed')==='true');
     await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Browse sort by options');
     await browse.click();
     await modalSearch.fill('zzz nosuch');
     assert.equal(await popup.getByRole('button',{name:'ATK',exact:true}).count(),0);
     await modalSearch.fill('ATK');
     await popup.getByRole('button',{name:'ATK',exact:true}).click();
     await page.waitForFunction(()=>new URL(location.href).searchParams.get('sort')==='atk');
     assert.equal(await bank.locator('legend .equipment-choice-current').textContent(),'ATK');
     await popup.waitFor({state:'detached'});
     assert.equal(await page.locator('.equipment-reference-table').getAttribute('data-equipment-stat-count'),'0');
     const upgrade=form.locator('[data-choice-name=upgrade] .roster-choice-buttons');
     const labels=await upgrade.getByRole('button').allTextContents();
     assert.deepEqual(labels,['All upgrades','Best upgrades','+6','+5','+4','+3','+2','+1']);
     const grouping=await upgrade.evaluate(e=>Array.from(e.children,n=>Array.from(n.querySelectorAll('button:not([hidden])'),b=>{
       const r=b.getBoundingClientRect();return {top:Math.round(r.top),left:r.left,right:r.right,blockEnd:r.bottom};
     })));
     assert.equal(grouping.length,2);
     assert.equal(new Set(grouping[0].map(b=>b.top)).size,1,'All and Best stay together');
     assert.equal(new Set(grouping[1].map(b=>b.top)).size,1,'+6 through +1 stay together');
     assert.ok(grouping[0][0].blockEnd<=grouping[1][0].top+1&&Math.abs(grouping[0][0].left-grouping[1][0].left)<2,'exact ranks start a dedicated left-aligned row');
     assert.ok(await upgrade.getByRole('button',{name:'Upgrade: Best upgrades'}).getAttribute('aria-pressed')==='true');
     await upgrade.getByRole('button',{name:'Upgrade: +6',exact:true}).click();
     await page.waitForFunction(()=>new URL(location.href).searchParams.get('upgrade')==='exact6');
     assert.ok(await page.locator('tr[data-equipment-record]:not([data-equipment-proposal]) th strong').evaluateAll(nodes=>nodes.length>0&&nodes.every(x=>/\+6\b/.test(x.textContent))));
     await upgrade.getByRole('button',{name:'Upgrade: All upgrades',exact:true}).click();
     await page.waitForFunction(()=>new URL(location.href).searchParams.get('upgrade')==='all');
     const job=form.locator('[data-choice-name=equipJob]');
     const current=await job.locator('legend').evaluate(legend=>{
       const range=document.createRange();range.selectNodeContents(legend.firstChild);
       return {dy:Math.abs(range.getBoundingClientRect().y-legend.querySelector('.equipment-choice-current').getBoundingClientRect().y),text:legend.textContent.trim()};
     });
     assert.deepEqual(current.text,'Main job Any main job');
     assert.ok(current.dy<=5,'main job and selection share a line');
     assert.ok(await job.getByRole('searchbox',{name:'Find main job'}).isVisible());
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
     const scope=form.locator('[data-choice-name=scope]');
     assert.equal(await scope.locator('legend .equipment-choice-current').textContent(),'Any');
     const scopeBrowse=scope.getByRole('button',{name:'Browse effect source options'});
     assert.ok(await scope.getByRole('searchbox',{name:'Find effect source'}).isVisible());
     await scopeBrowse.click();
     const sources=page.getByRole('dialog',{name:'Effect source options'});
     assert.equal(await sources.getByRole('button',{name:'Any',exact:true}).getAttribute('aria-pressed'),'true');
     await sources.getByRole('button',{name:'Conditional bestowed',exact:true}).click();
     await page.waitForFunction(()=>new URL(location.href).searchParams.get('scope')==='conditional');
     assert.equal(await scope.locator('legend .equipment-choice-current').textContent(),'Conditional bestowed');
     await scopeBrowse.click();
     await sources.getByRole('button',{name:'Any',exact:true}).click();
     await page.waitForFunction(()=>!new URL(location.href).searchParams.has('scope'));
     const cats=form.locator('[data-equipment-categories]');
     const heading=cats.locator('legend');
     const selectAll=heading.getByRole('button',{name:'Select all'}),clearAll=heading.getByRole('button',{name:'Clear all'});
     const [title,select,clear]=await Promise.all([heading.locator('#equipment-category-title').boundingBox(),selectAll.boundingBox(),clearAll.boundingBox()]);
     assert.ok(title.x+title.width<=select.x+1&&select.x+select.width<=clear.x+1&&Math.abs(title.y+title.height/2-select.y-select.height/2)<2,'category actions follow the title on one line');
     await clearAll.click();
     assert.equal(await cats.locator('input[name=category]:checked').count(),0);
     await selectAll.click();
     assert.equal(await cats.locator('input[name=category]:checked').count(),4);

     console.log('PASS',width,'Browse popup, Escape, exact selection, upgrade order and result filters');
   }finally{await page.close()}
  }
  const page=await browser.newPage({viewport:{width:1920,height:925}});
  await page.goto(origin+'/vision-cards');
  assert.equal(await page.locator('.roster-choice-popup,.equipment-choice-dialog').count(),0,'Equipment changes do not alter VC filters');
  await page.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
