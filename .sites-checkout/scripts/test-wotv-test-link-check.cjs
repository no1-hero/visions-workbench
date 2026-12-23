const assert=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',T='UN_FF7_P_TIFA',A='UN_FF7_P_AERT',guard='BUFF_LW_TIM_M_1_T_2';
(async()=>{const d=await(await fetch(root+'/data')).json(),b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of [1440,390,320]){
 const p=await b.newPage({viewport:{width,height:900}}),err=[];p.setDefaultTimeout(8500);p.on('pageerror',e=>err.push(e.message));
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
 const nav=()=>p.getByRole('navigation',{name:'Kit editor sections'}),review=()=>p.locator('#reviewTab').click(),audit=p.getByRole('region',{name:'TEST link check'}),uv=name=>p.locator('.review-unit').filter({has:p.getByRole('heading',{name:name+' (TEST)',exact:true})}),issue=x=>uv(x).locator('.test-link-check');
 const status=async name=>Number(await issue(name).getAttribute('data-issues'));
 const data=()=>p.evaluate(rev=>JSON.parse(localStorage.getItem('workshop:tactician-ff7-draft:'+rev)),d.revision);
 await p.goto(root+'?unit='+T+'&formation=1');
 // A legacy sparse draft genuinely falls back to an original when its manual link is removed.
 // Full forks keep their copied defaults and are exercised in test-wotv-full-fork-popup.
 await p.getByRole('button',{name:'Create Lv. 140 TEST',exact:true}).waitFor();
 await p.evaluate(()=>{const key=allocateTestCopy(unit,'Unit:'+unit.id);if(!key)throw Error('Could not build legacy fixture');variants[unit.id]={key,level:140,kit:{}};persist();paint();});
 await p.getByRole('button',{name:'Stage Omnistrike range 2 (both versions)',exact:true}).click();await review();
 assert.equal(await status('Tifa'),0);assert.match(await issue('Tifa').innerText(),/9 required TEST links/);assert.match(await issue('Tifa').innerText(),/[1-9]\d* shared original references kept/);
 const healthy=await data(),v=healthy.variants[T];assert.equal(Object.keys(v.linkPlan.edges).length,9);
 await uv('Tifa').locator('.review-links .review-row').first().getByRole('button',{name:'Discard proposal'}).click();
 assert.equal(await issue('Tifa').locator('[data-link-issue="original"]').count(),1);
 await p.reload();await review();assert.equal(await issue('Tifa').locator('[data-link-issue="original"]').count(),1);
 // Older Tifa pilots do not have a stored link plan.
 await p.evaluate(rev=>{const k='workshop:tactician-ff7-draft:'+rev,s=JSON.parse(localStorage.getItem(k));delete s.variants.UN_FF7_P_TIFA.linkPlan;localStorage.setItem(k,JSON.stringify(s));},d.revision);
 await p.reload();await review();assert.equal(await issue('Tifa').locator('[data-link-issue="original"]').count(),1);
 // The checked data must not be silently repaired by Review.
 assert.equal(Object.values((await data()).draft).filter(x=>x.path[0]!=='range_l').length,8);
 // Delete a target from the stored draft. Expected bindings must still flag the missing copy on reload.
 const broken=JSON.parse(JSON.stringify(healthy));const target=Object.values(v.linkPlan.edges)[0].to;delete broken.copies[target];
 await p.evaluate(({rev,broken})=>localStorage.setItem('workshop:tactician-ff7-draft:'+rev,JSON.stringify(broken)),{rev:d.revision,broken});
 await p.reload();await review();assert((await issue('Tifa').locator('[data-link-issue="missing"]').count())>0);
 // Aerith has a mirrored link through the parent ability and the extension. Dropping only the direct
 // assignment still leaves the effect reachable, so missing-link detection must not rely on orphans.
 await p.goto(root+'?unit='+A);await p.locator('.unit-dossier-editor').waitFor();await p.evaluate(()=>{const key=allocateTestCopy(unit,'Unit:'+unit.id);variants[unit.id]={key,level:140,kit:{}};persist();});await nav().getByRole('button',{name:'Effects',exact:true}).click();
 await p.getByRole('searchbox',{name:'Filter Effects records'}).fill(guard);
 await p.locator('.effect-tree-branch').filter({has:p.locator('summary').getByText('Guard Haste',{exact:true})}).locator('[data-kit-record="Buff:'+guard+'"]').first().click();
 const val=p.locator('.effect-editor').getByLabel('DEF Up while Haste is active · first source value',{exact:false}).first();await val.fill('6');await val.press('Tab');
 await review();assert.equal(await status('Aerith'),0);assert.match(await issue('Aerith').innerText(),/3 required TEST links/);
 const direct=uv('Aerith').locator('.review-links .review-row').filter({hasText:'Target effect 2'});
 await direct.getByRole('button',{name:'Discard proposal'}).click();assert.equal(await issue('Aerith').locator('[data-link-issue="original"]').count(),1);
 assert.equal(await issue('Aerith').locator('[data-link-issue="unassigned"]').count(),0);
 await p.locator('#undoDraft').click();assert.equal(await status('Aerith'),0);
 await p.reload();await review();assert.equal(await status('Aerith'),0);assert.deepEqual(err,[]);
 await p.close();console.log(width+'px: healthy TEST graphs, legitimate shared originals, stale original after discard/reload, legacy pilot, lost copy, mirrored-edge warning and Undo');
}
}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
