import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src = await readFile(new URL('../worker/damage-target-effect-rules.js', import.meta.url), 'utf8');
const {resolveDamageTargetEffects: resolve, applyDamageTargetBarrier: apply, normalizeDamageTargetBarrier: normalize} =
  await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));

const all = {barrier:{reduction:40,hits:2}, courage:true,reraise:true,haste:true,protect:true,shell:true};
let out = resolve(all, [{effect:'dispel',timing:'before'}, {effect:'reraise',timing:'after'}]);
assert.deepEqual(out.removed.map(row=>[row.effect,row.timing,row.source]),
  [['haste','before','dispel'],['reraise','after','reraise']]);
assert.equal(out.beforeHit.reraise,true);
assert.equal(out.afterHit.reraise,false);
assert.deepEqual(out.retained.map(row=>row.effect),['barrier','courage','protect','shell']);
assert.deepEqual(out.applied,[]);
assert.equal(all.barrier.hits,2);
out = resolve(all,[{effect:'barrier',timing:'before'}],{damageClass:'physical',hitCount:3});
assert.equal(out.beforeHit.barrier,null);
assert.deepEqual(out.applied,[]);
assert.equal(apply(200,out.beforeHit.barrier,0),200);
out = resolve(all,[{effect:'barrier',timing:'after'}],{damageClass:'physical',hitCount:1});
assert.equal(out.beforeHit.barrier.hits,2);
assert.equal(out.applied[0].hits,1);
assert.equal(out.afterHit.barrier,null);
assert.equal(out.removed[0].timing,'after');
out = resolve(all,[],{damageClass:'magical',hitCount:3});
assert.deepEqual([0,1,2].map(i=>apply(101,out.beforeHit.barrier,i,'magical')),[60,60,101]);
assert.deepEqual(out.consumed,[{effect:'barrier',label:'Barrier',hits:2}]);
assert.equal(out.afterHit.barrier,null);
out = resolve(all,[],{damageClass:'magical',hitCount:1});
assert.equal(out.afterHit.barrier.hits,1);
out = resolve({barrier:{scope:'physical',reduction:100,hits:2}},[{effect:'barrier',timing:'before',scope:'magical'}],
              {damageClass:'physical',hitCount:1});
assert.equal(out.beforeHit.barrier.scope,'physical');
assert.equal(apply(333,out.beforeHit.barrier,0,'physical'),0);
assert.equal(apply(333,out.beforeHit.barrier,0,'magical'),333);
assert.equal(out.afterHit.barrier.hits,1);
const magicBreak={effect:'barrier',timing:'before',scope:'magical'};
const both={...all,barrier:{...all.barrier,scope:'all'}};
out = resolve(both,[magicBreak],{damageClass:'magical',hitCount:1});
assert.equal(out.beforeHit.barrier,null);
assert.equal(out.afterHit.barrier,null);
assert.equal(apply(333,out.afterHit.barrier,0,'physical'),333);
assert.equal(out.afterHit.courage,true);
assert.equal(out.afterHit.reraise,true);
assert.equal(resolve(both,[{...magicBreak,timing:'after'}],{damageClass:'magical',hitCount:1}).beforeHit.barrier.hits,2);
assert.equal(resolve(both,[{...magicBreak,timing:'after'}],{damageClass:'magical',hitCount:1}).afterHit.barrier,null);
assert.equal(resolve(both,[{...magicBreak,scope:'physical'}],{damageClass:'physical',hitCount:1}).afterHit.barrier.hits,1);
out = resolve(all,[{effect:'barrier',timing:'before',conditional:true},{effect:'reraise',timing:'unknown'}]);
assert.equal(out.removed.length,0);
assert.equal(normalize({reduction:80,hits:0}),null);
assert.equal(normalize({reduction:101,hits:1}),null);
console.log('Target effect timings, dispel scope, and per-hit barrier math passed.');

const {formationDamageGrantChoices:grants,combineDamageAttackRules:combine,normalizeCustomDamageAttackEffect:normalizeCustom} =
  await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const party=[{id:'UN_LW_P_RTAL',name:'Lucielle Ovis'},{id:'UN_LW_P_KSHE',name:'Karsha'}];
assert.equal(grants(party,{id:'attacker'},false).length,0);
const available=grants(party,{id:'attacker'},true);
assert.deepEqual(available.map(x=>x.id),['paired-intrepidity','undying-court','twin-blessing']);
out=resolve(all,combine(available[0].rules,available[1].rules,available[2].rules));
assert.equal(out.beforeHit.courage,false);
assert.equal(out.beforeHit.haste,true);
assert.equal(out.afterHit.haste,false);
assert.equal(out.afterHit.reraise,true,'sealing removal must not strip Reraise');
assert.deepEqual(out.sealed.map(x=>[x.effect,x.timing,x.turns]),[['reraise','after',3],['dispel','after',3]]);
assert.equal(normalizeCustom({operation:'crush',effect:'def',timing:'before',amount:110}),null);

const guardRules=[{effect:'dispel',timing:'before'},{effect:'haste',timing:'after'}];
const blocked=resolve({haste:true,dispelGuard:1},guardRules);
assert.equal(blocked.beforeHit.haste,true);
assert.equal(blocked.afterHit.haste,false,'a named removal bypasses generic dispel protection');
assert.equal(blocked.afterHit.dispelGuard,0);
assert.deepEqual(blocked.blocked,[{effect:'dispel',timing:'before',left:0}]);
