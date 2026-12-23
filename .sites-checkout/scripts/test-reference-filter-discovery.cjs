
const assert=require('node:assert/strict'),fs=require('fs'),{chromium}=require('playwright');
const origin=process.env.FILTER_ORIGIN||'http://127.0.0.1:4200',live=origin.startsWith('https:'),paths=['/vision-cards','/espers','/equipment','/cosmetics','/materia','/effects-guide'];
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [860,1440]){
  const page=await browser.newPage({viewport:{width,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  if(process.env.FILTER_PATCH)await page.route(u=>u.pathname.startsWith('/import-buffs'),r=>r.fulfill({path:process.env.FILTER_PATCH,contentType:'application/javascript'}));
  const q=s=>page.locator(s);
  for(const p of paths){
   await page.goto(origin+p,{waitUntil:'domcontentloaded'});
   const form=q('form[data-reference-filters]'),quick=form.locator('.workshop-quick-workspace'),adv=form.locator('.workshop-advanced-workspace');
   await quick.waitFor();
   if(p==='/vision-cards')assert(await quick.locator('.vc-job-group-filter').filter({has:page.locator('input[name="element"]')}).isVisible(),p);
   if(p==='/espers')assert(await quick.locator('[data-filter-key="element"][data-filter-value]').first().isVisible(),p);
   if(p==='/cosmetics'){
    assert(await quick.locator('[data-choice-name="art"]').isVisible());
    assert.equal(await adv.count(),0);
   }else{
    await adv.locator(':scope > summary').click();
    const names=await adv.locator('[data-reference-filter-group] > summary').allTextContents();
    assert(names.length>=2,p+': '+JSON.stringify(names));
    assert(!await form.getByRole('button',{name:'Next groups'}).count(),p);
    const details=adv.locator('[data-reference-filter-group]').first(),heading=details.locator(':scope > summary');
    const title=await heading.innerText();await heading.focus();await heading.press('Enter');assert(await details.evaluate(x=>x.open),p);
    assert.equal(await heading.innerText(),title);
   }
   if(p==='/materia'){assert(await quick.getByText('Stone position',{exact:true}).isVisible());assert(await quick.getByRole('link',{name:/Position I/}).isVisible());}
   if(p==='/effects-guide'){
    const field=quick.locator('[data-choice-name="category"]');assert(await field.isVisible());
    const choices=await field.locator('.roster-choice-buttons button:visible').count();
    assert(choices>=19,'category: '+choices);
   }
   assert(await form.evaluate(n=>n.scrollWidth<=n.clientWidth+4),p+' filter rail overflow');
   console.log(width+'px '+p+' discovery PASS');
  }
  await page.goto(origin+'/espers',{waitUntil:'domcontentloaded'});
  
  const fire=q('form[data-reference-filters] .workshop-quick-workspace').getByRole('link',{name:'Fire',exact:true});
  await fire.click();
  await page.waitForFunction(()=>new URL(location.href).searchParams.has('element'));
  const filtered=await q('[data-roster-count]').first().innerText();
  if(live)assert.match(filtered,/\b9\b/,filtered);
  await q('form[data-reference-filters] [data-filter-clear]').click();
  await page.waitForFunction(()=>!new URL(location.href).searchParams.has('element'));
  assert.deepEqual(errors,[]); await page.close();
  console.log(width+'px Fire selection/reset PASS '+filtered);
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
