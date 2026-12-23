const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{readFileSync}=require('node:fs'),vm=require('node:vm');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',A='UN_FF7_P_AERT', base='Unit:'+A,guard='Skill:SK_LW_TIM_M_1';
(async()=>{let body;
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND,ctx={Response};vm.runInNewContext(readFileSync(path.join(c,'worker/wotv-record-workbench-local.js'),'utf8')+';this.serve=wotvRecordWorkbenchPrototype',ctx);body=await(await ctx.serve(new URL(root+'/data'),{method:'GET'})).text();}
 const d=body?JSON.parse(body):await(await fetch(root+'/data')).json();
 const key='workshop:tactician-ff7-draft:'+d.revision,cur=d.records[base].raw.status[2];
 assert.equal(cur.mnd,0);assert.equal(cur.ama,10);
 const entry=(k,p,b,a)=>({unit:A,key:k,path:p,before:b,after:a});
 const legacy={formation:[{id:A,test:false,tmr:null},null,null],draft:{one:entry(base,['status',2,'mnd'],0,12),two:entry(base,['status',2,'ama'],10,20),
   unknown:entry(guard,['cap'],d.records[guard].raw.cap,19)}};
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [1440,390,320]){
  const p=await b.newPage({viewport:{width,height:900}}),err=[];p.setDefaultTimeout(8500);p.on('pageerror',e=>err.push(e.message));
  if(body){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));await p.route(root+'/data',r=>r.fulfill({body,contentType:'application/json'}));}
  const review=()=>p.locator('#reviewTab').click(),kit=()=>p.locator('#kitTab').click();
  const cat=n=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:n,exact:true}).click();
  const stored=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const inspect=()=>p.evaluate(()=>({draft,copies,variants,formation,base:data.records['Unit:UN_FF7_P_AERT'].raw.status[2]}));
  const row=(s)=>p.locator('.review-row').filter({hasText:s});
  await p.goto(root+'?unit='+A);
  await p.evaluate(({key,legacy})=>localStorage.setItem(key,JSON.stringify(legacy)),{key,legacy});
  await p.reload();await review();
  const initial=await inspect(),v=initial.variants[A],id=initial.copies[v.key].iname;
  assert.notEqual(id,A);assert(id.startsWith(A));assert.equal(Object.keys(initial.draft).length,2);
  assert(Object.values(initial.draft).every(e=>e.key===v.key&&initial.copies[e.key].iname));
  assert.equal(initial.base.mnd,0);assert.equal(initial.base.ama,10);assert.equal(initial.formation[0].test,false);
  const sprRow=row('Raw SPR');
  assert.match(await sprRow.innerText(),/Target: Aerith \(TEST\)/);
  assert(!((await sprRow.innerText()).includes(id)));
  await sprRow.getByText('Technical details',{exact:true}).click();
  assert((await sprRow.innerText()).includes(id));
  assert.match(await row('Raw Magic Res').innerText(),/Before\s+10[\s\S]*After\s+20/);
  assert.equal(await p.locator('[data-source-check="test-target-required"]').count(),1);
  assert.match(await p.locator('[data-source-check="test-target-required"]').innerText(),/Guard Haste/);
  assert.deepEqual(await stored(),legacy); // Read alone does not write the saved file.
  assert.equal(await p.evaluate(()=>stage('Unit:UN_FF7_P_AERT',['status',2,'mnd'],8)),false);
  await p.locator('#formationTab').click();assert.equal(await p.getByLabel('Unit in slot 1').inputValue(),A);assert.match(await p.locator('#formInspector').innerText(),/This slot still uses the base unit/);
  await kit();await cat('Stats');assert.match(await p.locator('.unit-test-target').innerText(),new RegExp(id));
  const spr=p.getByRole('spinbutton',{name:'SPR TEST draft',exact:true});assert.equal(await spr.inputValue(),'12');
  await spr.fill('11');await spr.press('Tab');
  let s=await stored();assert(Object.values(s.draft).every(e=>s.copies[e.key]?.iname));assert.equal(s.sourceHeld.length,1);
  await p.reload();await cat('Stats');assert.equal(await spr.inputValue(),'11');
  await cat('Jobs');const atk=p.locator('#kitDetail input[data-path]').filter({visible:true});
  const jobField=atk.locator('xpath=self::input[contains(@data-path, \'"ranks"\') and contains(@data-path, \'"hp"\')]').first();
  const jv=Number(await jobField.inputValue()),jmax=Number(await jobField.getAttribute('max'));await jobField.fill(String(jv<jmax?jv+1:jv-1));await jobField.press('Tab');
  await cat('Abilities');const summary=p.locator('.ability-mobile-browser summary');if(await summary.isVisible())await summary.click();
  await p.locator('[data-kit-record="'+guard+'"]').first().click();
  const choice=p.locator('#kitDetail input[data-path='+JSON.stringify(JSON.stringify(['cap']))+']');
  const c=Number(await choice.inputValue()),min=Number(await choice.getAttribute('min'));await choice.fill(String(c>min?c-1:c+1));await choice.press('Tab');
  await review();s=await stored();assert(Object.values(s.draft).every(e=>s.copies[e.key]?.iname&&s.copies[e.key].unit===A));
  const edits=Object.values(s.draft).map(e=>s.copies[e.key].source.split(':')[0]);
  assert(edits.includes('Job')&&edits.includes('Skill'));
  assert.equal((await inspect()).base.mnd,0);assert.equal((await inspect()).base.ama,10);
  await p.locator('#undoDraft').click();s=await stored();
  assert(!Object.values(s.draft).some(x=>s.copies[x.key].source===guard));
  assert.deepEqual(err,[]);
  console.log(width+'px: original stat draft migration, TEST IDs in Review, shared legacy edit held, base rejection, Job and Ability edits, reload and Undo verified');await p.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

