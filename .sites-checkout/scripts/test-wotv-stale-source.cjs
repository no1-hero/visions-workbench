const assert=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',id='UN_FF7_P_AERT',unit='Unit:'+id,old='9'.repeat(64);
const ns='workshop:tactician-ff7-draft:';
const entry=(p,b,a)=>({unit:id,key:unit,path:p,before:b,after:a});
(async()=>{const d=await(await fetch(root+'/data')).json(),b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const hp=d.records[unit].raw.status.at(-1).hp,mp=d.records[unit].raw.status.at(-1).mp,atk=d.records[unit].raw.status.at(-1).atk;
 const initial={draft:{stale:entry(['status',2,'hp'],hp-1,hp+5),valid:entry(['status',2,'mp'],mp,mp+1),removed:entry(['status',2,'not_a_real_stat'],3,4)}};
 const historical={draft:{older:entry(['status',2,'hp'],hp-2,hp+4),equal:entry(['status',2,'atk'],atk,atk+1)}};
 try{for(const width of [1440,390,320]){
 const p=await b.newPage({viewport:{width,height:900}});p.setDefaultTimeout(7500);
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
 await p.goto(root+'?unit='+id); await p.waitForFunction(()=>typeof storeKey!=='undefined'&&data?.records&&unit?.id); await p.evaluate(({initial,historical,prev})=>{localStorage.setItem(storeKey,JSON.stringify(initial));localStorage.setItem(prev,JSON.stringify(historical));},{initial,historical,prev:ns+old}); await p.reload(); await p.waitForFunction(()=>typeof storeKey!=='undefined'&&data?.records&&unit?.id); const stats=()=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Stats',exact:true}).click();
 const review=()=>p.locator('#reviewTab').click();
 const check=p.getByRole('region',{name:'Launcher source check'});
 const holds=check.locator('.source-held-rows .source-check-row');
 const read=()=>p.evaluate(({key,prev})=>({current:JSON.parse(localStorage.getItem(storeKey)),old:JSON.parse(localStorage.getItem(prev)),active:Object.values(draft)}),{key:ns+d.revision,prev:ns+old});
 await review();
 assert.equal(await holds.count(),2);assert.equal(await check.locator('[data-source-check="field-unavailable"]').count(),1);
 assert.equal(await p.locator('.review-row').count(),1);
 assert.deepEqual(await holds.filter({hasText:'Raw HP'}).locator('.source-check-values strong').allTextContents(),[String(hp-1),String(hp),String(hp+5)]);
 let state=await read();assert.deepEqual(state.current,initial);assert.deepEqual(state.old,historical);assert.equal(state.active.length,1);assert.equal(state.active[0].path[2],'mp');
 await check.getByText('Compare a previous workbench snapshot',{exact:true}).click();await check.getByLabel('Previous Launcher snapshot').selectOption(ns+old);
 const history=check.locator('.source-history-rows');
 assert.match(await history.innerText(),/1 need review · 1 still match/);
 assert.equal(await history.locator('[data-source-check="matches"]').count(),1);
 assert.deepEqual((await read()).old,historical);assert.equal((await read()).active.length,1);
 await p.locator('#kitTab').click();await stats();assert.equal(await p.getByRole('spinbutton',{name:'HP TEST draft',exact:true}).inputValue(),String(hp));
 const attack=p.getByRole('spinbutton',{name:'ATK TEST draft',exact:true});
 await attack.fill(String(atk+2));await attack.press('Tab');
 state=await read();assert.equal(state.current.sourceHeld.length,2);assert.equal(Object.keys(state.current.draft).length,2);assert.deepEqual(state.old,historical);
 await p.reload();await review();assert.equal(await holds.count(),2);assert.equal(await p.locator('.review-row').count(),2);
 assert.equal((await read()).active.some(x=>x.path[2]==='hp'),false);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.close();console.log(width+'px: exact prior/current/proposed values, held edit persists through save/reload, valid edits stay active, old snapshots compare without loading or changes');
 }
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
