import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(statements){return statements.map(()=>({results:[]}));}};
async function get(path,json=true){
  const response=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(response.status,200,path);
  return json?response.json():response.text();
}
const ability=id=>get('/api/v1/abilities/'+id);
const realmscourge=await ability('SK_LW_MONT_10_M_1');
const realmEffect=id=>realmscourge.effects.find(effect=>effect.id==='BUFF_LW_MONT_10_M_1_'+id)?.data;
assert.equal(realmEffect('DN').val11,-25);
assert.equal(realmEffect('LB_HP').val11,40);
assert.deepEqual(['val11','val21','val31','val41','val51'].map(k=>realmEffect('LB_RES')[k]),[5,20,20,20,20]);
assert.equal(realmEffect('LB_MDR'),undefined);
assert.equal(realmEffect('S').val11,40);
const teachings=await ability('SK_LW_MONT_10_S_4');
assert.deepEqual(['scut','ecut','val'].map(k=>teachings.data.barrier[k]),[50,50,4]);
const teachBoost=teachings.effects.find(effect=>effect.id==='BUFF_LW_MONT_10_S_4');
assert.deepEqual([teachBoost.data.id1,teachBoost.data.id2,teachBoost.data.id3,teachBoost.data.id4],
  ['BUFF_LW_MONT_10_S_4_AD1','BUFF_LW_MONT_10_S_4_AD3',undefined,undefined]);
assert.ok(!teachings.effects.some(effect=>effect.id==='BUFF_LW_MONT_10_S_4_2'));
assert.deepEqual(teachings.liveBalance.confirmedEffects.map(({trigger,timing,stat,change,durationTurns})=>
  [trigger,timing,stat,change,durationTurns]),[['on-attack','before-damage','areaAttackRes',-20,4]]);
const lb=await ability('SK_LB_LW_MONT_10_B');
assert.ok(!lb.effectIds.self.includes('BUFF_LB_LW_MONT_03_B_2'));
assert.ok(lb.effectIds.self.includes('BUFF_LB_LW_MONT_03_B_3'));
assert.match(lb.description,/40% of own Max HP at the start of each of the next 3 turns/);
const page=await get('/pages/un-lw-p-mont-10',false);
for(const [slug,wanted,unwanted] of [
  ['realmscourge',/DEF \(−25\)[\s\S]*recovers 40% of own Max HP[\s\S]*Hate \(\+5\)/,/Magic Dmg reduction \(50%\)/i],
  ['teachings-from-the-east',/lowers the attack target’s Area Attack Res by 20 before damage[\s\S]*50% \(4 hits\)/,/HP Absorb|Luck|MAG/],
  ['leonis-will-never-fall',/40% of own Max HP at the start of each of the next 3 turns/,/recovers own HP, and/]
]){
  const row=page.split('id="ability-'+slug+'"')[1]?.split('<h4>Targeting</h4>')[0]||'';
  assert.match(row,wanted,slug);
  assert.doesNotMatch(row,unwanted,slug);
}
console.log('Mont’s confirmed live Realmscourge, Teachings, and enhanced Limit Break match structured records and dossier.');
