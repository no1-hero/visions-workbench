import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load = async path => import('data:text/javascript;base64,' + (await readFile(path)).toString('base64'));
const {mixedDamageMitigation} = await load('worker/damage-calc.js');
const {resolveMixedDamageBarrierHit} = await load('worker/damage-target-effect-rules.js');
// Asymmetric mitigation: (30 effective DEF + 80 effective SPR) / 2.
assert.deepEqual(mixedDamageMitigation(
  {defense:80,down:20,defensePen:50,reduction:40,reductionPen:75,distance:20,distancePen:50,wide:50,widePen:40},
  {defense:80,reduction:50,reductionPen:50,distance:40,wide:10,widePen:50}),
  {defense:55,reduction:17.5,distance:25,wide:17.5});
assert.equal(mixedDamageMitigation({defense:-10,defensePen:100},{defense:41}).defense,15.5);
assert.throws(()=>mixedDamageMitigation({defense:80},{}),RangeError);
const typed={physical:{scope:'physical',reduction:80,hits:2},magical:{scope:'magical',reduction:20,hits:1}};
const shared={scope:'all',reduction:10,hits:1};
const first=resolveMixedDamageBarrierHit(100,{...typed,all:shared});
assert.deepEqual(first,{damage:90,selected:'all',spent:['all'],after:typed});
const second=resolveMixedDamageBarrierHit(100,first.after);
assert.deepEqual(second,{damage:20,selected:'physical',spent:['physical','magical'],after:{physical:{...typed.physical,hits:1}}});
const third=resolveMixedDamageBarrierHit(100,second.after);
assert.deepEqual(third,{damage:20,selected:'physical',spent:['physical'],after:{}});
assert.equal(resolveMixedDamageBarrierHit(1,typed).selected,'magical','Integer damage ties prefer Magical');
assert.equal(resolveMixedDamageBarrierHit(100,{magical:typed.magical}).damage,80);
assert.deepEqual(resolveMixedDamageBarrierHit(100,{}),{damage:100,selected:null,spent:[],after:{}});
assert.equal(typed.magical.hits,1,'Forecast does not mutate current battle state');
console.log('Independent mixed mitigation, shared barrier priority, typed tie-breaking and charge accounting verified.');
