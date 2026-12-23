const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench', id='UN_FF7_P_AERT', orig='SK_LB_FF7_AERT', prior='Skill:'+orig;
(async()=>{
 const d=await (await fetch(root+'/data')).json();
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 for(const width of [1440,390]){
  const p=await b.newPage({viewport:{width,height:850}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6000);
  if(!process.env.WBTEST_LIVE){await p.route(root+'?**',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(process.env.WBCAND,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
  const initial={copies:{'copy:1':{unit:id,source:prior},'copy:2':{unit:id,source:'Unit:'+id},'copy:3':{unit:id,source:'Skill:SK_FF7_AERT_M_1'}},variants:{[id]:{key:'copy:2',level:140,kit:{[prior]:'copy:1'}}},formation:[{id,test:true},null,null],
   draft:{ref:{unit:id,key:'copy:2',path:['limit'],before:orig,after:'copy:1'},own:{unit:id,key:'copy:1',path:['cap'],before:d.records[prior].raw.cap,after:d.records[prior].raw.cap-1}}};
  await p.goto(root+'?unit='+id);await p.evaluate(({rev,v})=>localStorage.setItem('workshop:tactician-ff7-draft:'+rev,JSON.stringify(v)),{rev:d.revision,v:initial});await p.reload();
  const review=()=>p.locator('#reviewTab').click();
  const openCopy=n=>p.locator('[data-copy="copy:'+n+'"]').getByRole('button',{name:'Remove TEST copy',exact:true}).click();
  const save=()=>p.evaluate(rev=>JSON.parse(localStorage.getItem('workshop:tactician-ff7-draft:'+rev)),d.revision);
  const confirm=()=>p.getByRole('dialog').getByRole('button',{name:'Remove browser copy',exact:true}).click();
  await review();await openCopy(1);
  assert.match(await p.getByRole('dialog').textContent(),/Healing Wind.*will be discarded.*Limit Burst.*return to Healing Wind/s);
  await p.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();assert((await save()).copies['copy:1']);
  await openCopy(1);await confirm();
  let s=await save();
  assert(!s.copies['copy:1']);assert(s.copies['copy:2']&&s.copies['copy:3']);assert(!Object.values(s.draft).some(e=>e.after==='copy:1'||e.key==='copy:1'));assert.equal(s.variants[id].kit[prior],undefined);
  await p.locator('#undoDraft').click();s=await save();
  assert(s.copies['copy:1']);assert.equal(s.variants[id].kit[prior],'copy:1');assert(Object.values(s.draft).some(e=>e.after==='copy:1'));
  await openCopy(2);await confirm();s=await save();
  assert(!s.variants[id]);assert(s.copies['copy:1']&&s.copies['copy:3']);assert.equal(s.formation[0].test,false);
  await p.reload();await review();assert.equal(await p.locator('[data-copy="copy:2"]').count(),0);
  await p.locator('#kitTab').click();await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Abilities',exact:true}).click();
  if(width<=760)await p.locator('.ability-mobile-browser summary').click();
  await p.locator('[data-kit-record="'+prior+'"]').click();
  assert.equal(await p.locator('#kitDetail').getByRole('button',{name:'Remove TEST copy',exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  console.log(width+'px: cancellation, linked-copy removal, undo, retained other drafts, persistent TEST unit removal and original protection');await p.close();
 }
 assert.equal((await fetch(root+'/data',{method:'POST'})).status,405);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
