const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin='http://127.0.0.1:4200',wb=origin+'/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [1440,390]){
  const p=await b.newPage({viewport:{width,height:920}}),errors=[];p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(wb+'?unit='+uid+'&formation=1');
  await p.locator('.unit-dossier-editor').waitFor();
  a.equal(await p.locator('#formationTab,#testFormation,#formInspector').count(),0);
  a.equal(await p.locator('#kitTab').getAttribute('aria-pressed'),'true');
  await p.getByRole('button',{name:'Create TEST unit',exact:true}).click();
  await p.waitForFunction(()=>Boolean(variants[unit.id]));
  const saved=await p.evaluate(()=>{
    const raw=JSON.parse(localStorage.getItem(storeKey));raw.formation=[{id:unit.id,test:true,tmr:null},null,null];
    localStorage.setItem(storeKey,JSON.stringify(raw));return localStorage.getItem(storeKey);
  });
  await p.reload();await p.locator('.unit-dossier-editor').waitFor();
  a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),saved);
  a.equal(await p.locator('#formationTab,#testFormation,#formInspector').count(),0);
  await p.locator('#reviewTab').click();a.ok(await p.locator('#review').isVisible());
  const orig=await p.request.get(origin+'/party-formation');a.equal(orig.status(),200);
  const h=await orig.text();
  a.match(h,/<h2 id="formation-loadouts" class="workshop-region-title" tabindex="-1">Units and loadouts<\/h2><div class="formation-grid"/);
  a.deepEqual(errors,[]);
  console.log(width+'px PASS stale Formation page absent, old URL opens Kit, saved TEST and legacy formation bytes untouched, independent Builder intact.');
  await p.close();
 }
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
