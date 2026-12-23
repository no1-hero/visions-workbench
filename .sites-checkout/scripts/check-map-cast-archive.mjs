import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const {default:worker}=await import(data(await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8')));
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const moves=async unit=>{
 const response=await worker.fetch(new Request('https://workshop.test/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'})),{DB});
 assert.equal(response.status,200);
 return (await response.json()).attacker.mapMoves;
};
const [tidus,yuna,mediena,gilgamesh]=await Promise.all(
 ['UN_FF10_P_TIDU','UN_FF10_P_YUNA','UN_LW_P_MDNA','UN_LW_P_GLMS'].map(moves));
for(const [rows,name] of [[tidus,'Hastega'],[gilgamesh,'Self-Haste']]){
 const move=rows.find(row=>row.name===name);
 assert.equal(move.battle.cast,'pending');
 assert.equal(move.battle.castSpeed,360);
 assert.equal(move.battle.kind,'buff');
 assert.deepEqual(move.battle.effects,[{status:'haste',turns:3,probability:100}]);
 assert.equal(move.battle.unsupported,undefined);
}
const cheer=tidus.find(row=>row.name==='Cheer');
assert.equal(cheer.battle.kind,'buff');
assert.equal(cheer.battle.effectsFullyModeled,true);
assert.deepEqual(cheer.battle.effects.map(({key,percent})=>[key,percent]),[['atk',true],['def',false]]);
const yerma=await moves('UN_LW_P_YERM');
const rebellious=yerma.find(row=>row.name==='Rebellious Spirit');
assert.equal(rebellious.battle.kind,'buff');
assert.equal(rebellious.battle.effectsFullyModeled,false,'unmodeled riders are not hidden');
assert.ok(rebellious.battle.unmodeledEffects.includes('Barrier'),'Spikes remains unresolved');
assert.deepEqual(rebellious.battle.effects.filter(row=>row.status==='stat').map(({key,amount})=>[key,amount]),
 [['def',40],['avd',-15],['atk',70],['crt',30],['def-pen',40]]);
assert.ok(rebellious.battle.effects.some(row=>row.status==='map-ap-auto-restore'&&row.rate===10&&row.turns===4));
const curaga=yuna.find(row=>row.name==='Curaga');
assert.deepEqual([curaga.battle.castSpeed,curaga.battle.kind,curaga.battle.healMagModifier],[320,'heal',210]);
assert.equal(curaga.battle.unsupported,undefined);
const holy=yuna.find(row=>row.name==='Enhanced Holy');
assert.equal(holy.battle.castSpeed,200);
assert.equal(holy.battle.kind,'damage');
assert.equal(holy.battle.unsupported,undefined);
assert.ok(mediena.filter(row=>row.battle.castSpeed>0&&row.battle.kind==='damage'&&!row.battle.unsupported).length>=5);
console.log('Real delayed commands: Tidus Hastega, Gilgamesh Self-Haste, Yuna Enhanced Holy and Mediena’s Black Magic.');
