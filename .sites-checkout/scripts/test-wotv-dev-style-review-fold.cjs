
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1920,height:925}}),c=process.env.WBCAND,err=[];p.setDefaultTimeout(9000);p.on('pageerror',e=>err.push(e.message));
 if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
 await p.goto(root+'?unit=UN_FF7_P_AERT');
 const dossier=p.locator('.unit-dossier-editor');await dossier.waitFor();
 const fold=p.locator('#review .review-unchanged-assignments'),review=p.locator('#reviewTab');
 const box=await p.locator('#views').boundingBox(),main=await p.locator('main').boundingBox();
 assert(box.x+box.width<main.x);
 const ray=dossier.locator('.unit-dossier-row').filter({has:p.getByText('Ray of the Ancients',{exact:true})});const row=await ray.boundingBox();
 const chips=await ray.locator(':scope>.unit-dossier-chips').boundingBox();
 assert(row.x+row.width-chips.x-chips.width<42);
 assert.match(await ray.innerText(),/185%.*20 AP/s);
 assert.equal(await ray.evaluate(n=>getComputedStyle(n).backgroundImage),'linear-gradient(rgb(73, 61, 48), rgb(57, 48, 39))');
 assert.equal(await dossier.locator('.unit-dossier-base h3').evaluate(n=>getComputedStyle(n).textTransform),'uppercase');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
 if(c)await p.screenshot({path:path.join(c,'dev-dossier.jpg'),type:'jpeg',quality:60});
 const seedLegacyFull=()=>p.evaluate(()=>{
 const u=unit,src='Unit:'+u.id;
 const key=allocateTestCopy(u,src);
 if(!key)throw Error('legacy unit fixture has no ID');
 const v=variants[u.id]={key,level:140,kit:{},fullFork:true};
 for(const source of forkGraph(u).keys())if(source!==src){const copy=allocateTestCopy(u,source);if(!copy)throw Error(source);v.kit[source]=copy;expectTestBinding(v,source,copy);}
 persist();paint();
});
 await seedLegacyFull();await review.click();
 assert.equal(await fold.count(),1);assert.equal(await fold.evaluate(n=>n.open),false);
 assert.match(await fold.locator(':scope>summary').innerText(),/97 automatic TEST links/);
 assert.equal(await p.locator('.review-binding:visible').count(),0);
 await fold.locator(':scope>summary').focus();await p.keyboard.press('Enter');assert.equal(await p.locator('.review-binding:visible').count(),97);
 await fold.locator(':scope>summary').click();assert.equal(await p.locator('.review-binding:visible').count(),0);
 const outcome=await p.evaluate(()=>{
   const base='Skill:SK_FF7_AERT_M_1',k=formRecord(base),r=sourceFor(k),f=r.fields.find(x=>x.kind==='reference'&&x.target==='Buff'),original=kitVal(k,f);
   const alternative=Object.entries(copies).find(([id,c])=>id!==original&&c.source==='Buff:'+f.before);
   const dst=alternative?.[0]||cloneDraft(original,false,false);
   if(!stage(k,f.path,dst,false))throw Error('Expected Tactician effect rewire');
   paintReview();
   return {manual:document.querySelectorAll('#review .review-row[data-review-kind=link]').length,folded:document.querySelector('.review-unchanged-assignments').open};
 });
 assert.deepEqual(outcome,{manual:1,folded:false});
 assert.equal(await p.locator('.review-row[data-review-kind="link"]:visible').count(),1);
 const n=await p.evaluate(()=>{const v=variants[unit.id];delete copies[v.kit['Skill:SK_FF7_AERT_M_2']];paintReview();return reviewTestLinks(unit).issues.length;});
 assert(n>0);assert(await p.locator('.test-link-issues').first().isVisible());
 assert.match(await p.locator('.review-binding:visible').first().innerText(),/Pray .* proposed TEST assignment/);
 assert.deepEqual(err,[]);
 console.log('Desktop Workshop shell and donor CSS verified; 97 automatic assignments folded, opened by keyboard, explicit rewire and broken-link warnings stayed visible.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

