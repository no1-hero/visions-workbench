
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin=process.env.WORKSHOP_ORIGIN??'http://127.0.0.1:4200';
(async()=>{
 const started=performance.now();
 const browser=await chromium.launch({headless:true,...(process.env.WORKSHOP_CHROMIUM?{executablePath:process.env.WORKSHOP_CHROMIUM}:{})});
 try{await Promise.all([[320,100],[390,100],[1280,100],[640,200],[1280,200]].map(async ([width,scale])=>{
  const p=await browser.newPage({viewport:{width,height:850},isMobile:width<700,hasTouch:width<700});
  try{for(const route of ['/equipment','/vision-cards','/espers']){
   const name=route+' at '+width+'px / '+scale+'% text';
   assert.equal((await p.goto(origin+route,{waitUntil:'domcontentloaded'})).status(),200,name);
   if(scale===200)await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'));
   const state=await p.evaluate(async()=>{
    await document.fonts.ready;
    const root=document.documentElement, controls=document.querySelector('.reference-catalog-filters');
    const rect=controls?.getBoundingClientRect();
    return {scroll:root.scrollWidth-root.clientWidth, filterWidth:rect?.width??0,right:rect?.right??0,viewport:root.clientWidth};
   });
   assert.ok(state.filterWidth>0&&state.right<=state.viewport+1,name+' filter box must fit');
   assert.ok(state.scroll<=1,name+' should not have page-wide overflow: '+state.scroll+'px');
  }}finally{await p.close();}
  console.log('PASS three catalog reflow checks at '+width+'px / '+scale+'% text');
 }));
 }finally{await browser.close();}
 console.log('Catalog browser seconds '+((performance.now()-started)/1000).toFixed(2));
})().catch(e=>{console.error(e);process.exitCode=1});

