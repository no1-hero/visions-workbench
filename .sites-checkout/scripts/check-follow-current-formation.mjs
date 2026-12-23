import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const damageSource=await (await get('/damage-calc.game-forecast-v1.js')).text();
const engine=await import('data:text/javascript;base64,'+Buffer.from(damageSource).toString('base64'));
const {currentFormationSearch,currentFormationStorageKey,followFormationMember}=engine;
const base='?unit=UN_LW_P_FINA_01&p2-unit=UN_LW_P_BELL&mode=4';
const edited=base+'&esper=UN_LW_S_MDEN';
const moved='?unit=UN_LW_P_BELL&p2-unit=UN_LW_P_FINA_01&mode=4';
let current=base;
const storage={getItem(key){assert.equal(key,currentFormationStorageKey);return current;},setItem(){assert.fail('Following must never write to the formation draft.');}};
assert.equal(currentFormationSearch(storage),base);
assert.equal(currentFormationSearch({getItem(){throw Error('storage is blocked');}}),null);
for(const invalid of ['?mode=4','https://example.org','?unit='+('X'.repeat(16000)),null]){
  current=invalid;assert.equal(currentFormationSearch(storage),null);
}
const projected=async query=>(await (await get('/party-formation'+query+'&view=damage-inputs')).json()).attackers;
const [before,after,reordered]=await Promise.all([base,edited,moved].map(projected));
assert.equal(before.length,2);
assert.ok(after[0].stats.mag>before[0].stats.mag);
assert.equal(followFormationMember(before[0],after),after[0],'use the new projection, not the old snapshot');
assert.equal(followFormationMember(before[0],reordered),reordered[1],'same unit should follow to its new slot');
assert.equal(followFormationMember(before[0],[reordered[0]]),null,'do not silently use another unit');
assert.equal(followFormationMember(before[0],[reordered[1],{...reordered[1],slot:3}]),null,'moved duplicate is ambiguous');
assert.equal(followFormationMember(before[0],[after[0],reordered[1]]),after[0],'original matching slot wins');
const archive=engine.damageRecentArchive(engine.loadDamageRecentBuilds(null),base,before);
const protectedId=archive.slots[1];
const pin=engine.damageRecentArchive(archive.state,base,after,{preserveExisting:true,pin:[protectedId]});
assert.notEqual(pin.slots[1],protectedId,'detaching a live build must not reuse a pinned recent ID');
assert.equal(engine.damageRecentResolve(pin.state,protectedId).row.stats.mag,before[0].stats.mag);
const calc=await (await get('/damage-calculator')).text();
assert.match(calc,/<input type="checkbox" data-damage-follow> Follow Current Formation/);
const lab=await (await get('/matchup-lab')).text();
assert.match(lab,/<input type="hidden" data-lab-side="a"/);
assert.match(lab,/<input type="hidden" data-lab-side="b"/);
console.log('Current Formation source and canonical slot rebasing passed.');
