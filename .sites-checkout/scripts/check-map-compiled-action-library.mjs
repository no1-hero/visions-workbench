import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
const path=process.argv[2]??'docs/map-compiled-action-library.json.gz';
const {schema,entries,distinctActions}=JSON.parse(gunzipSync(await readFile(path)));
assert.equal(schema,1);
assert.equal(distinctActions,3350);
assert.equal(entries.length,distinctActions);
assert.equal(new Set(entries.map(x=>x.id)).size,distinctActions);
const order={blocked:0,partial:1,complete:2};
assert.ok(entries.every((row,i)=>i===0||order[entries[i-1].state]<=order[row.state]),'blocked and partial before complete');
for(const row of entries){
  assert.ok(row.variants.length&&row.variants.every(x=>x.fixtures>0));
  assert.ok(row.variants.every(x=>['payment','targeting','cast','beforeDamage','impact','afterHit','afterAction','sequence'].every(key=>Object.hasOwn(x.phases,key))));
}
const slaughter=entries.find(x=>x.id==='SK_LB_FF7AC_SPRT_B');
assert.equal(slaughter.state,'complete');
assert.ok(slaughter.variants.some(({phases})=>
  phases.beforeDamage.affectedStats.some(s=>s.key==='all-element-res'&&s.amount===-30)&&
  phases.impact.ailments.some(s=>s.ailment.key==='curse')&&
  phases.afterHit.statusLinked.some(s=>s.effect.status==='ct-up-block'&&s.gate==='curse')&&
  phases.afterHit.statusLinked.some(s=>s.effect.key==='spd'&&s.gate==='curse')));
const compressed=entries.find(x=>x.id==='SK_LB_LW_THLA_03');
assert.ok(compressed.variants.some(x=>x.state==='partial'&&
  x.phases.afterHit.chainRetention.some(y=>y.track==='element'&&y.turns===1)&&
  x.phases.afterHit.effectCurves.some(y=>y.input==='debuffs'&&y.base===40&&y.curve.rate===6&&y.curve.breakpoint===5)&&
  x.missingByPhase['before-damage'].some(y=>y.effect==='Magic Damage Taken Up for Wider Attack Area')));
const gale=entries.find(x=>x.id==='SK_LB_F13L_NOEL');
assert.equal(gale.state,'complete');
const mana=entries.find(x=>x.id==='SK_LW_LAN_M_3');
assert.equal(mana.state,'complete');
assert.ok(mana.variants.every(({phases})=>phases.targeting.throughTarget&&
  phases.impact.damage.resourceDrain==='ap'&&phases.impact.damage.attackType===2&&
  phases.impact.damage.modifier===12&&phases.payment.ap===20));
const strength=entries.find(row=>row.id==='SK_FF7_EC_TIFA_C_02B');
assert.equal(strength.state,'complete');
assert.ok(strength.variants.every(v=>[['SK_FF7_TIFA_ATK',61],['SK_FF7_TIFA_M_2',40]].every(([id,n])=>
  v.phases.impact.buffs.some(e=>e.key==='skill-potency-'+id&&e.amount===n&&e.turns===3))));
const shield=entries.find(row=>row.id==='SK_LW_SWD_S_2');
assert.equal(shield.state,'partial');
assert.ok(shield.variants.some(v=>v.phases.afterAction.events.some(e=>e.op==='grant-hp-absorb'&&
  e.recipient==='caster'&&e.amount===50&&e.turns===4&&e.verifyPrior)));
console.log(distinctActions+' stable action records; executable phases and missing riders stay separately grouped.');
