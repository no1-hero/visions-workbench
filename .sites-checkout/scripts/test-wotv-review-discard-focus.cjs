const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const base=process.env.WORKBENCH_URL||'http://127.0.0.1:4200/_offline/wotv-record-workbench';
const candidate=process.env.WORKBENCH_CLIENT;
(async()=>{
 const data=await (await fetch(base+'/data')).json();
 const store='workshop:tactician-ff7-draft:'+data.revision;
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const p=await b.newPage({viewport:{width:Number(process.env.WB_TEST_WIDTH||1440),height:900}}),errors=[],writes=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url().startsWith(base)&&r.method()!=='GET')writes.push(r.method())});
  if(candidate)await p.route(base+'/app.js',r=>r.fulfill({status:200,contentType:'application/javascript; charset=utf-8',body:fs.readFileSync(candidate)}));
  await p.goto(base+'?unit=UN_FF7_P_AERT');
  const nav=p.getByRole('navigation',{name:'Kit editor sections'});
  await nav.getByRole('button',{name:'Stats',exact:true}).click();
  // Create three valid proposals through the normal editor in a disposable profile.
  const paths=['hp','atk','mag'];
  for(const stat of paths){
   const editable=p.locator('#kitDetail input[type=number][data-path*="'+stat+'"]:enabled').first();
   const [v,min,max]=await editable.evaluate(x=>[+x.value,+x.min,+x.max]);
   assert(min<max,stat);
   await editable.fill(String(v<max?v+1:v-1));await editable.press('Tab');
   assert.match(await p.locator('#status').textContent(),/Saved to/);
  }
  await p.locator('#reviewTab').click();
  const panel=p.locator('#review'), summary=panel.locator('.review-summary');
  await summary.getByRole('button',{name:/^Aerith/}).click();
  const actions=panel.getByRole('button',{name:/^Discard proposal:/});
  assert.equal(await actions.count(),3);
  const names=await actions.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
  for(const name of names)assert.match(name,/^Discard proposal: Raw .+ on Aerith \(TEST\)$/);
  assert.equal(new Set(names).size,3);
  const second=actions.nth(1);
  await second.focus();await p.keyboard.press('Enter');
  assert.equal(await actions.count(),2);
  const activeName=()=>p.locator(':focus').getAttribute('aria-label');
  assert.equal(await activeName(),names[2],'focus goes to next proposal in same column');
  await p.keyboard.press('Space');
  assert.equal(await actions.count(),1);
  assert.equal(await activeName(),names[0],'focus falls back to preceding proposal');
  await p.keyboard.press('Enter');
  assert.equal(await actions.count(),0);
  assert(await summary.getByRole('button',{name:/^Aerith/}).evaluate(el=>el===document.activeElement));
  assert.match(await p.locator('#status').textContent(),/Proposal discarded/);
  assert.equal(await p.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem(storeKey)).draft).length),0);
  await p.locator('#undoDraft').click();
  assert.equal(await actions.count(),1);
  assert.equal(await actions.first().getAttribute('aria-label'),names[0]);
  // Reload preserves drafts, but starts a fresh in-memory Undo stack.
  await p.reload();
  await p.locator('#reviewTab').click();
  await summary.getByRole('button',{name:/^Aerith/}).click();
  assert.equal(await actions.count(),1);
  await actions.first().focus();
  await p.keyboard.press('Enter');
  await p.locator('#undoDraft').focus();
  await p.keyboard.press('Space');
  assert.equal(await actions.count(),1);
  assert.equal(await activeName(),names[0],'last Undo returns focus to restored proposal');
  assert(await p.locator('#undoDraft').isHidden());
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  console.log(JSON.stringify({revision:data.revision,app:candidate?'candidate intercept on real 4200':'served app',names,checks:['keyboard Enter/Space discard','next, previous and filtered-control focus','only selected proposal removed','Undo restores proposal and keyboard focus','disposable browser only','no write requests or browser errors']},null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});

