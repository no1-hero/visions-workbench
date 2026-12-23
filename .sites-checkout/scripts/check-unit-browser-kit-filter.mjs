import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=async (path,params={})=>{
  const r=await worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params)),{DB});
  assert.equal(r.status,200,path);
  return params.view==='results'?r.json():r.text();
};
for(const path of ['/units','/custom-units']){
  const full=await get(path);
  const grouped=await get(path,{sort:'relation'});
  const groups=[...grouped.matchAll(/<section class="roster-group"><h2>([^<]+) <small/g)].map(m=>m[1]);
  assert.ok(groups.length>10);
  assert.doesNotMatch(full,/class="roster-group"/);
  assert.deepEqual(groups,[...groups].sort((a,b)=>a.localeCompare(b,'en')));
  assert.match(full,/<div class="roster-primary-filters"[^>]*>[\s\S]*?Kit effect<input type="search" name="effect"[^>]*list="roster-kit-effects"/);
  const noMatch=await get(path,{view:'results',effect:'This is not an effect'});
  assert.match(noMatch.summary,/^0 units of /);
  assert.equal(noMatch.filterLabel,undefined);
}
const hope=await get('/units',{view:'results',effect:'Float',q:'Hope'});
assert.match(hope.html,/pages\/un-ff13-p-hope/);
assert.match(hope.html,/fromRoster=[^"]*effect/);
assert.equal(hope.summary,'1 unit of 325');
assert.doesNotMatch((await get('/units',{view:'results',effect:'Float',q:'Cloud (FFVIIAC)'})).html,/pages\/un-ff7ac-p-clod/);
const custom=await get('/custom-units',{view:'results',effect:'Haste'});
assert.match(custom.html,/pages\/un-lw-p-mont-10|pages\/un-lw-p-strn-10/);
assert.match(await get('/units',{effect:'beneficial-statuses/float'}),/name="effect"[^>]*value="Float"/);
for(const path of ['/units','/custom-units']){
  const result=await get(path,{view:'results',effect:'Dmg Limit'});
  assert.doesNotMatch(result.summary,/^0 units of /);
  assert.deepEqual(await get(path,{view:'results',effect:'Damage Cap'}),result);
}
const spear=await get('/custom-units',{view:'results',q:'Sterne Spear'});
assert.match(spear.html,/pages\/un-lw-p-strn-10/);
console.log('Both browsers expose the kit filter; exact subjob Float finds Hope, unknown effects match no units and URL state survives.');
