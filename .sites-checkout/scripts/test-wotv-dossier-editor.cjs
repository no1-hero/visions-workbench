const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',A='UN_FF7_P_AERT';
(async()=>{let body;
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND,ctx={Response};vm.runInNewContext(fs.readFileSync(path.join(c,'worker/wotv-record-workbench-local.js'),'utf8')+';this.serve=wotvRecordWorkbenchPrototype',ctx);body=await(await ctx.serve(new URL(root+'/data'),{method:'GET'})).text();}
 const d=body?JSON.parse(body):await(await fetch(root+'/data')).json(),b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [1440]){
  const p=await b.newPage({viewport:{width,height:900}}),err=[];p.setDefaultTimeout(8500);p.on('pageerror',e=>err.push(e.message));
  if(body){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));await p.route(root+'/data',r=>r.fulfill({body,contentType:'application/json'}));}
  const doc=p.locator('.unit-dossier-editor'),left=doc.locator('.unit-dossier-summary'),right=doc.locator('.unit-dossier-inspector'),group=right.locator('.unit-dossier-job-group h3');
  for(const u of d.units){
   await p.goto(root+'?unit='+u.id);await doc.waitFor();
   assert.equal(await left.locator('h2').textContent(),u.name);
   assert.equal(await right.locator('.unit-dossier-tabs button').count(),5);
   assert.equal(await right.locator('.unit-dossier-ability[open]').count(),0);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.goto(root+'?unit='+A);
  assert.match(await left.innerText(),/Base Stats/i);assert.match(await left.innerText(),/3,259/);assert.match(await left.innerText(),/Master Ability & Enhancements/i);
  const a=await left.boundingBox(),z=await right.boundingBox();
  if(width>760){assert(z.x>a.x+a.width);assert(Math.abs(z.y-a.y)<6);}
  else {assert(z.y>=a.y+a.height);assert(Math.abs(z.x-a.x)<6);}
  const groups=await group.allTextContents();
  assert(groups.includes('White Mage (FFVIIR)')&&groups.includes('Time Mage · Subjob')&&groups.includes('Rune Knight · Subjob')&&groups.at(-1)==='Limit Break',JSON.stringify(groups));
  const ray=right.locator('.unit-dossier-ability').filter({has:p.locator('summary').getByText('Ray of the Ancients',{exact:true})});
  assert.equal(await ray.count(),1,await right.innerText());
  assert.match(await ray.locator('summary').innerText(),/DMG 185%/);assert.match(await ray.locator('summary').innerText(),/20 AP/);
  const heal=right.locator('[data-dossier-skill="SK_LB_FF7_AERT"]');assert.match(await heal.locator('summary').innerText(),/Heal 310%/);
  await right.getByRole('button',{name:'Expand all',exact:true}).click();assert((await right.locator('.unit-dossier-ability[open]').count())>5);
  await right.getByRole('button',{name:'Collapse all',exact:true}).click();assert.equal(await right.locator('.unit-dossier-ability[open]').count(),0);
  await right.getByRole('searchbox',{name:'Search unit dossier'}).fill('healback');
  assert.match(await right.locator('.unit-dossier-tabs [aria-pressed="true"]').innerText(),/Reactions/);
  const reaction=right.locator('[data-dossier-skill="SK_FF7_AERT_R_1"]');await reaction.locator('summary').click();
  await reaction.getByRole('button',{name:'Open in TEST editor',exact:true}).click();
  assert.equal(await p.getByRole('dialog').locator('h2').textContent(),'Reactionary Heal');
  const cap=p.locator('dialog input[data-path='+JSON.stringify(JSON.stringify(['cap']))+']'),c=Number(await cap.inputValue());
  await cap.fill(String(c===1?2:c-1));await p.getByRole('dialog').getByRole('button',{name:'Save to TEST'}).click();
  await p.locator('#reviewTab').click();assert.match(await p.locator('.review-row').innerText(),/Reactionary Heal · Target: Aerith \(TEST\)/);
  const saved=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),'workshop:tactician-ff7-draft:'+d.revision);
  assert(Object.values(saved.draft).every(e=>saved.copies[e.key]?.iname&&e.unit===A));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(err,[]);
  console.log(width+'px: 11 dossier shells; Aerith left/right or mobile stack, exact grouped chips, cross-tab search, and named TEST editing verified');
  await p.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

