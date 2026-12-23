const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',tifa='UN_FF7_P_TIFA';
(async()=>{let body;
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND,ctx={Response};vm.runInNewContext(fs.readFileSync(path.join(c,'worker/wotv-record-workbench-local.js'),'utf8')+';this.serve=wotvRecordWorkbenchPrototype',ctx);body=await(await ctx.serve(new URL(root+'/data'),{method:'GET'})).text();}
 const d=body?JSON.parse(body):await(await fetch(root+'/data')).json();
 const normal='SK_FF7_TIFA_M_2',up=normal+'_B',base='SK_FF7_TIFA_S_2',ex='SK_FF7_EC_TIFA_C_02',enh=ex+'B';
 const unit='Unit:'+tifa,board='UnitAbilityBoard:'+tifa,skill=x=>'Skill:'+x;
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [1440,390,320]){
  const p=await b.newPage({viewport:{width,height:880}}),errors=[];p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(e.message));
  if(body){const c=process.env.WBCAND;await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));await p.route(root+'/data',r=>r.fulfill({body,contentType:'application/json'}));}
  await p.goto(root+'?unit='+tifa+'&formation=1');await p.getByRole('button',{name:'Create Lv. 140 TEST',exact:true}).click();
  const state=()=>p.evaluate(rev=>JSON.parse(localStorage.getItem('workshop:tactician-ff7-draft:'+rev)),d.revision);
  const before=await state();
  const stage=()=>p.getByRole('button',{name:'Stage Omnistrike range 2 (both versions)',exact:true}).click();
  await stage();
  const s=await state(),v=s.variants[tifa],get=k=>v.kit[k],r=Object.values(s.draft);
  assert.equal(Object.keys(s.copies).length,7);assert.equal(v.level,140);
  assert.equal(s.copies[v.key].source,unit);assert.equal(s.copies[get(board)].iname,s.copies[v.key].iname);
  assert.equal(d.records[board].raw.iname,tifa);
  assert.deepEqual(Object.keys(v.kit).sort(),[board,...[normal,up,base,ex,enh].map(skill)].sort());
  assert.equal(r.length,11);
  const check=(source,target,entry)=>{
    const f=d.records[source].fields.find(x=>x.before===target&&entry(x.path));assert(f);
    assert(r.some(x=>x.key===get(source)&&JSON.stringify(x.path)===JSON.stringify(f.path)&&x.before===target&&x.after===get(skill(target))));
  };
  for(const x of [normal,base,ex])check(board,x,a=>a[0]==='panels');
  check(skill(ex),base,a=>a[2]==='skill_base');check(skill(ex),enh,a=>a[2]==='skill_after');
  for(const x of [base,enh]){check(skill(x),normal,a=>a[2]==='skill_base');check(skill(x),up,a=>a[2]==='skill_after');}
  assert(r.every(x=>x.unit===tifa&&x.key.startsWith('copy:')));
  assert.deepEqual(r.filter(x=>x.path[0]==='range_l').map(x=>x.after),[2,2]);
  for(const x of [normal,up])assert.equal(d.records[skill(x)].raw.range_l,1);
  assert(!r.some(x=>x.path.join('.').includes('AP')||x.key===v.key));
  await stage();assert.deepEqual(await state(),s);
  await p.reload();assert.deepEqual(await state(),s);
  await p.locator('#reviewTab').click();
  assert.equal(await p.locator('.review-edits .review-row').count(),2);
  assert.equal(await p.locator('.review-links .review-row').count(),9);
  assert(await p.locator('.review-links').getByText(/Omnistrike.*TEST copy/).count()>0);
  await p.locator('#kitTab').click();await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Board',exact:true}).click();
  assert(await p.getByText('Linked TEST board',{exact:true}).isVisible());
  const exId=d.records[board].raw.panels.find(x=>x.value===ex).panel_id;
  await p.getByRole('button',{name:'Node '+exId,exact:true}).click();
  await p.locator('#kitDetail').getByRole('button',{name:/Open Unbridled Strength Enhancement/}).click();
  assert.match(await p.locator('#kitDetail h2').textContent(),/TEST copy/);
  assert.match(await p.locator('#kitDetail .ability-upgrade').first().textContent(),/Unparalleled Strength/);
  const ai=p.locator('#kitDetail .ability-upgrade').first().getByRole('button',{name:/Unparalleled Strength.*Upgraded/});
  await ai.click();assert.match(await p.locator('#kitDetail h2').textContent(),/Unparalleled Strength.*TEST copy/);
  const swap=p.locator('#kitDetail .ability-upgrade').filter({has:p.getByRole('button',{name:/Omnistrike.*Upgraded/})}).first();
  await swap.getByRole('button',{name:/Omnistrike.*Upgraded/}).click();
  const actual=p.locator('#kitDetail [data-path=\'[\x22range_l\x22]\']');assert.equal(await actual.inputValue(),'2');
  await actual.fill('3');await actual.press('Tab');const conflict=await state();
  await p.locator('#formationTab').click();await stage();
  assert.match(await p.locator('#status').textContent(),/conflicts/);assert.deepEqual(await state(),conflict);
  assert.deepEqual(errors,[]);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.close();console.log(width+'px: two range edits, nine explicit native-shaped TEST links, paired board ID, Review, board→EX→Omnistrike navigation, idempotence, reload and atomic conflict rejection');
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
