
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const width of [1280,1920]){
 const p=await b.newPage({viewport:{width,height:910}}),c=process.env.WBCAND,errors=[];p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
 await p.goto(root+'?unit=UN_FF7_P_AERT');
 const nav=p.getByRole('navigation',{name:'Workbench views'}), errorsOnscreen=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
 const paint=async (button,selector)=>{
  await nav.getByRole('button',{name:button}).click();const n=p.locator(selector);await n.waitFor();assert(await errorsOnscreen(),selector);return n;
 };
 const frame=async(selector)=>{
  const appearance=await p.locator(selector).first().evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).borderTopColor]);
  assert.deepEqual(appearance,['rgb(70, 62, 53)','rgb(177, 161, 127)'],selector);
 };
 const band=async(selector)=>{
  assert.match(await p.locator(selector).first().evaluate(e=>getComputedStyle(e).backgroundImage),/linear-gradient/);
 };
 await paint('Formation','#testFormation');await frame('#testFormation .form-slot');await band('.form-header');
 const picks=p.getByRole('combobox',{name:'Unit in slot 1'});
 await picks.selectOption('UN_FF7_P_AERT');assert.equal(await picks.inputValue(),'UN_FF7_P_AERT');
 const kit=await paint('Kit editor','#kit');await kit.locator('.unit-dossier-editor').waitFor();
 for(const name of ['Stats','Jobs','Skill Sets','Abilities','Effects','Board','Dream','Equipment','Text']){
  const button=kit.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name,exact:true});
  await button.click();assert.equal(await button.getAttribute('aria-pressed'),'true');
  assert(await errorsOnscreen(),'kit '+name);
  const pos=await button.boundingBox();assert(pos&&pos.x>200,'kit '+name);
 }
 const ed=await paint('Raw records','#editor');await frame('#detail');await band('#detail .dev-pane-heading');
 await ed.getByRole('searchbox').first().fill('SK_FF7_AERT_M_1');
 await ed.locator('[data-record="Skill:SK_FF7_AERT_M_1"]').click();
 assert.match(await ed.locator('.raw-ability-band').innerText(),/Heal 210%/);
 const found=await ed.locator('#detail .raw-ability-band .unit-dossier-chip').allTextContents();
 assert(found.includes('34 TP')&&found.includes('Cast 320'));
 await ed.getByRole('button',{name:'Edit TEST draft',exact:true}).click();
 const tp=ed.getByRole('spinbutton',{name:'TP cost',exact:true});await tp.fill('35');await tp.press('Tab');assert((await ed.locator('.raw-ability-band .unit-dossier-chip').allTextContents()).includes('35 TP'));
 assert.equal(await p.evaluate(()=>data.records['Skill:SK_FF7_AERT_M_1'].raw.cost_mp),34);
 assert.equal(await p.evaluate(()=>Object.values(draft).find(x=>x.path[0]==='cost_mp')?.after),35);
 await paint(/Review drafts/,'#review');await frame('#review');await band('#review .dev-pane-heading');
 assert.deepEqual(await p.locator('[data-review-chip-side="after"] .unit-dossier-chip').allTextContents(),['35 TP']);
 await p.getByRole('button',{name:'Undo last draft edit'}).click();assert.equal(await p.locator('.review-edits .review-row').count(),0);
 await paint('Source checks','#sourceView');await frame('#sourceView');await band('#sourceView .dev-pane-heading');
 assert.deepEqual(await p.locator('.dev-source-facts dt').allTextContents(),['Launcher version','Units in Workbench','Indexed records']);
 const sha=p.getByText('Exact Tactician file hashes',{exact:true});await sha.click();assert(await p.getByText('Exact Tactician file hashes',{exact:true}).locator('..').evaluate(e=>e.open));
 if(c&&width===1920){
  await p.screenshot({path:path.join(c,'dev-source.jpg'),type:'jpeg',quality:55});
  await paint('Raw records','#editor');await p.screenshot({path:path.join(c,'dev-raw.jpg'),type:'jpeg',quality:55});
 }
 assert(await errorsOnscreen());assert.deepEqual(errors,[]);await p.close();
 console.log(width+'px: Workbench navigation, Formation slot, all 9 Kit sections, Raw ability chips + TEST edit, Review/Undo and source hashes passed.');
}
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});

