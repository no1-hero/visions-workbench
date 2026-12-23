import assert from 'node:assert/strict';
import {applyMapScenarioEffects,readMapScenarioEffects,mapScenarioReport} from '../worker/map-turn-modifiers.js';
const input=readMapScenarioEffects([
 {id:'MISSILE_RES',description:'+80'},{id:'STRIKE_RES',description:'-30'},{id:'HEAL_POWER',description:'+50'},
 {id:'HEAL_POWER',name:'Healing Power',description:'+50 · Source rate 200'},{id:'NULLIFY',name:'Nullify Haste',description:'At battle start'}]);
assert.deepEqual(input.values,{MISSILE_RES:80,STRIKE_RES:-30,HEAL_POWER:50});
assert.equal(input.unsupported.length,2);
const report=mapScenarioReport({stats:{ash:20,abl:40,aar:10},offense:{'Healing Power':5}},input.values);
assert.deepEqual(report.stats,{ash:100,abl:10,aar:10});
assert.equal(report.offense['Healing Power'],55);
const state={phase:'cast',tick:14,units:[{report,x:1,y:2,hp:12,ct:42,ap:10,status:{haste:true}}],rules:{unmodeled:['Nullify Haste']}};
const custom=applyMapScenarioEffects(state,{AOE_RES:30,FIRE_RES:20,HEAL_POWER:-20,UNKNOWN:100});
assert.deepEqual(custom.units[0].report.stats,{ash:20,abl:40,aar:40,efi:20});
assert.equal(custom.units[0].report.offense['Healing Power'],-15);
assert.deepEqual({...custom.units[0],report:undefined},{...state.units[0],report:undefined});
assert.equal(custom.tick,14);
assert.equal(custom.phase,'cast');
assert.deepEqual(custom.rules.unmodeled,['Nullify Haste']);
assert.deepEqual(applyMapScenarioEffects(custom,{}).units[0].report.stats,{ash:20,abl:40,aar:10});
console.log('Scenario overrides replace map layers without altering units, history, or archived restrictions.');
