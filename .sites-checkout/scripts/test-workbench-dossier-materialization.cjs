
const a=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT';
const click=(box,name)=>box.getByRole('button',{name,exact:true}).click();
const hook='function materializeFullFork(u){';
function instrument(s){a.equal(s.split(hook).length,2);return s.replace(hook,hook+'window.__materializations=(window.__materializations||0)+1;');}
async function exercise(b,source){
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});
 const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 await p.route(root+'/app.js',async r=>{const body=source?fs.readFileSync(source,'utf8'):await(await r.fetch()).text();return r.fulfill({body:instrument(body),contentType:'application/javascript'});});
 const rev=(await p.goto(root+'?unit='+uid)).headers()['x-workshop-local-revision'];
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable render QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 await p.locator('#kitTab').click();
 const seeded=await p.evaluate(()=>{
   const keys=unit.records.filter(key=>{const r=data.records[key];return r.table==='Skill'&&r.raw.eff_type===10&&r.raw.timing===0;}).slice(0,12);
   const result=createSelectiveFork(unit,keys);
   if(!result.ok)throw Error(result.error);
   for(const key of keys)ensureTestTarget(unit,key);
   return keys;
 });
 a(seeded.includes('Skill:SK_LB_FF7_AERT'),JSON.stringify(seeded));
 await p.evaluate(()=>{window.__materializations=0;document.querySelector('#kitTab').click();});
 const cat=p.getByRole('group',{name:'Unit dossier categories'});
 const sample=async tab=>{
   await p.evaluate(()=>window.__materializations=0);
   await cat.getByRole('button',{name:new RegExp('^'+tab)}).click();
   return p.evaluate(()=>({calls:window.__materializations,rows:[...document.querySelectorAll('.unit-dossier-job-group > details')].map(x=>[x.dataset.dossierSkill,x.querySelector('summary').innerText])}));
 };
 const testActive=await sample('Active Abilities'),testBuff=await sample('Buffs');
 await click(p.locator('#kit'),'Original kit');
 const original=await sample('Active Abilities');
 const draft=await p.evaluate(()=>JSON.stringify({draft,copies,variants}));
 a.deepEqual(errors,[]);a.deepEqual(exports,[]);
 await p.close();return {rev,seeded,testActive,testBuff,original,draft};
}
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const sources=process.argv.slice(2);
 if(!sources.length){
  const current=await exercise(b);
  const total=current.testActive.calls+current.testBuff.calls;
  a.equal(total,0,JSON.stringify([current.testActive.calls,current.testBuff.calls]));
  a.equal(current.original.calls,0);
  console.log(JSON.stringify({revision:current.rev,seeded:current.seeded.length,
   active:current.testActive.calls,buffs:current.testBuff.calls,original:current.original.calls,
   rows:[current.testActive.rows.length,current.testBuff.rows.length]}));
  return;
 }
 if(sources.length!==2)throw Error('Provide either no source files or both before/after app.js paths.');
 const before=await exercise(b,sources[0]),after=await exercise(b,sources[1]);
 a.deepEqual(after.seeded,before.seeded);
 for(const k of ['testActive','testBuff','original'])a.deepEqual(after[k].rows,before[k].rows,k);
 a.equal(after.draft,before.draft);
 const totals=out=>out.testActive.calls+out.testBuff.calls;
 a(totals(before)>=3,JSON.stringify([before.testActive.calls,before.testBuff.calls]));
 a.equal(totals(after),0);a.equal(after.original.calls,0);
 console.log(JSON.stringify({revision:after.rev,seeded:after.seeded.length,active:[before.testActive.calls,after.testActive.calls],buffs:[before.testBuff.calls,after.testBuff.calls],original:[before.original.calls,after.original.calls],rows:[after.testActive.rows.length,after.testBuff.rows.length]}));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
