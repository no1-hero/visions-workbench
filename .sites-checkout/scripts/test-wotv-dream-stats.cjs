const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',aert='UN_FF7_P_AERT';
(async()=>{let body;
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND,ctx={Response};vm.runInNewContext(fs.readFileSync(path.join(c,'worker/wotv-record-workbench-local.js'),'utf8')+';this.serve=wotvRecordWorkbenchPrototype',ctx);body=await(await ctx.serve(new URL(root+'/data'),{method:'GET'})).text();}
 const d=body?JSON.parse(body):await(await fetch(root+'/data')).json();
 assert.equal(d.revision,'bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17');
 assert.deepEqual(d.dreamRules.caps,{'1':20,'2':20});assert.equal(d.dreamRules.ruleVerified,true);
 assert.equal(Object.keys(d.dreamRules.files).length,3);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [1440,390,320]){
   const p=await b.newPage({viewport:{width,height:850}}),errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
   if(body){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));await p.route(root+'/data',r=>r.fulfill({body,contentType:'application/json'}));}
   const tab=name=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name,exact:true}).click();
   for(const u of d.units){
     await p.goto(root+'?unit='+u.id);await tab('Dream');
     const dream=p.locator('.dream-sheet'),tier2=d.records['Unit:'+u.id].raw.ex_star.unlock_count,tier1=d.records['Unit:'+u.id].raw.ex_star.id;
     const r=d.records['UnitExStar:'+tier1];assert(await dream.getByRole('heading',{name:'Permanent stat ceilings',exact:true}).isVisible());
     assert(await dream.getByRole('heading',{name:'Reincarnation and progression',exact:true}).isVisible());
     assert.match(await dream.locator('.dream-progression').innerText(),/Dream level cap: Lv. 20/);
     assert.equal(await dream.getByRole('spinbutton',{name:/HP cap/}).inputValue(),String(r.raw.status[tier2].hp));
     assert(await dream.locator('.dream-ability').count());
     assert.equal(await dream.getByRole('navigation').count(),0);
     await dream.getByRole('button',{name:'Tier 1',exact:true}).click();
     assert.equal(await dream.getByRole('spinbutton',{name:/HP cap/}).inputValue(),String(r.raw.status[1].hp));
     await tab('Stats');const ledger=p.locator('.stat-source-ledger');await ledger.locator('summary').first().click();
     const row=label=>ledger.locator('tr[data-stat-layer]').filter({hasText:label});
     const unit=d.records['Unit:'+u.id].raw;
     assert.deepEqual(await row('Raw unit input').locator('td').allTextContents(),Array(2).fill(unit.status.at(-1).hp.toLocaleString('en-US')));
     const noTotal=await ledger.getByText(/Final combat total: not verified/).isVisible();assert(noTotal);
     const ex=d.records['Job:'+unit.ccsets[0].m].raw.ranks.at(-1).hp;
     assert.equal(await row('EX main job').locator('td').first().textContent(),ex.toLocaleString('en-US'));
     assert.equal(await row('Dream Enhancement cap').locator('td').first().textContent(),r.raw.status[tier2].hp.toLocaleString('en-US'));
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   }
   await p.goto(root+'?unit='+aert);await tab('Dream');
   assert.match(await p.locator('.dream-abilities').textContent(),/CT Up after Reviving/);
   const cap=p.locator('.dream-caps').getByRole('spinbutton',{name:/HP cap/});
   await cap.fill('2999');await cap.press('Tab');
   await tab('Stats');await p.locator('.stat-source-ledger summary').first().click();
   const r=p.locator('[data-stat-layer="Dream Enhancement cap"]');
   assert.deepEqual(await r.locator('td').allTextContents(),['3,000','2,999']);
   const board=d.records['UnitAbilityBoard:'+aert].raw;
   const sum=board.panels.filter(n=>n.panel_effect_type===2).map(n=>d.records['Buff:'+n.value]).filter(b=>b&&/^HP \+\d+$/.test(b.name)&&b.raw.calc1===1).reduce((a,b)=>a+b.raw.val1,0);
   assert.equal(await p.locator('[data-stat-layer="Flat board nodes"] td').first().textContent(),sum.toLocaleString('en-US'));
   const raw=p.getByRole('spinbutton',{name:'HP TEST draft',exact:true});await raw.fill('1231');await raw.press('Tab');
   assert.deepEqual(await p.locator('[data-stat-layer="Raw unit input"] td').allTextContents(),['1,230','1,231']);
   assert.deepEqual(await r.locator('td').allTextContents(),['3,000','2,999']);
   const state=await p.evaluate(rev=>JSON.parse(localStorage.getItem('workshop:tactician-ff7-draft:'+rev)),d.revision);
   assert.deepEqual(Object.values(state.draft).map(x=>[state.copies[x.key]?.iname&&state.copies[x.key].source,x.path,x.before,x.after]),[['UnitExStar:UES_FF7_AERT',['status',2,'hp'],3000,2999],['Unit:'+aert,['status',2,'hp'],1230,1231]]);
   assert.deepEqual(errors,[]);await p.close();console.log(width+'px: 11 Dream profiles, tier caps, independent permanent and raw edits, board subtotal, honest unresolved total');
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
