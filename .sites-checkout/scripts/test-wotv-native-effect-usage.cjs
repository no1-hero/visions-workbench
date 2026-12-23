const {chromium}=require('playwright'), assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const assets=process.env.WB_USES_STAGED, dir=path.resolve(process.cwd(),'../../..','Game data and tables','master game folder','Tactician Launcher','offline','extracted','masterparam');
const all=JSON.parse(fs.readFileSync(path.join(dir,'Skill.json'),'utf8')).items;
const expected=id=>all.map(r=>[r.iname,+Boolean(r.s_buffs?.includes(id))+2*Boolean(r.t_buffs?.includes(id))]).filter(x=>x[1]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
(async()=>{
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1440,height:950}}),errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(9500);
 const {revision}=await(await p.request.get(root+'/data')).json();
 let fixture;
 if(assets){
   const ctx=vm.createContext({URL,Response});
   vm.runInContext(fs.readFileSync(path.join(assets,'worker.mjs'),'utf8')+'\nglobalThis.handler=wotvRecordWorkbenchPrototype;',ctx);
   fixture=(url,method='GET')=>ctx.handler(new URL(url),{method});
   await p.route(root+'/template-search?**',async route=>{const r=await fixture(route.request().url());await route.fulfill({status:r.status,body:await r.text(),contentType:r.headers.get('content-type')||'text/plain'});});
   await p.route(root+'/app.js',route=>route.fulfill({path:path.join(assets,'app.js'),contentType:'application/javascript'}));
 }
 const retrieve=async(id,offset=0,rev=revision,method='GET')=>{
   const u=root+'/template-search?'+new URLSearchParams({uses:id,offset:String(offset),revision:rev});
   if(fixture){const r=await fixture(u,method);return {status:r.status,payload:r.ok?await r.json():null};}
   const r=await p.request.fetch(u,{method});return {status:r.status(),payload:r.ok()?await r.json():null};
 };
 for(const id of ['BUFF_CLT_FF7_AERT_1','BUFF_LW_CAL_M_2','BUFF_LW_RDM_S_4_T_3','BUFF_01130310']){
   const truth=expected(id);let start=0,actual=[];
   while(start!==null){const {status,payload}=await retrieve(id,start);assert.equal(status,200);assert.equal(payload.total,truth.length);
     actual.push(...payload.rows.map(x=>[x.id,x.mask]));start=payload.next;}
   assert.deepEqual(actual,truth,id);console.log(id,truth.length);
 }
 assert.equal((await retrieve('BUFF_NONEXISTENT_123')).status,404);
 assert.equal((await retrieve('BUFF_CLT_FF7_AERT_1',0,'0'.repeat(64))).status,409);
 assert.equal((await retrieve('BUFF_CLT_FF7_AERT_1',0,revision,'POST')).status,405);
 await p.goto(root+'?unit=UN_FF7_P_AERT');
 const initial=await p.evaluate(()=>testTargetState());
 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Equipment',exact:true}).click();
 const card=p.locator('[data-gear-ability="SK_CLT_FF7_AERT_1"]');
 await card.getByRole('button',{name:'Manage TEST effects'}).click();
 const modal=p.getByRole('dialog');await modal.getByRole('button',{name:'Add target effect'}).click();
 await modal.getByRole('searchbox',{name:'Search templates'}).fill('BUFF_LW_CAL_M_2');
 const uses=modal.locator('[data-native-effect-usage="BUFF_LW_CAL_M_2"]');await uses.locator(':scope > summary').click();
 await uses.getByText('34 abilities · showing 1–18').waitFor();assert.equal(await uses.locator('[data-usage-skill]').count(),18);
 await uses.getByRole('button',{name:'More abilities'}).click();await uses.getByText('34 abilities · showing 19–34').waitFor();
 assert.equal(await uses.locator('[data-usage-skill]').count(),16);await uses.locator('[data-usage-skill] summary').first().click();
 assert.equal(await uses.getByRole('button',{name:'Open in current unit editor'}).count(),0);
 await modal.getByRole('button',{name:'Cancel',exact:true}).click();
 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor'}).click();
 await p.getByRole('group',{name:'Record editor tables'}).getByRole('button',{name:'Effects',exact:true}).click();
 await p.getByRole('searchbox',{name:'Find a record'}).fill('BUFF_CLT_FF7_AERT_1');
 await p.locator('[data-record-desk-key="Buff:BUFF_CLT_FF7_AERT_1"]').click();
 const local=p.locator('[data-native-effect-usage="BUFF_CLT_FF7_AERT_1"]');await local.locator(':scope > summary').click();
 await local.locator('[data-usage-skill="SK_CLT_FF7_AERT_1"] summary').click();
 await local.getByRole('button',{name:'Open in current unit editor'}).click();
 await p.locator('[data-record-desk-title]').filter({hasText:'Flowers'}).waitFor();
 assert.equal(await p.evaluate(()=>testTargetState()),initial);assert.deepEqual(errs,[]);
 console.log('PASS independent Launcher counts, role dedupe, pagination, stale/unknown/write guards, read-only external and local record navigation');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
