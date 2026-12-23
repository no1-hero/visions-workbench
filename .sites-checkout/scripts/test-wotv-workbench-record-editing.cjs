const assert=require('node:assert/strict'),nodePath=require('node:path'), {chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const ids=['UN_FF7_P_AERT','UN_FF7_P_BART','UN_FF7_P_CLUD','UN_FF7_P_TIFA','UN_FF7_P_SPRT'];
(async()=>{
 const d=await (await fetch(root+'/data')).json();
 assert.deepEqual(d.units.filter(u=>u.series==='ff7').map(u=>u.id),ids);
 assert.equal(d.legacyRevision,'f15d2550d3228de8b38586cd50416695794cb96427b85567678584b83a82a94f');
 assert(Object.values(d.localeProvenance.counts).reduce((a,b)=>a+b,0)>=529);
 assert.equal((await fetch(root+'/data',{method:'POST'})).status,405);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 for(const width of [360,1440]){
  for(const u of d.units.filter(u=>u.series==='ff7')){
   const p=await b.newPage({viewport:{width,height:850}}),err=[];p.setDefaultTimeout(5500);p.on('pageerror',e=>err.push(e.message));
   if(process.env.WBCAND&&!process.env.WBTEST_LIVE){
    const c=process.env.WBCAND;
    await p.route(root+'?**',r=>r.fulfill({path:nodePath.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));
    await p.route(root+'/app.js',r=>r.fulfill({path:nodePath.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));
   }
   await p.goto(root+'?unit='+u.id);
   const cat=async n=>{if(!await p.locator('#kit').isVisible())await p.locator('#kitTab').click();await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:n,exact:true}).click();};
   const path=(a)=>p.locator('#kitDetail [data-path=\''+JSON.stringify(a)+'\']');
   const record=async(section,k)=>{await cat(section);if(section==='Jobs')await p.getByRole('button',{name:'Browse advanced job records',exact:true}).click();await p.getByRole('searchbox',{name:'Filter '+section+' records'}).fill(k.split(':')[1]);await p.locator('[data-kit-record="'+k+'"]').first().click()};
   const pick=async(f,v)=>{if(f.kind==='preset'){const advanced=p.locator('.advanced-effect-fields');if(await advanced.getAttribute('open')===null)await advanced.locator('summary').click();}await path(f.path).selectOption(v);assert.equal(await path(f.path).inputValue(),v);assert.match(await p.locator('#status').textContent(),/Saved to/);};
   const copy=async()=>{
    await p.getByRole('button',{name:'Copy to TEST draft',exact:true}).click();
    const picked=await p.evaluate(()=>({key:kitPick,id:copies[kitPick]?.iname}));
    assert.match(picked.key,/^copy:\d+$/);assert(picked.id);return picked.key;
   };
   const rows=u.records.map(k=>[k,d.records[k]]);
   const jobs=rows.filter(([,r])=>r.table==='Job');
   const [jobKey,job]=jobs.find(([,r])=>r.fields.some(f=>f.target==='JobLvTbl'));
   const link=job.fields.find(f=>f.target==='JobLvTbl');
   const [tableKey,costs]=['JobLvTbl:'+link.before,d.records['JobLvTbl:'+link.before]];
   const gil=costs.fields.find(f=>f.target==='JobMaterialItem'&&f.path[0]==='gil');
   assert(gil);
   const curveKey='JobMaterialItem:'+gil.before,curve=d.records[curveKey];
   const amount=curve.fields.find(f=>f.path[1]===0&&f.max>f.min);
   assert(amount);
   await record('Jobs',curveKey);const changed=String(amount.before<amount.max?amount.before+1:amount.before-1);
   await path(amount.path).fill(changed);await path(amount.path).press('Tab');assert.match(await p.locator('#status').textContent(),/Saved to/);
   const active=await p.evaluate(k=>formRecord(k),curveKey);
   const curveCopy=await copy();assert.notEqual(curveCopy,active);assert.equal(await path(amount.path).inputValue(),changed);
   const isolated=await p.evaluate(({cur,dupe,a})=>[sourceFor(cur).raw[a[0]][a[1]][a[2]],kitVal(cur,sourceFor(cur).fields.find(f=>fieldsKey(f.path)===fieldsKey(a))),kitVal(dupe,sourceFor(dupe).fields.find(f=>fieldsKey(f.path)===fieldsKey(a)))],{cur:active,dupe:curveCopy,a:amount.path});
   assert.deepEqual(isolated,[amount.before,Number(changed),Number(changed)]);
   await record('Jobs',tableKey);const costCopy=await copy();await pick(gil,curveCopy);
   await record('Jobs',jobKey);
   await pick(link,costCopy);
   await p.reload();await record('Jobs',jobKey);
   assert.equal(await path(link.path).inputValue(),costCopy);
   await path(link.path).locator('..').getByRole('button',{name:'Open linked record'}).click();
   assert.equal(await path(gil.path).inputValue(),curveCopy);
   await path(gil.path).locator('..').getByRole('button',{name:'Open linked record'}).click();
   assert.equal(await path(amount.path).inputValue(),changed);

   const permitted=new Set(await p.evaluate(()=>[...forkGraph(unit).keys()])); const editableRows=rows.filter(([k])=>permitted.has(k));
   const compatible=editableRows.map(([k,r])=>[k,r.fields.find(f=>f.path[0]==='$trigger'&&f.choices.some(c=>JSON.parse(c.value).companion))]).find(([,f])=>f);
   assert(compatible,'custom condition available for '+u.id);
   const [effectKey,condition]=compatible;
   const custom=condition.choices.find(c=>c.value!==condition.before&&JSON.parse(c.value).companion);
   assert(custom);await record('Effects',effectKey);const effectCopy=await copy();await pick(condition,custom.value);
   await p.locator('#reviewTab').click();
   assert.match(await p.locator('.review-row').filter({hasText:'Status trigger and custom condition'}).textContent(),/Content /);
   await p.reload();await cat('Effects');
   await p.getByRole('searchbox',{name:'Filter Effects records'}).fill(effectKey.split(':')[1]);
   await p.locator('[data-kit-record="'+effectCopy+'"]').click();
   assert.equal(await path(condition.path).inputValue(),custom.value);

   const moves=editableRows.map(([k,r])=>[k,r.fields.find(f=>f.lane)]).find(([,f])=>f);
   assert(moves,'effect profile available for '+u.id);
   const [profileKey,profile]=moves;
   await record('Effects',profileKey);await copy();await pick(profile,profile.choices[1].value);
   await p.locator('#undoDraft').click();
   assert.equal(await path(profile.path).inputValue(),profile.before);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(err,[]);
   console.log(width,u.name,'job cost copy/link/reload; custom condition copy/reload; effect profile undo');
   await p.close();
  }
 }
 const p=await b.newPage();
 await p.addInitScript(({old})=>{
   localStorage.setItem('workshop:tactician-ff7-draft:'+old, JSON.stringify({copies:{'copy:1':{unit:'UN_FF7_P_TIFA',source:'Skill:SK_FF7_TIFA_M_2'}},draft:{a:{unit:'UN_FF7_P_TIFA',key:'copy:1',path:['range_l'],before:1,after:2}}}));
 },{old:d.legacyRevision});
 await p.goto(root+'?unit=UN_FF7_P_TIFA');await p.locator('#reviewTab').click();
 assert.deepEqual(await p.locator('.review-row .review-value strong').allTextContents(),['1','2']);await p.close();
 assert.equal((await (await fetch(root+'/data')).json()).revision,d.revision);
 console.log('Legacy draft migration and source immutability passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
