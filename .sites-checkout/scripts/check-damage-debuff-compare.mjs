import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const {default:w}=await import(url(await readFile('dist/server/index.js','utf8')));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(r){return r.map(()=>({results:[]}))}};
const js=await (await w.fetch(new Request('https://workshop.test/damage-calc.js'),{DB})).text();
const {damageDebuffLanes,damageDebuffComparison,abilityStartingInputs,calculateWorkshopDamage,forecastHitChance}=await import(url(js));
const attacker={stats:{atk:1000,mag:900,dex:200,spd:100,luk:250},basicStats:{atk:400,mag:350,dex:150,spd:60,luk:130},criticalDamage:{effective:25}};
const move={baseStat:'atk',formulaKnown:true,attackType:1,element:2,mode:'physical',size:'area',modifier:200,hits:1,weights:[10,10,0],statuses:[{key:'csl',name:'Silence',rate:30}]};
const hit={dex:200,luck:250,accuracy:10,targetAgi:80,targetLuck:200,evasion:25,crit:10,critEvasion:8,facing:'front',bonus:0};
const model={attacker,move,input:{...abilityStartingInputs(attacker,move),def:50,type:15,element:10,size:12,damageReduction:10,
faith:100,typeLinks:2,elementLinks:2,typeChainRes:40,elementChainRes:40},
kitStats:attacker.stats,activeStats:{},hit,ailmentRes:{csl:20},resistanceLabels:{asl:'Slash Res',eic:'Ice Res',aar:'Area Attack Res'}};
const old=structuredClone(model);
const run=(key,amount=20,mode='points',m=model)=>{
 const lanes=damageDebuffLanes(m),lane=lanes.find(r=>r.id===key);
 assert.ok(lane,key);
 return damageDebuffComparison(m,lane,amount,mode);
};
const row=(r,n)=>r.rows.find(x=>x.name===n);
const atk=run('attacker:atk',39,'basic');
assert.deepEqual(atk.rows[0],{name:'ATK',before:1000,after:844});
assert.equal(row(atk,'Normal damage').before,calculateWorkshopDamage(model.input).total);
assert.ok(row(atk,'Normal damage').after<row(atk,'Normal damage').before);
assert.equal(run('attacker:mag').rows.length,1,'MAG does not influence physical move scaling');
for(const k of ['target:def','target:asl','target:eic','target:aar','target:pdr','target:tcr','target:ecr']){
 const d=row(run(k), 'Normal damage');assert.ok(d.after>d.before,k);
}
assert.ok(row(run('attacker:dex'),'Hit chance').after<=forecastHitChance(hit).value);
assert.ok(row(run('target:avd'),'Hit chance').after>=forecastHitChance(hit).value);
assert.equal(row(run('target:csl'),'Silence chance if it hits').after,30);
assert.equal(run('attacker:atk',101,'basic'),null);
const edit={...model,input:{...model.input,base:50}};
assert.equal(run('attacker:atk',20,'points',edit).rows.length,1,'edited base rejects invented damage projection');
assert.deepEqual(model,old);
console.log('ATK/MAG relevance, source units, edited-base guard, DEF, slash/ice/area DR, chains, hit and ailment forecasts; no state mutation.');
