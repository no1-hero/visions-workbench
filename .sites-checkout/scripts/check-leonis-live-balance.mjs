import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const db={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(statements){return statements.map(()=>({results:[]}));}};
async function get(path,json=true){
  const response=await worker.fetch(new Request('https://workshop.test'+path),{DB:db});
  assert.equal(response.status,200,path);
  return json?response.json():response.text();
}
for(const id of ['SK_LW_STRN_10_M_2','SK_LW_STRN_10_EN_A_01']){
  const skill=await get('/api/v1/abilities/'+id);
  assert.equal(skill.data.hit,30);
  assert.equal(skill.liveBalance.date,'2026-12-08');
  assert.match(skill.description,/\+30 Accuracy/);
  assert.equal(skill.data.combo_num,2);
}
const support=await get('/api/v1/abilities/SK_LW_STRN_10_P_2');
assert.equal(support.data.barrier.val,4);
assert.equal(support.data.barrier.scut,50);
const passive=support.effects.find(row=>row.id==='BUFF_LW_STRN_10_P_2').data;
assert.deepEqual([passive.val11,passive.val21,passive.val31,passive.val41,passive.val51,passive.val61,passive.val71],[20,25,12,12,12,20,20]);
for(const id of ['SK_LB_LW_STRN_10','SK_LB_LW_STRN_10_B']){
  const lb=await get('/api/v1/abilities/'+id);
  assert.equal(lb.data.hit,100);
  const dispel=lb.effects.find(row=>row.id==='BUFF_LB_LW_STRN_10_T1').data;
  assert.equal(dispel.type1,142);
  assert.equal(dispel.type2,undefined);
  assert.equal(dispel.type3,undefined);
  assert.equal(lb.effects.find(row=>row.id==='BUFF_LB_LW_STRN_10_S2').data.val11,1);
}
const shokuzai=await get('/api/v1/abilities/SK_LW_STRN_10_EN_A_01');
assert.equal(shokuzai.effects.find(row=>row.id==='BUFF_LW_STRN_10_EN_A_01_S').data.val11,40);
const kurobara=await get('/api/v1/abilities/SK_LW_STRN_10_S_4');
assert.equal(kurobara.effects.find(row=>row.id==='BUFF_LW_STRN_10_S_4_MDUP').data.val11,20);
const revival=await get('/api/v1/abilities/SK_LW_STRN_10_S_4_KO');
assert.deepEqual(revival.effectIds.target,['BUFF_LW_STRN_10_S_4_KO_HP']);
assert.equal(revival.effects.find(row=>row.id==='BUFF_LW_STRN_10_S_4_KO_HP').data.val11,70);
const sternePage=await get('/pages/un-lw-p-strn-10',false);
assert.doesNotMatch(sternePage,/\+50 Accuracy/);
for(const name of ['Musō','Shokuzai']){
  assert.match(sternePage,new RegExp('Western Art: '+name+'[\\s\\S]{0,3500}\\+30 Accuracy'));
}
console.log('Sterne balance changes verified in structured records and Workshop dossier.');
