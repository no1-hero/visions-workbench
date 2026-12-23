
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const url='http://127.0.0.1:4200',key='visions-workshop:formation-templates:v1';
const teams=[{name:'Quick QA Sterne',search:'?unit=UN_LW_P_STRN_02&gear1=AF_FFT_SWO_001_6'},{name:'Quick QA Kain',search:'?unit=UN_FF4_P_KAIN'}];
(async()=>{ const b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true,args:['--disable-gpu']});
try{await Promise.all([320,390,1920].map(async width=>{
 const p=await b.newPage({viewport:{width,height:width<700?844:1080},isMobile:width<700,hasTouch:width<700});
 const errs=[]; p.on('pageerror',x=>{errs.push(x.message);console.log('PAGEERROR',width,x.message)});
 p.setDefaultTimeout(12000);
 try{
 await p.addInitScript(({key,teams})=>{if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(teams));},{key,teams});
 const r=await p.goto(url+'/matchup-lab',{waitUntil:'domcontentloaded'});assert.equal(r.status(),200);
 assert.ok(+r.headers()['x-workshop-local-revision']>25);
 const q=s=>p.locator('[data-lab-quick'+(s?'-'+s:'')+']');
 assert.equal(await q().isVisible(),false);
 async function select(side,label){
  await p.locator('[data-lab-side='+side+']').evaluate(x=>x.closest('[data-lab-saved-picker]').querySelector('[data-lab-open-saves]').click());
  await p.getByRole('button',{name:label,exact:true}).click();
 }
 await select('a',teams[0].name);await select('b',teams[1].name);
 await q().waitFor();
 console.log('loaded',width,r.headers()['x-workshop-local-revision'],await q('open').evaluate(e=>e.getBoundingClientRect().bottom+scrollY),await q('direction').innerText());
 assert.match(await q('direction').innerText(),/P1.*attacks.*P2/i);
 assert.ok(await q('open').evaluate(el=>el.getBoundingClientRect().bottom+scrollY<=innerHeight),width+' button below first fold');
 await q('open').focus();await p.keyboard.press('Enter');await q('dialog').waitFor();
 await q('dialog').getByRole('button',{name:/Equipment 1:/}).click();
 await q('query').fill('Daybreak Gloom');await q('query').press('Enter');
 const choice=q('candidates').getByRole('button',{name:/Daybreak Gloom/}).first();await choice.waitFor();await choice.click();
 await q('result').locator('[data-ko]').waitFor();
 assert.match(await q('result').innerText(),/Daybreak Gloom/);
 assert.match(await q('result').innerText(),/Damage on hit/);
 console.log('result',width,(await q('result').innerText()).replace(/\s+/g,' '));
 assert.equal(await p.locator('summary').getByText('All attacks against this target',{exact:true}).count(),1);
 await q('undo').focus();await p.keyboard.press('Enter');assert.equal(await q('undo').isVisible(),false);
 assert.ok(await q('open').evaluate(x=>x===document.activeElement));
 await q('reverse').click();assert.match(await q('direction').innerText(),/P2.*attacks.*P1/i);
 assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),teams);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
 assert.deepEqual(errs,[]);
 console.log('PASS',width);
 }catch(e){console.log('STATE',width,await p.locator('[data-lab-quick-status]').textContent().catch(()=>null),await p.locator('[data-lab-quick-dialog-status]').textContent().catch(()=>null));throw e}
 finally{await p.close();}
}));} finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});