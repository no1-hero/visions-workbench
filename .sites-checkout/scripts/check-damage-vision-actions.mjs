import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const moduleOf=async source=>import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const {default:worker}=await moduleOf(await readFile('dist/server/index.js','utf8'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
async function load(params){
  const response=await get('/party-formation?'+new URLSearchParams({view:'damage-inputs',mode:'2',...params}));
  assert.equal(response.status,200);
  return response.json();
}
const unit='UN_DQTC_P_SLIM',card1='VC_LW_THLA_02',card2='VC_LW_EXIA_02';
const reaper='SK_VC_LW_THLA_02_PVA',christmas='SK_VC_LW_EXIA_02_PVA';
const {attacker,attackers}=await load({unit,card1,card2,'p2-unit':'UN_LW_P_MONT'});
assert.ok(attackers[1].moves.every(move=>!move.source),'equipped card does not grant an action to the other slot');
const reaperMove=attacker.moves.find(move=>move.id===reaper),christmasMove=attacker.moves.find(move=>move.id===christmas);
assert.ok(reaperMove,'Triple Reaper is available from equipped main Vision Card');
assert.ok(christmasMove,'Christmas Triple Strike is available from equipped sub Vision Card');
assert.deepEqual([reaperMove.name,reaperMove.mode,reaperMove.attackType,reaperMove.size,reaperMove.hits,reaperMove.modifier,reaperMove.hitRate],
  ['Triple Reaper','magical',1,'area',3,200,23]);
assert.deepEqual(reaperMove.targeting,{range:{shape:1,radius:4,height:1,minimum:0},area:{shape:0,radius:2,height:1},maxTargets:null});
assert.equal(reaperMove.source.slot,'card1');
assert.equal(reaperMove.bypassBarrier,true);
assert.deepEqual([christmasMove.name,christmasMove.mode,christmasMove.attackType,christmasMove.size,christmasMove.hits,christmasMove.modifier,christmasMove.guaranteedHit],
  ['Christmas Triple Strike','magical',5,'unit',1,200,true]);
assert.deepEqual(christmasMove.targeting,{range:{shape:1,radius:5,height:1,minimum:0},area:{shape:0,radius:0,height:0},maxTargets:3});
assert.equal(christmasMove.source.slot,'card2');
const plain=(await load({unit})).attacker;
assert.ok(plain.moves.every(move=>![reaper,christmas].includes(move.id)));
const ineligible=(await load({unit:'UN_LW_P_MONT',card1,card2})).attacker;
assert.ok(ineligible.moves.every(move=>![reaper,christmas].includes(move.id)));
const swapped=(await load({unit,card1:card2,card2:card1})).attacker;
assert.equal(swapped.moves.find(move=>move.id===reaper).modifier,reaperMove.modifier,'subcard scaling does not scale move power');
const html=await (await get('/damage-calculator')).text();
const scriptPath=html.match(/<script type="module" src="(\/damage-calc[^"]+)"/)?.[1];
assert.ok(scriptPath);
const {abilityStartingInputs,calculateWorkshopDamage}=await moduleOf(await (await get(scriptPath)).text());
for(const move of [reaperMove,christmasMove]){
  const inputs=abilityStartingInputs(attacker,move);
  assert.ok(inputs.base>0);
  assert.ok(inputs.modifier>=move.modifier);
  assert.equal(inputs.targetDef,'mnd');
  assert.equal(calculateWorkshopDamage(inputs).hits.length,move.hits);
}
console.log('Equipped Vision Card attacks honor wearer eligibility, max power, targeting, hit lanes, and both slots.');
