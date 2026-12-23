
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const o=process.env.WORKSHOP_ORIGIN||'http://127.0.0.1:4200';
const rows=[
 ['/equipment','Equipment','/art/lions-fang.png','.equipment-tile-art img','Gatling Gun'],
 ['/espers','Espers','/art/esper-battle-un-lw-s-bahm.webp','.esper-catalog-identity .catalog-thumbnail','Bahamut'],
 ['/vision-cards','Vision Cards','/art/vc-ref-vc-lw-family.webp','.vc-tile-art img.catalog-thumbnail','Black Rose']
];
const luminance=rgb=>{const a=rgb.match(/\d+/g).slice(0,3).map(x=>+x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2]};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true,args:['--disable-gpu']});
 try{const revisions=await Promise.all([320,390,1920].map(async width=>{
  const p=await browser.newPage({viewport:{width,height:925},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
  const revisions=new Set();
  async function go(url){const r=await p.goto(o+url,{waitUntil:'domcontentloaded'});assert.equal(r.status(),200,url);revisions.add(r.headers()['x-workshop-local-revision']);}
  const safe=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),width+' overflow at '+p.url());
  try {
   await go('/');
   assert.equal(await p.locator('.workshop-home-groups a[href="/party-formation"]').textContent(),'Party Formation');
   assert.equal(await p.locator('.workshop-home-groups a[href="/materia"]').textContent(),'Truststones');
   assert.equal(await p.locator('.workshop-home-groups a[href="/matchup-lab"]').last().textContent(),'Compare saved formations');
   assert.equal(await p.locator('[data-home-backdrop] img').getAttribute('src'),'/art/vc-ref-vc-lw-family.webp');
   assert.equal(await p.locator('[data-home-formation-title]').textContent(),'Build a formation');
   await p.evaluate(()=>localStorage.setItem('visions-workshop:last-party:v1','?unit=un-ff1-p-wrol'));
   await p.reload({waitUntil:'domcontentloaded'});
   assert.equal(await p.locator('[data-home-formation-title]').textContent(),'Resume Formation');
   await safe();
   for(const [path,label,art,thumb,query] of rows){
    await go(path+'?'+new URLSearchParams({q:query}));
    const h=p.locator('.workshop-reference-heading');
    const img=h.locator('.workshop-catalog-header-art');
    assert.equal(await img.getAttribute('src'),art);
    assert.equal(await img.getAttribute('alt'),'');
    await img.evaluate(i=>i.decode());
    assert.equal((await h.locator('h1').innerText()).trim(),label);
    const nav=p.locator('.player-nav-desktop a[href="'+path+'"]');
    assert.equal((await nav.textContent()).trim(),label);
    assert.equal(await nav.getAttribute('aria-current'),'page');
    const head=await h.locator('.workshop-page-emblem').evaluate(i=>getComputedStyle(i).color);
    const sidebar=await nav.locator('svg').evaluate(i=>getComputedStyle(i).color);
    assert.equal(head,sidebar,label+' accent');
    const titleColor=await h.locator('h1').evaluate(i=>getComputedStyle(i).color);
    assert.ok((luminance(titleColor)+.05)/(luminance('rgb(89, 75, 59)')+.05)>=4.5,label+' worst-case background contrast');
    const t=p.locator(thumb).first();
    await t.scrollIntoViewIfNeeded();
    await t.evaluate(i=>i.decode());
    assert.equal(await t.evaluate(i=>getComputedStyle(i).objectFit),'contain');
    if(path==='/vision-cards')assert.doesNotMatch(await t.getAttribute('src'),/vc-ref-/,'use game thumbnail, not full art');
    if(path==='/espers')assert.match(await t.getAttribute('src'),/esper-archive-/,'use game portrait, not header art');
    assert.equal(await p.locator('.reference-catalog input[name=q]').first().inputValue(),query);
    await safe();
    await t.locator('xpath=ancestor::a[1]').focus();
    const a=t.locator('xpath=ancestor::a[1]');
    assert.ok(await a.evaluate(i=>i.matches(':focus-visible')&&getComputedStyle(i).outlineWidth!=='0px'),label+' keyboard focus');
    const href=await a.getAttribute('href');
    assert.equal(new URLSearchParams(new URL(href,o).searchParams.get('fromCatalog')).get('q'),query);
    await p.keyboard.press('Enter');
    await p.waitForURL(u=>u.pathname.startsWith(path+'/'));
    await p.locator('a[href="'+path+'?'+new URLSearchParams({q:query})+'"]').first().focus();
    await p.keyboard.press('Enter');
    await p.waitForURL(u=>u.pathname===path&&u.searchParams.get('q')===query);
    assert.equal(await p.locator('.reference-catalog input[name=q]').first().inputValue(),query);
   }
   await go('/materia');
   assert.equal((await p.locator('h1').innerText()).trim(),'Truststones');
   assert.equal((await p.locator('.player-nav-desktop a[href="/materia"]').textContent()).trim(),'Truststones');
   await safe();
   await go('/party-formation');
   assert.equal((await p.locator('h1').innerText()).trim(),'Party Formation');
   const alias=await p.request.get(o+'/unit-builder',{maxRedirects:0});assert.equal(alias.headers().location,'/party-formation');
   console.log('PASS '+width+'px: navigation, art and frames, known filter round trips, focus, no overflow');
   return [...revisions];
  }finally{await p.close();}
 }));assert.equal(new Set(revisions.flat()).size,1,'tests must cover one preview build');console.log('Local preview build '+revisions[0][0]);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
