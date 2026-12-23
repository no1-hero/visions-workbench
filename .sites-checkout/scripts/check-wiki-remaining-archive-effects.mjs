import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';

const read=async name=>JSON.parse(gunzipSync(await readFile('worker/api-data/'+name+'.json.gz')));
const [skills,effects,links,units]=await Promise.all(['abilities','effects','mastery-links','units'].map(read));
const source=await readFile('dist/server/index.js','utf8');
const {default:worker,archiveAbilityValues}=await import('data:text/javascript;base64,'+
 Buffer.from(source+'\nexport {archiveAbilityValues};').toString('base64'));
const all=id=>archiveAbilityValues(skills[id],skills,effects,links,id.startsWith('SK_MA_'));
for(const id of ['SK_FF7_TIFA_S_2','SK_FF7_EC_TIFA_C_02B']){
 const rows=all(id);
 for(const [label,value] of [['Normal Attack base damage modifier','70% → 131%'],['Omnistrike base damage modifier','210% → 250%']])
  assert.ok(rows.some(r=>r.label===label&&r.value===value&&r.turns===3&&r.scope==='Self'),JSON.stringify({id,rows}));
 assert.ok(!rows.some(r=>r.kind==='unresolved'),id);
}
assert.ok(all('SK_UES_LW_ALIA').some(r=>r.label==='Wind Eater'&&r.value==='+20'&&r.scope==='Self'&&r.turns===null));
const base=skills.SK_FF7_TIFA_S_2;
const partial=archiveAbilityValues(base,{...skills,SK_FF7_TIFA_M_2_B:null},effects,links,false);
assert.ok(partial.some(r=>r.kind==='unresolved'&&r.label==='Normal Attack and Omnistrike replacement potency'));
assert.ok(!partial.some(r=>/base damage modifier/.test(r.label)),'no partial replacement shown as a complete pair');

const ids=new Set(Object.values(units).flatMap(u=>[
 ...(u.abilityIds??[]),...Object.values(u.resolvedAbilityIds??{}),...(u.masteryAbilityIds??[]),...(u.dreamEnhancements?.abilityIds??[])
]));
const covered=[],missing=[],unresolved=[];
for(const id of ids){
 if(!skills[id]?.data){missing.push(id);continue;}
 covered.push(id);
 for(const row of all(id).filter(r=>r.kind==='unresolved'))unresolved.push({id,row});
}
assert.deepEqual(unresolved,[]);
assert.ok(covered.length>7000,'should audit the roster rather than just representative units');

const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=async slug=>{
 const r=await worker.fetch(new Request('https://workshop.test/pages/'+slug),{DB});
 assert.equal(r.status,200,slug);
 return r.text();
};
const tifa=await get('un-ff7-p-tifa');
assert.match(tifa,/Normal Attack base damage modifier[\s\S]{0,120}70% → 131%/);
assert.match(tifa,/Omnistrike base damage modifier[\s\S]{0,120}210% → 250%/);
assert.doesNotMatch(tifa,/Effect description unavailable|data-effect-kind="unresolved"/);
const alaya=await get('un-lw-p-alia');
assert.match(alaya,/Dream Enhancement[\s\S]{0,260}Wind Eater \+20/);
assert.doesNotMatch(alaya,/Effect description unavailable|data-effect-kind="unresolved"/);
console.log(`Audited ${covered.length}/${ids.size} archived roster-referenced records; ${missing.length} have no structured ability record. No unresolved effect rows among the records present; Tifa and Alaya routes pass.`);
