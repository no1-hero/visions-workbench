
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const base='http://127.0.0.1:4200/_offline/wotv-record-workbench', unit='UN_FF7_P_TIFA';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [860,1440]){
  const p=await b.newPage({viewport:{width,height:960}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(9000);
  if(process.env.WB_REVIEW_APP)await p.route(base+'/app.js',r=>r.fulfill({path:process.env.WB_REVIEW_APP,contentType:'application/javascript'}));
  const root=await(await p.request.get(base+'/data')).json(),src=root.records['UnitAbilityBoard:'+unit].raw;
  const form=base+'?unit='+unit+'&formation=1';
  await p.goto(form);
  await p.getByRole('button',{name:'Create Lv. 140 TEST',exact:true}).click();
  const snap=()=>p.evaluate(r=>localStorage.getItem('workshop:tactician-ff7-draft:'+r),root.revision);
  const created=await snap();const first=JSON.parse(created);
  assert.equal(Object.keys(first.copies).length,2);
  assert.equal(Object.keys(first.draft).length,0);
  const tab=p.locator('#reviewTab');assert.equal(await tab.innerText(),'Review drafts (0 proposals)');await tab.click();
  const review=p.locator('#review'),row=review.locator('.review-unit');
  assert.match(await row.locator('.review-copies>summary').innerText(),/TEST copies \(2\)/);
  assert(await row.getByText('No proposed value or text edits.',{exact:true}).isVisible());
  const group=row.locator('.review-unchanged-assignments');
  const title=group.locator(':scope > summary');assert.equal(await title.innerText(),'1 automatic TEST link');
  await title.focus();await title.press('Enter');
  assert(await group.getByText('Ability board · automatic TEST copy',{exact:true}).isVisible());
  assert.match(await group.innerText(),/record IDs change.*not a proposed ability or assignment edit/s);
  assert.match(await review.innerText(),/locally validated ZIP for orphenlegato.*future isolated offline apply workflow.*not verified/s);
  assert.equal(await snap(),created);assert.deepEqual((await(await p.request.get(base+'/data')).json()).records['UnitAbilityBoard:'+unit].raw,src);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.reload();await tab.click();assert.equal(await snap(),created);
  assert.equal(await tab.innerText(),'Review drafts (0 proposals)');
  await p.locator('#formationTab').click();await p.getByRole('button',{name:'Stage Omnistrike range 2 (both versions)',exact:true}).click();
  assert.match(await tab.innerText(),/\([1-9]\d* proposals\)/);
  assert.deepEqual(errors,[]);await p.close();
  console.log(width+'px PASS Tifa zero proposals/2 copies/1 automatic board link; keyboard, reload, no read-only writes, approved handoff copy.');
 }
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
