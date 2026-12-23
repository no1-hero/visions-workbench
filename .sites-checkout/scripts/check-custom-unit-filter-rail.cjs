const {chromium}=require('playwright'), fs=require('fs'),assert=require('node:assert/strict');
const root='http://127.0.0.1:4200';
const q=process.env.FILTER_CANDIDATE || (process.env.FILTER_TEST_LIVE?require('node:os').tmpdir():__dirname);
const css=process.env.FILTER_TEST_LIVE?null:fs.readFileSync(q+'/worker/information-displays.css','utf8').split('/* Custom roster:').at(-1);
(async()=>{
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try {
 for(const width of [390,850,1024,1280,1440,1600,1920]){
  const page=await browser.newPage({viewport:{width,height:1000}});page.setDefaultTimeout(15000);
  if(!process.env.FILTER_TEST_LIVE){
    await page.route('**/archive.inline-reference-v1.css?**',async r=>{const res=await r.fetch();await r.fulfill({status:200,contentType:'text/css',body:await res.text()+'\n/* Custom roster:'+css});});
    await page.route('**/import-buffs.ux-foundation-v1.js?**',async r=>{
      const old=fs.readFileSync(q+'/before/worker/import-buffs.js','utf8').replace(/\r\n/g,'\n').trim();
      const candidate=fs.readFileSync(q+'/worker/import-buffs.js','utf8').replace(/\r\n/g,'\n').trim();
      const res=await r.fetch(),s=(await res.text()).replace(/\r\n/g,'\n');assert(s.includes(old));
      await r.fulfill({status:200,contentType:'application/javascript',body:s.replace(old,candidate)});
    });
  }
  await page.goto(root+'/custom-units');
  const pane=page.locator('[data-unit-facet-pane]');
  if(!await pane.evaluate(e=>e.open))await pane.locator(':scope > summary').click();
  const more=page.locator('[data-roster-advanced-search]');
  await more.locator(':scope > summary').click();
  const primary=more.locator('.roster-primary-filters');
  const banks=name=>more.locator('.roster-choice-bank[data-choice-name="'+name+'"]');
  assert.equal(await page.getByText('Advanced unit search',{exact:true}).count(),0);
  for(const k of ['relation','exact-job','equip-class','sort','cost','rarity','group'])await banks(k).waitFor({state:'visible'});
  for(const name of ['relation','exact-job','equip-class']){
    const all=banks(name).getByRole('button',{name:/\bAll$/,exact:false});
    assert.equal(await all.getAttribute('aria-pressed'),'true');
    const box=await all.boundingBox();assert(box.width>=34&&box.height<=48,JSON.stringify({width,name,box}));
  }
  const relation=banks('relation'),browse=relation.getByRole('button',{name:'Browse relation options'});
  await browse.click();
  assert.equal(await browse.getAttribute('aria-expanded'),'true');
  assert.equal(await relation.locator('.roster-choice-buttons > button:not([hidden])').count(),1+await page.locator('select[name="relation"] option').count());
  for(const label of ['Hollow Knight','Final Fantasy VII Rebirth','Valkyrie Profile']){
    const button=relation.getByRole('button',{name:'Relation: '+label,exact:true});
    const size=await button.evaluate(e=>({w:e.offsetWidth,h:e.offsetHeight,overflow:e.scrollWidth>e.clientWidth+1}));
    assert(size.w>=70&&size.h<=62&&!size.overflow,JSON.stringify({width,label,size}));
  }
  const measured=await primary.evaluate(node=>({
    panel:Math.floor(node.getBoundingClientRect().width),banks:[...node.children].filter(e=>e.offsetWidth).map(e=>[e.dataset.choiceName||e.querySelector('[name]')?.name,e.offsetWidth]),over:document.documentElement.scrollWidth>document.documentElement.clientWidth
  }));
  assert(measured.banks.filter(([key])=>['relation','effect','exact-job','equip-class'].includes(key)).every(([,w])=>w>=180),JSON.stringify({width,measured}));assert(!measured.over,JSON.stringify({width,measured}));
  if([390,1280,1920].includes(width)){
    const rel=relation.getByRole('button',{name:'Relation: Hollow Knight',exact:true});
    await rel.click();await page.waitForURL(u=>u.searchParams.get('relation')==='Hollow Knight');
    assert.equal(await rel.getAttribute('aria-pressed'),'true');
    await page.locator('[data-roster-results]').getByRole('heading',{name:'Hornet',exact:true}).waitFor();
    assert.equal(await page.locator('[data-roster-results]').getByRole('heading',{name:'Yuna',exact:true}).count(),0);
    await relation.getByRole('button',{name:'Relation: All',exact:true}).click();await page.waitForURL(u=>!u.searchParams.has('relation'));
    for(const [key,label,value] of [['exact-job','Exact job: Blade Knight','Blade Knight'],['equip-class','Can equip: Sword','2']]){
      const bank=banks(key);const query=bank.locator('input[type=search]');
      if(await query.count())await query.fill(label.split(': ')[1]);
      const item=bank.getByRole('button',{name:label,exact:true});
      await item.click();await page.waitForURL(u=>u.searchParams.get(key)===value);
      assert.equal(await item.getAttribute('aria-pressed'),'true');
      if(await query.count())await query.fill('');
      await bank.getByRole('button',{name: new RegExp('^'+label.split(': ')[0]+': All$')}).click();
      await page.waitForURL(u=>!u.searchParams.has(key));
    }
    const effect=more.locator('input[name=effect]');await effect.fill('Float');await page.waitForURL(u=>u.searchParams.get('effect')==='Float');await page.locator('[data-roster-results]').getByRole('heading',{name:'Edea',exact:true}).waitFor();assert.equal(await page.locator('[data-roster-results]').getByRole('heading',{name:'Hornet',exact:true}).count(),0);await effect.fill('');await page.waitForURL(u=>!u.searchParams.has('effect'));await banks('sort').locator('button').nth(1).click();
    await page.waitForURL(u=>u.searchParams.get('sort')==='name-desc');
  }
  console.log(width,JSON.stringify(measured));
  if(width===1920)await primary.screenshot({path:q+'/custom-filters-1920.jpg'});
  await page.close();
 }
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
