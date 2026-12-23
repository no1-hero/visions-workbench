const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const observed={AERT:[3259,214,168,96,440,57,208,179],BART:[4369,137,130,407,84,57,272,179],CLUD:[4934,144,133,495,93,59,219,178],TIFA:[3829,119,127,402,84,61,216,213],SPRT:[4942,137,130,490,87,57,223,180]};
const stats=['hp','mp','ap','atk','mag','spd','dex','luk'];
(async()=>{let body;
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND,ctx={Response};vm.runInNewContext(fs.readFileSync(path.join(c,'worker/wotv-record-workbench-local.js'),'utf8')+';this.serve=wotvRecordWorkbenchPrototype',ctx);body=await(await ctx.serve(new URL(root+'/data'),{method:'GET'})).text();}
 const d=body?JSON.parse(body):await(await fetch(root+'/data')).json();assert(d.jobGrowthOrigins['Job:JB_LW_MSW_FIRE']);assert(d.jobGrowthOrigins['Job:JB_LW_BEA_FIRE']);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [1440,390,320]){
   const p=await b.newPage({viewport:{width,height:850}}),errors=[];p.setDefaultTimeout(7300);p.on('pageerror',e=>errors.push(e.message));
   if(body){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));await p.route(root+'/data',r=>r.fulfill({body,contentType:'application/json'}));}
   await p.route(/review-zip|download/i,r=>r.abort()); const statsTab=()=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Stats',exact:true}).click();
   const subtotal=p.locator('[data-stat-layer="Base + jobs subtotal"] td'),sel=p.getByLabel('Stat to inspect');
   for(const [name,vs] of Object.entries(observed)){
     const id='UN_FF7_P_'+name;await p.goto(root+'?unit='+id);await statsTab();await p.locator('.stat-source-ledger summary').first().click();
     for(const [i,k] of stats.entries()){
       await sel.selectOption(k);
       assert.deepEqual(await subtotal.allTextContents(),Array(2).fill(vs[i].toLocaleString('en-US')),name+' '+k);
     }
     await sel.selectOption('hit');assert.deepEqual(await subtotal.allTextContents(),['Not verified','Not verified']);
   }
   for(const u of d.units.filter(x=>x.series==='nier')){
     await p.goto(root+'?unit='+u.id);await statsTab();await p.locator('.stat-source-ledger summary').first().click();assert.match(await subtotal.first().textContent(),/^[\d,]+$/);
   }
   await p.goto(root+'?unit=UN_FF7_P_CLUD');await statsTab();await p.locator('.stat-source-ledger summary').first().click();
   assert.match(await p.locator('[data-stat-layer^="Subjob 2"]').innerText(),/Lv. 15.*Inherited growth curve/s);
   const test=await p.evaluate(()=>{
     const key='Unit:UN_FF7_P_CLUD';
     const canon=baseJobSubtotal(key,'hp',false);
     const origins=data.jobGrowthOrigins, k='Job:JB_LW_MSW_FIRE', saved=data.records[k];data.jobGrowthOrigins={};delete data.records[k];
     try{return [canon,baseJobSubtotal(key,'hp',false),jobGrowthRow('Job:JB_LW_MSW_THUN',0)?.inherited];}finally{data.jobGrowthOrigins=origins;if(saved)data.records[k]=saved;}
   });
   assert.deepEqual(test,[4934,null,false]);
   const hp=p.getByRole('spinbutton',{name:'HP TEST draft',exact:true}),old=Number(await hp.inputValue());await hp.fill(String(old+1));await hp.press('Tab');
   const after=await subtotal.allTextContents();assert.equal(after[0],'4,934');assert(Number(after[1].replace(',',''))>4934);
   await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Jobs',exact:true}).click();
   await p.locator('[data-kit-record="Job:JB_LW_MSW_THUN"]').click();
   assert.match(await p.locator('#kitDetail').innerText(),/Inherited growth curve/);
   assert.equal(await p.locator('#kitDetail').getByRole('button',{name:'Job Lv. 15',exact:true}).getAttribute('aria-pressed'),'true');
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
   await p.close();console.log(width+'px: 40 verified in-game values; six NieR source projections; original rank precedence, missing-origin guard, draft math and read-only origin UI');
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
