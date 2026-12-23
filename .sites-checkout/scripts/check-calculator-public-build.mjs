import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {encodeEquippedScenario,decodeEquippedScenario} from '../worker/calculator-scenario-v2.mjs';
const DB=(hidden,edit)=>({
 prepare(sql){let slug;return {bind(x){slug=x;return this;},async first(){return slug==='un-lw-p-alia-01'?(sql.includes('hidden_catalog_units')?hidden:edit):null;}};},
 async batch(rows){return rows.map(()=>({results:[]}));}
});
const request=(query,db=DB())=>worker.fetch(new Request('https://workshop.test/calculator/public-build?'+query),{DB:db});
const publicResolver=async (build,mode)=>{
 const response=await request(new URLSearchParams({...build,mode}));
 return response.ok?response.json():null;
};
const at={unit:'UN_LW_P_ALIA_01',gear2:'AF_LW_ACC_152_6'};
const tg={unit:'UN_LW_P_LSWL',gear2:'AF_LW_ACC_152_6'};
const [a,b,naked]=await Promise.all([publicResolver(at,4),publicResolver(tg,4),publicResolver({unit:at.unit},4)]);
assert.ok(a&&b&&naked,'archived equipped units are publicly resolvable');
assert.notEqual(a.projectionDigest,naked.projectionDigest);
assert.equal(a.revision,b.revision);
assert.ok(a.row.stats.hp>0);
const {revision}=a;
const fixture={version:2,revision,attacker:{build:a.build,projectionDigest:a.projectionDigest},target:{build:b.build,projectionDigest:b.projectionDigest},
 move:'SK_LW_EC_ALIA_01_C_01C',mode:4,events:[{actor:0,target:1,kind:'ct',turn:1,amount:-20}]};
const link=await encodeEquippedScenario(fixture,revision,publicResolver,'https://workshop.test');
assert.ok(link);assert.deepEqual(await decodeEquippedScenario(new URL(link).hash,revision,publicResolver),fixture);
for(const [name,query] of [
 ['test',new URLSearchParams({unit:'UN_LW_P_AILT',mode:'4'})],
 ['custom',new URLSearchParams({unit:'UN_FF15_P_IGNS',mode:'4'})],
 ['owner or formation fields',new URLSearchParams({...at,mode:'4','p2-unit':tg.unit,preset:'personal'})],
 ['duplicate','unit='+at.unit+'&mode=4&mode=4'],
 ['invalid mode','unit='+at.unit+'&mode=04'],
 ['unknown gear',new URLSearchParams({...at,mode:'4',gear2:'AF_PRIVATE_ITEM'})],
 ['mis-slotted gear',new URLSearchParams({unit:at.unit,gear1:'AF_ACC_LW_KTON_02_1',mode:'4'})]
]){
 const r=await request(query);assert.equal(r.status,400,name);assert.equal((await r.json()).row,undefined);
}
for(const db of [DB({slug:'un-lw-p-alia-01'}),DB(null,{slug:'un-lw-p-alia-01',title:'Owner edit'})]){
 const r=await request(new URLSearchParams({...at,mode:'4'}),db);assert.equal(r.status,400);
}
assert.equal(await decodeEquippedScenario(new URL(link).hash,'2'.repeat(64),publicResolver),null);
assert.equal(await encodeEquippedScenario({...fixture,attacker:{build:naked.build,projectionDigest:a.projectionDigest}},revision,publicResolver,'https://workshop.test'),null);
console.log('Anonymous equipped worker round trip; hidden, owner-edited, TEST/custom, invalid slot/duplicate input, archived revision and build drift all reject.');
