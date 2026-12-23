const {chromium}=require('playwright'),a=require('node:assert/strict');
const cover='http://127.0.0.1:4200',root=cover+'/_offline/wotv-record-workbench';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const c=await b.newContext({viewport:{width:1440,height:980}});
  const p=await c.newPage();p.setDefaultTimeout(14000);
  const res=await p.goto(root+'?unit=UN_FF7_P_AERT');
  await p.getByRole('button',{name:'Create TEST unit',exact:true}).click();
  const before=await p.evaluate(()=>localStorage.getItem(storeKey));
  let transient=0;
  await c.route('**/unit-builder/import',route=>{transient++;return route.abort('failed');},{times:1});
  const [q]=await Promise.all([p.waitForEvent('popup'),p.evaluate(()=>openPrivateFormation(unit)) /* separate preview compatibility; sidebar covered by native suite */]);
  await q.getByRole('button',{name:'Open TEST Calculator',exact:true}).click();a.equal(transient,1);
  const copy=q.locator('[data-damage-copy-equipped]'),shareText=q.locator('[data-damage-copy-equipped-status]');
  for(const original of [false,true]){
    if(original)await q.getByRole('button',{name:'Show Original',exact:true}).click();
    await q.getByRole('button',{name:original?'Show TEST':'Show Original',exact:true}).waitFor();
    await shareText.filter({hasText:/Sharing is off in the private/}).waitFor();
    a.equal(await copy.isDisabled(),true);
    await copy.evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
    a.match(await shareText.innerText(),/Sharing is off/);
    a.equal(await q.locator('[data-damage-equipped-link]').isVisible(),false);
  }
  const direct=await c.newPage();await direct.goto(root+'/builder');
  await direct.getByRole('heading',{name:'No private Formation draft in this tab'}).waitFor();
  a.match(await direct.getByRole('link',{name:'Return to Workbench'}).getAttribute('href'),/wotv-record-workbench$/);
  const ordinary=await c.newPage();await ordinary.goto(cover+'/damage-calculator');
  const regular=ordinary.locator('[data-damage-copy-equipped]');await regular.waitFor({state:'attached'});a.equal(await regular.isDisabled(),false);
  a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),before);
  console.log(res.headers()['x-workshop-local-revision']+' private Original and TEST sharing blocked; regular Calculator unaffected; honest direct-entry state; draft unchanged');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});