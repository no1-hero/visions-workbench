import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {mapBattleAbilityMeta,mapBattleStatBuff,tableData}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {mapBattleAbilityMeta,mapBattleStatBuff,tableData};').toString('base64'));
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const modeled=record=>mapBattleStatBuff(record,record.data,effects,mapBattleAbilityMeta(record.data,'buff'));
const base=skills.SK_LW_FINA_01_M_2;
const upgraded=skills.SK_LW_FINA_01_M_2B;
const baseModel=modeled(base);
const upgradeModel=modeled(upgraded);
assert.equal(baseModel.effectsFullyModeled,true);
assert.equal(upgradeModel.effectsFullyModeled,false);
assert.deepEqual(upgradeModel.unmodeledEffects,['conditional Stop infliction bonus']);
assert.deepEqual([upgradeModel.kind,upgradeModel.targetSide,upgradeModel.casterArea],['buff','ally',true]);
assert.equal(upgradeModel.effects.filter(effect=>effect.status!=='courage').every(effect=>effect.turns===4&&effect.probability===100),true);
const summary=effect=>[effect.key??effect.status,effect.amount??effect.rate,effect.recipient??'affected'];
assert.deepEqual(upgradeModel.effects.map(summary),[
  ['spr-pen',20,'caster'],['courage',undefined,'caster'],['protect',25,'caster'],['mag',40,'affected'],['mnd',20,'affected'],
  ['esh',20,'affected'],['eda',20,'affected'],
]);
assert.equal(upgradeModel.effects.find(effect=>effect.key==='mag').percent,true);
assert.deepEqual(upgradeModel.effects.find(effect=>effect.status==='courage'),{status:'courage',turns:null,probability:100,recipient:'caster'});
const serpent=modeled(skills.SK_LW_EC_FINA_01_A_01);
assert.equal(serpent.effectsFullyModeled,true);
assert.deepEqual(serpent.effects,[
  {status:'reraise',rate:20,turns:null,probability:100,oncePerBattle:true},
  {status:'stat',key:'aar',amount:40,percent:false,turns:3,minHpPercent:70,probability:100,name:'Area Attack Res'},
]);
assert.equal(modeled({...upgraded,id:'UNRELATED_BUFF'}),null);
assert.equal(modeled({...upgraded,data:{...upgraded.data,strength:[{exc:'UNVERIFIED_MODIFIER'}]}}),null);
console.log('Enfer Wall: proper caster/party eligibility, exact archive values and duration, and explicit omitted effects.');
