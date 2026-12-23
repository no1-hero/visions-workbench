const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',id='SK_FF7_AERT_S_3',carrier='SK_FF7_EC_AERT_C_01';
const click=(x,name)=>x.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const [width,height] of [[1003,638],[1440,900]]){
  const p=await b.newPage({viewport:{width,height},acceptDownloads:false});p.setDefaultTimeout(10000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
  if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
  const res=await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(id=>typeof unit!=='undefined'&&unit.id===id,uid);await ready();
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable one-page editor QA');
  await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
  const d=p.locator('dialog[open]').last(),nav=d.getByRole('navigation',{name:'Ability editor pages'});
  const open=()=>p.evaluate(id=>popupTestEditor('Skill:'+id,document.querySelector('#kitTab')),id);
  await open();
  a.deepEqual(await nav.getByRole('button').allTextContents(),['Settings','Targeting','Effects','Text','Sources & advanced','Review changes']);
  a.equal(await d.getByRole('button',{name:'Save to TEST',exact:true}).count(),1);
  a.equal(await d.locator('.ability-master-page').count(),1);
  for(const name of ['Settings','Targeting','Effects','Text','Sources & advanced','Review changes'])
   a.equal(await d.getByRole('region',{name:name+' editor section',exact:true}).isVisible(),true);
  await click(nav,'Targeting');
  await d.locator('[data-live-targeting][data-state=ready]').waitFor();
  a.equal(await p.evaluate(()=>document.activeElement.dataset.abilityWorkspaceZone),'targeting');
  const inspector=d.getByRole('region',{name:'Effective targeting comparison'});
  a.ok(await inspector.isVisible());
  const uses=d.locator('input[data-path=\'["count"]\']');
  await click(nav,'Settings');await uses.fill('2');
  await click(nav,'Sources & advanced');
  await d.getByText('Exact original Launcher record',{exact:true}).click();
  a.equal(JSON.parse(await d.getByRole('region',{name:'Sources & advanced editor section'}).locator('pre').innerText()).iname,id);
  // The editable field map mirrors the one canonical count control.
  const mirror=d.locator('[data-test-field="count"]');
  a.equal(await uses.count(),1);a.equal(await mirror.inputValue(),'2');
  await mirror.fill('1');a.equal(await uses.inputValue(),'1');
  await uses.fill('2');a.equal(await mirror.inputValue(),'2');
  await click(nav,'Text');await d.locator('[data-test-ability-description]').fill('Disposable one-page editor QA wording.');
  await click(nav,'Review changes');
  const review=d.getByRole('region',{name:'Review changes editor section'});
  a.match(await review.innerText(),/Disposable one-page editor QA wording/);
  a.equal(await uses.inputValue(),'2');
  await click(nav,'Effects');
  const paths=d.getByRole('region',{name:'Linked upgrades',exact:true});
  const choices=paths.getByRole('group',{name:'Upgrade path'});
  a.ok((await choices.getByRole('button').allTextContents()).includes('EX'));
  a.equal(await paths.locator('section:visible').count(),1);
  await click(choices,'Mastery');a.equal(await paths.getByRole('region',{name:'Authored Mastery upgrade'}).isVisible(),true);
  await click(choices,'EX');a.equal(await paths.getByRole('region',{name:'Authored EX upgrade'}).isVisible(),true);
  a.equal(await paths.locator('section:visible').count(),1);
  await click(d,'Cancel');await open();a.notEqual(await uses.inputValue(),'2');
  await click(nav,'Effects');await d.getByText('Add effect or link a template',{exact:true}).click();
  a.equal(await d.getByRole('region',{name:'Custom effects'}).isVisible(),true);
  a.equal(await d.getByRole('button',{name:'Add target effect',exact:true}).count(),1);
  await click(d,'Cancel');a.deepEqual(errors,[]);
  console.log('PASS',res.headers()['x-workshop-local-revision'],width+'x'+height,'one page, one Save/Cancel, focus jumps, edits retained across sections, exclusive upgrade workflow, original evidence and Cancel');
  await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
