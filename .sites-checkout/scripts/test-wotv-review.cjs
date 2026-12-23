const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',a='UN_FF7_P_AERT',ct='BUFF_FF7_EC_AERT_A_01B_EN';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [1440,390,320]){
  const p=await b.newPage({viewport:{width,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  if(!process.env.WBTEST_LIVE){const base=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(base,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(base,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
  await p.goto(root+'?unit='+a);await p.locator('.unit-dossier-editor').waitFor();await p.evaluate(()=>{const key=allocateTestCopy(unit,'Unit:'+unit.id);variants[unit.id]={key,level:140,kit:{}};persist();});await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
  await p.getByRole('searchbox',{name:'Filter Effects records'}).fill(ct);
  await p.locator('.effect-tree-branch').filter({has:p.locator('summary').getByText('Reraise+',{exact:true})}).locator('[data-kit-record="Buff:'+ct+'"]').first().click();
  const v=p.locator('.effect-editor').getByLabel('CT Up after Reviving · first source value',{exact:false}).first();
  await v.fill('101');await v.press('Tab');await p.locator('#reviewTab').click();
  const edits=p.locator('.review-edits'),links=p.locator('.review-links'),row=edits.locator('.review-row');
  assert.equal(await row.count(),1);
  assert.deepEqual(await row.locator('.review-value strong').allTextContents(),['100','101']);
  assert.equal(await links.locator('.review-row').count(),3);
  assert.equal(await links.locator('.review-binding').count(),1);
  assert.match(await links.innerText(),/Reraise\+.*TEST kit assignment/s);
  assert(!/BUFF_|SK_|copy:\d/.test(await p.locator('#review').innerText()));
  assert.equal(await links.evaluate(n=>getComputedStyle(n).textAlign),'center');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await row.getByText('Technical details',{exact:true}).click();assert.match(await row.innerText(),new RegExp(ct+'1'));
  await p.locator('.review-summary button').filter({hasText:/Cloud/}).click();assert.equal(await p.locator('.review-row').count(),0);
  await p.locator('.review-summary button').filter({hasText:/Aerith/}).click();
  await row.getByRole('button',{name:'Discard proposal',exact:true}).click();assert.equal(await edits.locator('.review-row').count(),0);assert.equal(await links.locator('.review-row').count(),3);
  await p.locator('#undoDraft').click();assert.equal(await edits.locator('.review-row').count(),1);
  await p.reload();await p.locator('#reviewTab').click();assert.equal(await p.locator('.review-edits .review-row').count(),1);
  assert.deepEqual(errors,[]);await p.close();console.log(width+'px: visible named value, three rewires, TEST binding, centered right column, IDs disclosed on demand, filter/undo/reload verified');
 }
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});

