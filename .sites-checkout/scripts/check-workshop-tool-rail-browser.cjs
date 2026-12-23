
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const origin='http://workshop-fixture.test';
const DB={prepare(){return {bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
(async()=>{
 const start=performance.now(), {default:worker}=await import(pathToFileURL(resolve(process.env.WORKSHOP_TEST_WORKER??resolve(__dirname,'../dist/server/index.js'))).href);
 const browser=await chromium.launch({headless:true,...(process.env.WORKSHOP_CHROMIUM?{executablePath:process.env.WORKSHOP_CHROMIUM}:{})});
 try{await Promise.all([320,390,680,681,1280].map(async width=>{
  const ctx=await browser.newContext({viewport:{width,height:850},isMobile:width<600,hasTouch:width<600});
  await ctx.route(origin+'/**',async route=>{
   const r=route.request(),resp=await worker.fetch(new Request(r.url(),{method:r.method(),headers:{'accept-encoding':'identity'}}),{DB});
   await route.fulfill({status:resp.status,headers:Object.fromEntries(resp.headers),body:Buffer.from(await resp.arrayBuffer())});
  });
  const p=await ctx.newPage();
  try {
   for(const path of ['/party-formation','/damage-calculator','/matchup-lab']){
    assert.equal((await p.goto(origin+path,{waitUntil:'domcontentloaded'})).status(),200);
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('href')),'#workshop-content',path+' skip link is first');
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>location.hash),'#workshop-content',path+' skip link activates');
    await p.keyboard.press('Tab');
    assert.ok(await p.evaluate(()=>document.activeElement?.closest('main')!=null),path+' next control is inside the content');
    const target=await p.evaluate(()=>{
     const key=e=>e.getBoundingClientRect();
     const rail=document.querySelector('.workshop-tool-switch');
     if(!rail)return null;
     const bounds=key(rail),jump=rail.querySelector('.workshop-jump')?.getBoundingClientRect();
     const buttons=[...rail.querySelectorAll('[data-workshop-tool-link]')].map(a=>{const r=key(a);return {name:a.innerText,direction:a.dataset.direction,width:r.width,height:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom}});
     return {jump:jump?.toJSON(),buttons,bounds:bounds.toJSON(),overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
    });
    assert.ok(target&&target.buttons.length>0,path+' must render its rail at '+width+'px');
    if(path==='/damage-calculator')assert.deepEqual(target.buttons.map(b=>b.direction),['previous','next']);
    assert.ok(target.overflow<=1,path+' page reflows at '+width);
    for(const b of target.buttons){
     const name=path+' '+b.name.trim()+' at '+width+'px';
     assert.ok(b.width>=44&&b.height>=44,name+' is '+Math.round(b.width)+'x'+Math.round(b.height));
     assert.ok(b.left>=target.bounds.left-1&&b.right<=target.bounds.right+1,name+' leaves rail');
     if(width<=680)assert.ok(b.top>=target.jump.bottom-1,name+' overlaps search');
    }
    if(width<=680&&target.buttons.length===2){
     const [a,b]=target.buttons;
     assert.ok(Math.abs(a.top-b.top)<=1&&a.right<=b.left+1,path+' previous and next share their own row');
    }
   }
   for(const [map,expected] of [
    ['QE_PVP_FRI_0200','https://wotv-calc.com/JP/quests/rio-nisu-jou-shoko-2'],
    ['QE_PVP_FRI_025_6','https://wotv-calc.com/JP/quests/leonis-castle-archives-7']]){
    await p.goto(origin+'/map-browser?map='+map,{waitUntil:'domcontentloaded'});
    const source=p.getByRole('link',{name:'WOTV-CALC source',exact:true});
    assert.equal(await source.count(),1);
    assert.equal(await source.getAttribute('href'),expected,map);
    await source.focus();
    assert.ok(await source.evaluate(e=>document.activeElement===e&&e.getBoundingClientRect().height>=44));
   }
   console.log('PASS tool rail and exact map sources at '+width+'px');
  }finally{await ctx.close();}
 }));
 }finally{await browser.close();}
 console.log('Tool rail browser seconds: '+((performance.now()-start)/1000).toFixed(2));
})().catch(e=>{console.error(e);process.exitCode=1});

