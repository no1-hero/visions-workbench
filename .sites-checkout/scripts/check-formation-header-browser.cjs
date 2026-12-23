
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const origin='http://workshop-fixture.test';
const owner='fixture@example.test';
const query='?'+new URLSearchParams({unit:'UN_LW_P_STRN_02','p2-unit':'UN_FF5_P_LENA','p3-unit':'UN_FFT_P_GFGR',mode:'4'});
(async()=>{
 const start=performance.now();
 const {default:worker}=await import(pathToFileURL(resolve(__dirname,'../dist/server/index.js')).href);
 // Authenticate only our in-memory WBEL fixture. Production and the actual
 // offline listener are never contacted or given simulated owner headers.
 const env={DB,WORKSHOP_OWNER_EMAIL:owner};
 assert.equal((await worker.fetch(new Request(origin+'/wbel/formation'+query),env)).status,403);
 const browser=await chromium.launch({headless:true,...(process.env.WORKSHOP_CHROMIUM?{executablePath:process.env.WORKSHOP_CHROMIUM}:{})});
 try{
  await Promise.all([320,390,1280].map(async width=>{
   const context=await browser.newContext({viewport:{width,height:840},isMobile:width<600,hasTouch:width<600});
   try{
    await context.route(origin+'/**',async route=>{
     const request=route.request();
     const opts={method:request.method(),headers:{'accept-encoding':'identity','oai-authenticated-user-email':owner}};
     if(!['GET','HEAD'].includes(opts.method))opts.body=request.postData()??undefined;
     const reply=await worker.fetch(new Request(request.url(),opts),env);
     await route.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:Buffer.from(await reply.arrayBuffer())});
    });
    for(const path of ['/party-formation','/wbel/formation']){
     const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
     try{
      const tag=path+' at '+width+'px';
      assert.equal((await page.goto(origin+path+query)).status(),200,tag);
      const grid=page.locator('.formation-grid'),head=grid.locator('.formation-nameplate-with-actions').first();
      assert.equal(await head.locator('button[data-formation-move]').count(),1,tag);
      assert.equal(await head.locator('button[data-party-remove-slot]').count(),1,tag);
      const geometry=await head.evaluate(node=>{
       const title=node.querySelector('h2').getBoundingClientRect(),bounds=node.getBoundingClientRect();
       return {titleRight:title.right,containerRight:bounds.right,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
        buttons:[...node.querySelectorAll('.formation-header-actions button')].map(e=>{const b=e.getBoundingClientRect();return [b.left,b.right,b.top,b.width,b.height]})};
      });
      assert.equal(geometry.buttons.length,2,tag);
      const [move,remove]=geometry.buttons;
      assert.ok(geometry.titleRight<=move[0]+1,tag+' unit name overlaps Move');
      assert.ok(move[1]<=remove[0]+1&&Math.abs(move[2]-remove[2])<=1,tag+' Move and Remove must sit side-by-side');
      assert.ok(remove[1]<=geometry.containerRight+1&&geometry.overflow<=1,tag+' header or page overflows');
      assert.ok([move,remove].every(box=>box[3]>=44&&box[4]>=44),tag+' project primary touch target');
      const portrait=grid.locator('button[data-party-formation-field="unit"]:visible').first();
      for(const trigger of [portrait,head.getByRole('button',{name:'Move slot',exact:true})]){
       await trigger.focus();
       await page.keyboard.press('Enter');
       const dialog=page.locator('dialog[open]').first();
       await dialog.waitFor({state:'visible'});
       assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)),tag+' focus must enter the modal');
       await page.keyboard.press('Escape');
       await dialog.waitFor({state:'hidden'});
       assert.ok(await trigger.evaluate(el=>document.activeElement===el),tag+' focus must return to the opener');
      }
      assert.deepEqual(errors,[],tag);
      console.log('PASS '+tag);
     }finally{await page.close();}
    }
   }finally{await context.close();}
  }));
 }finally{await browser.close();}
 console.log('Formation header browser seconds: '+((performance.now()-start)/1000).toFixed(2));
})().catch(e=>{console.error(e);process.exitCode=1});

