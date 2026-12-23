import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.WORKSHOP_PLAYWRIGHT);
const {default:worker}=await import(pathToFileURL(resolve('dist/server/index.js')).href);
const DB={prepare(){return {bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const origin='http://127.0.0.1:4196';
const s=createServer(async(q,r)=>{try{const w=await worker.fetch(new Request(origin+q.url),{DB});r.writeHead(w.status,Object.fromEntries(w.headers));r.end(Buffer.from(await w.arrayBuffer()));}catch{r.writeHead(500).end();}});
await new Promise((ok,bad)=>{s.once('error',bad);s.listen(4196,'127.0.0.1',ok);});
let b;
try{
 b=await chromium.launch({executablePath:process.env.WORKSHOP_CHROMIUM,headless:true});
 for(const width of [390,1280]){
  const page=await b.newPage({viewport:{width,height:920}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/damage-calculator');
  await page.evaluate(()=>{
    const f=document.querySelector('[data-damage-calc]');
    const set=(name,value)=>{const el=f.elements[name];if(!el)throw Error(name);if(typeof value==='boolean')el.checked=value;else el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
    window.__statSet=set;
    for(const [n,v] of Object.entries({base:'1000',modifier:'100',mode:'magical',distanceEnabled:true,distanceEffect:'3-2',panelDistance:'2',distanceRate:'12',distanceLane:'magical',damageReductionPen:'0'}))set(n,v);
  });
  const total=async()=>Number((await page.locator('[data-forecast-total]').textContent()).replaceAll(',',''));
  const set=(n,v)=>page.evaluate(([k,val])=>window.__statSet(k,val),[n,v]);
  await page.waitForFunction(()=>/Magic guard before piercing/i.test(document.querySelector('[data-distance-preview]').textContent));
  const zero=await total(); assert.ok(zero>0);
  await set('damageReductionPen','30');const partial=await total();
  await set('damageReductionPen','100');const max=await total();assert.ok(zero<partial&&partial<max);
  await set('distanceLane','both'); assert.equal(await total(),zero,'Generic manual guard does not pierce');
  await set('distanceLane','physical'); assert.equal(await total(),max,'Wrong damage type does not reduce magic hit');
  await set('distanceLane','magical'); await set('damageReductionPen','0'); assert.equal(await total(),zero,'No stale piercing after edit');
  assert.deepEqual(errors,[]);
  console.log(width+'px manual distance: '+[zero,partial,max].join(' / ')+'; generic and wrong-lane checks passed.');
  await page.close();
 }
}finally{if(b)await b.close();await new Promise(ok=>s.close(ok));}
