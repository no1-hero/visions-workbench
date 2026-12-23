import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const db={prepare(){return{bind(){return this;},async first(){return null;},async all(){return{results:[]};}};},async batch(q){return q.map(()=>({results:[]}));}};
const get=async path=>{
 const url=new URL(path,'https://workshop.test');
 let r=await worker.fetch(new Request(url),{DB:db});
 if(r.status===303)r=await worker.fetch(new Request(new URL(r.headers.get('location'),url)),{DB:db});
 assert.equal(r.status,200,path);
 return r;
};
for(const route of ['/party-formation','/unit-builder']){
 const h=await (await get(route)).text();
 assert.match(h,/formation-unit-filter-grid vc-filter-layout" data-picker-facet-strip/);
 assert.match(h,/picker-eligibility" data-picker-facet-strip[^]*?name="element"[^]*?name="jobGroup"/);
 assert.match(h,/esper-picker-element" data-picker-facet-strip[^]*?name="element"/);
 assert.doesNotMatch(h,/data-party-card-eligibility/);
 const f=await (await get(route+'?view=party-picks&slot=card1&element=6&element=7&elementLogic=or&jobGroup=Gun&jobLogic=or')).json();
 assert(Array.isArray(f.items));
}
const h=await (await get('/damage-calculator')).text();
const facet=h.indexOf('class="damage-picker-facet-strip"');
const optional=h.indexOf('<details class="damage-picker-filter-panel"');
assert(facet>=0&&optional>facet);
const section=h.slice(facet,optional);
assert.match(section,/data-damage-picker-elements/);
assert.match(section,/data-damage-picker-job class=/);
assert.match(section,/data-damage-picker-relation class=/);
assert.doesNotMatch(section,/<details/);
const c=await (await get('/vision-cards?vc-feature=luck')).text();
assert.match(c,/data-vc-feature="luck" checked/);
assert.doesNotMatch(c,/class="picker-eligibility" data-picker-facet-strip/);
console.log('Elements and Jobs are outside picker disclosures for Formation, Unit Builder and Damage Calculator; existing matching controls and catalog unchanged.');
