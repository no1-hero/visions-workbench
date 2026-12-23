import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
const s=readFileSync(new URL('../worker/mastery-report.js',import.meta.url),'utf8');
const f=vm.runInNewContext(s.slice(s.indexOf('function archiveSpikesDisplay('),s.indexOf('function archiveAbilityValues('))+';archiveProtectionDisplay');
const cases=[
 [{type:2,tar:2,elife:7500},null,'Physical barrier','7,500 total damage absorbed',null],
 [{type:3,tar:1,ecut:30,val:3},null,'Any damage barrier','30% reduction · 3 hits',null],
 [{type:5,tar:1,ecut:30,val:3},null,'Any damage barrier','30% reduction',3],
 [{type:1,tar:2,ecut:45},20,'Reaction damage reduction','45% reduction · Physical damage · 20% base activation rate',null],
 [{type:9,tar:2,ecut:50,eref:60,val:4},null,'Physical Spikes','50% reduction · 60% damage return · 4 charges',null]
];
for(const [barrier,eff_rate1,label,value,turns] of cases){
 const x=f({barrier,eff_rate1});
 assert.deepEqual([x.label,x.value,x.turns],[label,value,turns]);
}
assert.equal(f({barrier:{type:3,tar:1,val:3}}),null);
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=p=>worker.fetch(new Request('https://workshop.test/pages/'+p),{DB});
for(const [slug,pattern] of [
 ['un-ff13-p-fang',/7,500 total damage absorbed/],
 ['un-ff4-p-glbz',/Any damage barrier[\s\S]{0,100}30% reduction[\s\S]{0,100}3 turns/]
]){
 const r=await get(slug);assert.equal(r.status,200,slug);
 const h=await r.text();assert.ok(pattern.test(h),slug);
}
console.log('Verified absorption capacity, hit/turn shield limits, reactions, and Spike distinction on shared archive outputs.');
