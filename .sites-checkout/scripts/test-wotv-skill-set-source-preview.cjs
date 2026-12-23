const assert=require('node:assert/strict'),{chromium}=require('playwright');
const url='http://127.0.0.1:4200/_offline/wotv-record-workbench?unit=UN_FF7_P_AERT';
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [390,1440]){
 const p=await browser.newPage({viewport:{width,height:1000}});
 p.setDefaultTimeout(12000);
 if(process.env.WBCAND) await p.route('**/wotv-record-workbench/app.js*', r=>r.fulfill({path:require('node:path').resolve('scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));
 const errors=[]; p.on('pageerror',e=>errors.push(e.message));
 const skill='SK_FF7_AERT_S_2';
 const settle=async()=>{
  await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Skill Sets',exact:true}).click();
  await p.locator('[data-skill-set-role="EX main job"]').click();
  const slot=await p.evaluate(skill=>data.records['UnitAbilityBoard:'+unit.id].raw.panels.find(n=>n.value===skill).panel_id,skill);
  return p.locator('[data-skill-set-slot="'+slot+'"]');
 };
 await p.goto(url);
 let row=await settle();
 const original=await row.locator('.skill-set-description').innerText();
 assert.match(original,/^Original Launcher description: /);
 await row.getByText('Original effects & targeting',{exact:true}).click();
 await row.locator('.dossier-archive-report[data-state="ready"]').waitFor({state:'attached'});
 assert.equal(await row.getByRole('region',{name:'Active TEST changes'}).count(),0);
 const before=await p.evaluate(skill=>JSON.stringify(data.records['Skill:'+skill].raw),skill);
 await row.getByRole('button',{name:'Open in TEST editor'}).click();
 const dialog=p.getByRole('dialog');assert.match(await dialog.locator('.record-description').innerText(),/^Original Launcher description: /);
 const cost=dialog.locator('input[data-path] ').filter({visible:true});
 const fields=await cost.evaluateAll(xs=>xs.map(x=>({path:x.dataset.path,min:x.min,max:x.max,value:x.value})));
 const knob=fields.find(x=>['["cost_ap"]','["cost_mp"]','["count"]'].includes(x.path)&&+x.min!==+x.max);
 assert.ok(knob,JSON.stringify(fields)); const value=+knob.max===+knob.value?+knob.value-1:+knob.value+1;
 await dialog.locator("input[data-path='"+knob.path+"']").fill(String(value));
 await dialog.getByRole('button',{name:'Save to TEST',exact:true}).click();
 await dialog.waitFor({state:'detached'});
 async function test(){
   assert.equal(await row.locator('.skill-set-description').innerText(),original);
   await row.getByText('TEST effects & targeting, with Original reference',{exact:true}).click();
   const preview=row.getByRole('region',{name:'Active TEST changes'});
   await preview.waitFor();assert.ok(await preview.locator('dd').allTextContents().then(xs=>xs.includes(String(value))));
   assert.equal(await p.evaluate(skill=>JSON.stringify(data.records['Skill:'+skill].raw),skill),before);
 }
 await test();await p.reload();row=await settle();await test();
 assert.deepEqual(errors,[]); console.log(width+'px: actual Skill Set row labels Original, shows saved TEST value, and preserves native source after reload');
 await p.close();
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
