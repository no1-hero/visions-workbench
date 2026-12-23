const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',cand=process.env.WBCAND,aert='UN_FF7_P_AERT',b2='UN_NIER_P_N2TB';
(async()=>{
 let generated;
 if(!process.env.WBTEST_LIVE){
  const ctx={Response};vm.runInNewContext(fs.readFileSync(path.join(cand,'worker/wotv-record-workbench-local.js'),'utf8')+';this.serve=wotvRecordWorkbenchPrototype',ctx);
  generated=await (await ctx.serve(new URL(root+'/data'),{method:'GET'})).text();
 }
 const d=generated?JSON.parse(generated):await (await fetch(root+'/data')).json();
 assert.equal(d.revision,'bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17');
 assert.match(d.boardVisualSource.sha256,/^[0-9a-f]{64}$/);
 const native=d.boardVisuals[aert];
 assert.deepEqual(native.positions['2'],[1,0]);assert.deepEqual(native.positions['5'],[-1,0]);
 assert(native.positions['271'][1]<native.positions['37'][1]);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 for(const width of [1440,390]){
  const p=await b.newPage({viewport:{width,height:850},hasTouch:width<500}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7000);
  if(generated){
   await p.route(root+'?**',r=>r.fulfill({path:path.join(cand,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));
   await p.route(root+'/app.js',r=>r.fulfill({path:path.join(cand,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));
   await p.route(root+'/data',r=>r.fulfill({body:generated,contentType:'application/json'}));
  }
  const board=()=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Board',exact:true}).click();
  const dock=p.locator('.board-dock');
  for(const unit of d.units){
   await p.goto(root+'?unit='+unit.id);await board();
   assert.equal(await p.locator('.board-hex').count(),unit.boardNodes);
   assert.deepEqual(await p.locator('.board-hex').evaluateAll(tiles=>tiles.filter(t=>{
     const b=t.getBoundingClientRect(),l=t.querySelector('strong').getBoundingClientRect(),m=t.querySelector('.board-hex-mark').getBoundingClientRect(),layer=t.closest('.board-layer'),r=layer.getBoundingClientRect(),scale=r.width/layer.offsetWidth;
     const x=b.left+b.width/2,y=b.top+b.height/2;
     return Math.abs(b.height/scale-70)>.5 || Math.abs(l.left+l.width/2-x)>1 || Math.abs(m.left+m.width/2-x)>1 || Math.abs((m.top+l.bottom)/2-y)>1 || Math.abs(r.left+parseFloat(t.style.left)*scale-x)>1 || Math.abs(r.top+parseFloat(t.style.top)*scale-y)>1;
   }).map(t=>t.title)),[]);
   const column=await p.locator('.board-layer').evaluate(layer=>{
     const center=id=>{const r=layer.querySelector('[data-node-id="'+id+'"]').getBoundingClientRect();return r.x+r.width/2;};
     const x=center(169);
     return [center(271)-x,center(270)-x,center(217)-x,center(91)-x];
   });
   // Screenshot check: Reraise, MAG Up and Ray of Judgment all share a column.
   assert.deepEqual(column,[0,-50,50,0],unit.id+' EX branch orientation');
   const expected=d.boardVisuals[unit.id].edges.map(x=>x.id+':'+x.from+','+x.to).sort();
   const actual=await p.locator('.board-edges line').evaluateAll(xs=>xs.map(x=>x.dataset.lineId+':'+x.dataset.endpoints).sort());
   assert.deepEqual(actual,expected);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await p.goto(root+'?unit='+aert);await board();
  assert.equal(await p.getByRole('button',{name:'LB enhancement',exact:true}).count(),0);
  assert.match(await p.getByRole('button',{name:'Node 271',exact:true}).textContent(),/Reraise/);
  await p.getByRole('button',{name:'Main board',exact:true}).click();
  const n=p.getByRole('button',{name:'Node 1',exact:true});await n.click();
  const detail=p.locator('#kitDetail');
  assert.match(await detail.textContent(),/MAG \+3.*Main job.*Lv\. 1.*15 JP/s);
  assert.equal(await detail.locator('input').count(),0);
  if(width>=500){await n.hover();await p.mouse.down();await p.waitForTimeout(540);await p.mouse.up();}
  else {await n.dispatchEvent('pointerdown',{pointerType:'touch',isPrimary:true,button:0,clientX:30,clientY:45});await p.waitForTimeout(540);await n.dispatchEvent('pointerup',{pointerType:'touch',isPrimary:true,button:0});}
  const jp=detail.locator('input[data-path=\'["panels",0,"jp"]\']');
  assert.equal(await jp.inputValue(),'15');await jp.fill('16');await jp.press('Tab');assert.match(await p.locator('#status').textContent(),/Saved to/);
  await p.locator('#reviewTab').click();assert.equal(await p.locator('.review-row').count(),1);
  await p.reload();await board();await n.click();await detail.getByRole('button',{name:'Edit node',exact:true}).click();assert.equal(await jp.inputValue(),'16');
  await dock.getByRole('button',{name:'Ability Set',exact:true}).click();
  await detail.getByRole('heading',{name:'Ability Set',exact:true}).waitFor();
  for(const x of ['Normal Attack','Main Ability','Sub Ability · available','Support · available','Reaction · available','Other'])assert(await detail.getByRole('heading',{name:x,exact:true}).isVisible());
  assert.match(await detail.textContent(),/Midgar Flower Peddler.*Sharp Mind.*Reactionary Heal.*Healing Wind/s);
  await detail.getByRole('button',{name:'Back to Board',exact:true}).click();
  await dock.getByRole('button',{name:'Ability Edit',exact:true}).click();
  assert(await detail.getByRole('heading',{name:'Ability Edit',exact:true}).isVisible());
  await detail.getByRole('button',{name:/Healing Wind/}).first().click();await detail.getByRole('button',{name:'Edit',exact:true}).click();
  assert.equal(await detail.locator('h2').textContent(),'Healing Wind');
  await p.goto(root+'?unit='+b2);await board();await p.getByRole('button',{name:'LB enhancement',exact:true}).click();
  assert.match(await detail.locator('h3').textContent(),/Limit Burst Enhancement/);
  assert.equal(await p.locator('[data-node-id="75"]').getAttribute('aria-pressed'),'true');
  assert.deepEqual(errors,[]);
  console.log(width+'px: eleven board graphs, exact native edges, EX/top and LB/lower controls, tap vs hold, TEST review/reload, matching Ability Set/Edit panels');await p.close();
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
