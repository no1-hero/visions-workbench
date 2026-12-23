
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const t=performance.now();
 const b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true});
 const origin=process.env.WORKSHOP_ORIGIN??'http://127.0.0.1:4200',key='visions-workshop:formation-templates:v1';
 try{for(const width of [360,1280]){
 const ctx=await b.newContext({viewport:{width,height:820},isMobile:width===360,hasTouch:width===360});
 try{
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
 await p.goto(origin+'/');
 await p.evaluate(key=>{localStorage.setItem(key,JSON.stringify([{name:'Agile Delta',search:'?unit=UN_LW_P_ELDE'},{name:'Bulwark Echo',search:'?unit=UN_LW_P_RUFF'},{name:'Long Formation Name For Search Test',search:'?unit=UN_FF5_P_BATZ'}]));localStorage.setItem('visions-workshop:last-party:v1','?unit=UN_LW_P_ELDE');},key);
 await p.goto(origin+'/matchup-lab');
 const a=p.locator('[data-lab-saved-picker]:has([data-lab-side=a]) [data-lab-open-saves]');
 const b=p.locator('[data-lab-saved-picker]:has([data-lab-side=b]) [data-lab-open-saves]');
 await a.focus();await p.keyboard.press('Enter');
 const search=p.locator('[data-lab-save-search]');await search.waitFor();
 assert.ok(await search.evaluate(e=>document.activeElement===e));
 await search.fill('Does not exist');assert.equal(await p.locator('[data-lab-saved-value]:visible').count(),0);
 assert.match(await p.locator('[data-lab-save-count]').innerText(),/No saved formations match/);
 await search.fill('DELTA');assert.deepEqual(await p.locator('[data-lab-saved-value]:visible').allTextContents(),['Agile Delta']);
 await p.keyboard.press('Enter');await search.waitFor({state:'hidden'});assert.ok(await a.evaluate(e=>document.activeElement===e));assert.equal(await p.locator('[data-lab-side=b]').inputValue(),'');
 await b.click();await search.fill('echo');await p.getByRole('button',{name:'Bulwark Echo',exact:true}).click();
 const map=p.locator('[data-lab-open-map]');
 await p.waitForFunction(()=>!document.querySelector('[data-lab-open-map]').disabled);
 await p.locator('[data-lab-value="1"]').click();
 await p.waitForFunction(()=>document.querySelector('[data-lab-settings-summary]').textContent.startsWith('Forecast setup: Quest')&&!document.querySelector('[data-lab-open-map]').disabled);
 await p.reload();
 await p.waitForFunction(()=>!document.querySelector('[data-lab-open-map]').disabled&&document.querySelector('[data-lab-settings-summary]').textContent.startsWith('Forecast setup: Quest'));
 assert.equal(await p.locator('[data-lab-value="1"]').getAttribute('aria-pressed'),'true');
 assert.deepEqual(await p.locator('[data-lab-side]').evaluateAll(es=>es.map(e=>e.value)),['1','2']);
 await p.locator('[data-lab-saved-picker]:has([data-lab-side=a]) [data-lab-follow-button]').click();
 await p.waitForFunction(()=>document.querySelector('[data-lab-side=a]').value==='live'&&!document.querySelector('[data-lab-open-map]').disabled);
 assert.equal(await p.locator('[data-lab-side=b]').inputValue(),'2');
 await a.click();await search.fill('delta');await p.getByRole('button',{name:'Agile Delta',exact:true}).click();
 await p.waitForFunction(()=>!document.querySelector('[data-lab-open-map]').disabled);
 await map.click();await p.waitForURL('**/map-browser**');await p.locator('.friend-map-side-portraits').first().waitFor({state:'attached'});
 const token=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('visions-workshop:matchup-map-handoff:v1')));
 assert.deepEqual([token.mode,token.sides.a.name,token.sides.b.name],['1','Agile Delta','Bulwark Echo']);
 assert.deepEqual(errors,[]);
 await p.evaluate(()=>sessionStorage.setItem('visions-workshop:formation-lab-baseline:v1',JSON.stringify({v:1,mode:'4',search:'?unit=UN_LW_P_ELDE&mode=4'})));
 await p.goto(origin+'/matchup-lab?from=formation');
 await p.waitForFunction(()=>document.querySelector('[data-lab-value="4"]')?.getAttribute('aria-pressed')==='true');
 assert.match(await p.locator('[data-lab-pinned-notice]').innerText(),/pinned snapshot/);
 await p.goto(origin+'/matchup-lab');
 await p.waitForFunction(()=>document.querySelector('[data-lab-value="1"]')?.getAttribute('aria-pressed')==='true');
 console.log('PASS Lab at '+width+': keyboard, empty state, two saves, re-open, mode, real Map Browser handoff.');
 }finally{await ctx.close();}
 }console.log('Lab browser seconds '+((performance.now()-t)/1000).toFixed(2));}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

