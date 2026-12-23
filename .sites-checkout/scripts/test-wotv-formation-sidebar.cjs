const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin='http://127.0.0.1:4200',wb=origin+'/_offline/wotv-record-workbench';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [390,1440,1920]){
  const context=await b.newContext({viewport:{width,height:925}}),p=await context.newPage();
  const reply=await p.goto(wb+'?unit=UN_FF7_P_AERT');
  await p.locator('.unit-dossier-editor').waitFor();
  const nav=p.getByRole('navigation',{name:'Workbench views'});
  const formation=nav.getByRole('button',{name:'Formation View',exact:true});
  a.equal(await formation.count(),1);
  a.equal(await p.locator('#testFormation,#formInspector').count(),0);
  await nav.getByRole('button',{name:'Raw records',exact:true}).click();
  a.equal(await formation.isVisible(),true);
  const url=p.url(),panel=p.locator('#workbenchFormationPanel');await formation.press('Enter');
  await panel.locator('#formation-loadouts').waitFor();
  a.match(await panel.locator('.formation-grid').innerText(),/Aerith/);
  a.doesNotMatch(await panel.locator('.formation-grid').innerText(),/Aerith \(TEST\)/);
  a.equal(p.url(),url);a.equal(context.pages().length,1);
  a.equal(await formation.getAttribute('aria-pressed'),'true');
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log(reply.headers()['x-workshop-local-revision']+' / '+width+'px PASS sidebar opens canonical Original inside the same Workbench tab');
  await p.reload();
  // Build a clean TEST record with no value changes; it still has a full kit.
  await p.getByRole('button',{name:'Create TEST unit',exact:true}).press('Enter');
  const saved=await p.evaluate(()=>localStorage.getItem(storeKey));
  await formation.press('Enter');
  await panel.getByRole('heading',{name:/Unit 1.*Aerith \(TEST\)/}).waitFor();
  a.equal(p.url(),url);a.equal(context.pages().length,1);
  a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),saved);
  console.log(width+'px PASS clean TEST kit opens populated, with no value edits or changes to storage.');
  await context.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
