import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(statements){return statements.map(()=>({results:[]}))}};
const view=async (path,params={},fragment=false)=>{
  const url=new URL(path,'https://workshop.test');
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  if(fragment)url.searchParams.set('view','results');
  const r=await worker.fetch(new Request(url),{DB});
  assert.equal(r.status,200,path);
  return fragment?(await r.json()).html:r.text();
};
const cardNames=html=>[...html.matchAll(/class="card has-art roster-tile" href="[^"]+"[^>]* title="([^"]+)"/g)].map(m=>m[1]
  .replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&'));
const sortOptions=html=>[...html.match(/<select name="sort"[^>]*>(.*?)<\/select>/s)[1].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)<\/option>/g)]
  .map(([,id,label])=>[id,label]);
for(const path of ['/units','/custom-units']) {
  const full=await view(path);
  const defaultSort=path==='/units'?'element':'name-asc';
  assert.ok(full.includes('data-filter-default="'+defaultSort+'"'));
  assert.match(full,new RegExp('<option value="'+defaultSort+'"[^>]* selected>'));
  assert.match(full,/data-filter-clear href="[^"]+" hidden/);
  assert.match(full,/data-roster-job-toggle aria-controls="roster-job-options" aria-expanded="true" hidden/);
  assert.match(full,/id="roster-job-options"[^>]+aria-label="Filter by job group"/);
  assert.match(await view(path,{jobGroup:'Axe'}),/data-roster-job-value>Axe<\/span>/);
  const options=sortOptions(full);
  assert.equal(options.some(([value])=>value==='relation'||value==='job'),path!=='/units');
  const implicit=await view(path,{},true);
  const names=cardNames(await view(path,{sort:'name-asc'},true));
  const defaultNames=cardNames(implicit);
  assert.deepEqual(defaultNames,cardNames(await view(path,{sort:defaultSort},true)));
  assert.deepEqual(new Set(defaultNames),new Set(names));
  assert.ok(names.length>20);
  assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b,'en')));
  assert.deepEqual(cardNames(await view(path,{sort:'name-asc'},true)),names);
  assert.deepEqual(cardNames(await view(path,{sort:'invalid'},true)),defaultNames);
  assert.deepEqual(cardNames(await view(path,{sort:'name-desc'},true)),[...names].reverse());
  for(const sort of ['name-asc','name-desc','cost-desc','cost-asc','rarity-desc','rarity-asc','element','job']){
    const html=await view(path,{sort},true);
    assert.doesNotMatch(html,/class="roster-group"/,path+' '+sort+' must be flat');
    assert.equal(cardNames(html).length,names.length);
  }
  for(const sort of ['cost-asc','cost-desc']){
    const html=await view(path,{sort},true);
    const costs=[...html.matchAll(/class="roster-cost">Cost (\d+)/g)].map(m=>Number(m[1]));
    const sign=sort==='cost-asc'?1:-1;
    assert.ok(costs.length>20&&costs.every((v,i)=>i===0||sign*(v-costs[i-1])>=0),path+' '+sort);
  }
  assert.match(await view(path,{sort:'relation'},true),/<section class="roster-group"><h2>[^<]+ <small/);
  assert.match(await view(path,{sort:'job-group'},true),/class="roster-group" data-sort-group="job"/);
  assert.match(await view(path,{sort:'name-desc'},true),/fromRoster=sort%3Dname-desc/);
  assert.ok(!implicit.includes('fromRoster=sort%3D'+defaultSort));
  if(path==='/units'){
    assert.notDeepEqual(defaultNames,names);
    assert.doesNotMatch(full,/data-eras-tier-filter|Eras active/);
    assert.deepEqual(cardNames(await view(path,{'eras-tier':'Ubers'},true)),defaultNames);
  }
}
console.log('Element is the Unit Browser default; Custom Units still defaults to Name. Legacy sorts work and Eras is inactive.');
