const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',A='UN_FF7_P_AERT',T='UN_FF7_P_TIFA',N='UN_NIER_P_N9TS';
(async()=>{const d=await(await fetch(root+'/data')).json(),b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of [1440,390,320]){
 const p=await b.newPage({viewport:{width,height:900}}),err=[];p.setDefaultTimeout(8500);p.on('pageerror',e=>err.push(e.message));
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
 await p.goto(root+'?unit='+A);
 await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
 const all=p.getByRole('button',{name:'All 11 units',exact:true}),local=p.getByRole('button',{name:'This unit',exact:true}),search=p.getByRole('searchbox',{name:'Filter Effects records'}),detail=p.locator('#kitDetail');
 const buttons=p.locator('[data-all-effect-unit]'),read=()=>p.evaluate(k=>localStorage.getItem(k),'workshop:tactician-ff7-draft:'+d.revision);
 const before=await read();
 assert.equal(await local.getAttribute('aria-pressed'),'true');
 await search.fill('healback');assert.deepEqual(await p.locator('.effect-tree-branch summary').allTextContents(),['Reactionary Heal']);
 await all.click();assert.equal(await search.inputValue(),'healback');assert.equal(await all.getAttribute('aria-pressed'),'true');
 assert.equal(await detail.locator('input,select,textarea').count(),0);
 assert.equal(await p.locator('[data-all-effect-count]').innerText(),'3 matches across 3 units.');
 assert.deepEqual((await buttons.evaluateAll(bs=>bs.map(x=>[x.dataset.allEffectUnit,x.dataset.allEffectRecord]))).sort(),[
 [A,'Buff:BUFF_FF7_AERT_R_1'],[T,'Buff:BUFF_FF7_TIFA_R_1'],[N,'Buff:BUFF_LW_VIK_R_1_T']].sort());
 await p.locator('[data-all-effect-unit="'+T+'"]').click();
 assert.equal(await local.getAttribute('aria-pressed'),'true');assert.match(await p.locator('#unitTag').innerText(),/^Tifa\b/);
 assert.match(await detail.locator('.effect-record-trace').innerText(),/Counter Chakra/);
 assert.match(await detail.textContent(),/BUFF_FF7_TIFA_R_1/);
 assert.equal(await read(),before);
 await all.click();await search.fill('HP Absorb');
 assert(await buttons.count()>1);assert.equal(await buttons.filter({hasText:'Reactionary Heal'}).count(),0);
 const drain=buttons.filter({hasText:'Drain Rush'});assert.equal(await drain.count(),1);await drain.click();
 assert.equal(await detail.locator('h2').textContent(),'Drain Rush');
 assert.match(await p.locator('#unitTag').innerText(),/^9S\b/);assert.equal(await read(),before);
 await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
 await all.click();await search.fill('Forel healback');
 assert.equal(await buttons.count(),0);assert.equal(await p.getByRole('link',{name:'Search the full Workshop roster'}).getAttribute('href'),'https://visions-workshop.compassionatebush5.chatgpt.site/search');
 await search.fill('HP');const first=await buttons.first().getAttribute('data-all-effect-record');
 assert.equal(await buttons.count(),20);await p.getByRole('button',{name:'Next',exact:true}).click();
 assert.notEqual(await buttons.first().getAttribute('data-all-effect-record'),first);
 await search.fill('Counter Chakra');assert(await buttons.count()>=1);assert(await buttons.count()<20);
 await search.fill('Tifa healbacks');assert.equal(await buttons.count(),1);await search.press('Enter');assert.match(await p.locator('#unitTag').innerText(),/^Tifa\b/);
 assert.equal(await read(),before);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(err,[]);
 console.log(width+'px: scoped default, all-unit healback vs HP Absorb, exact read-only discovery and record jump, no-match, pagination, Enter and unchanged draft storage');
 await p.close();
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

