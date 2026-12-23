import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const worker=(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
  const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(r.status,200,path);
  return r;
}
const asset=async path=>(await get('/'+path)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const inputs=mod(await asset('calculator-inputs.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {battleActionOptions,resolveMapAction,previewMapAction,effectiveReport}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const turns=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {applyActionResult,finishFacing}=await import(mod((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const find=async unit=>(await(await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;



const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const stats={atk:100,mag:100,brv:50,fai:50,dex:100,luk:100,hit:0,def:0,mnd:0,spd:80,avd:70};
const strike={id:'strike',name:'Strike',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
 attackType:1,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},
 targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
const unit=(key,side,x,y)=>({key,side,x,y,z:0,hp:10000,maxHp:10000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:80,move:3,jump:2,turns:0,status:{},facing:'east',
 report:{stats,basicStats:{luk:100,spd:80,atk:100},moves:[strike]}});
const ally={...unit('a2','a',1,2),status:{'map-stat:hit':{delta:10,turns:6},'map-stat:luk':{delta:15,turns:6}}};
const far=unit('a3','a',5,5),enemy=unit('b1','b',2,2);
const stage=(units,key='a1')=>({terrain,sides:['a','b'],activeKey:key,phase:'action',units,log:[],casting:[],statusTouched:[]});
const source=await find('UN_LW_P_AKST'),id='SK_LW_AKST_M_3B';
const support=source.mapMoves.find(x=>x.id===id);
assert.equal(support.battle.effectsFullyModeled,false);
assert.ok(support.battle.unmodeledEffects.some(x=>x.includes('Damage Reduction')||x.includes('Dmg Reduction')));
const caster={...unit('a1','a',1,1),report:{...source,moves:source.mapMoves}};
const before=stage([caster,ally,far,enemy]);
const action=resolveMapAction(before,{moveId:id,targetKey:'a1'});
assert.ok(action.used,action.error);
const after=applyActionResult(before,action),pick=(state,key)=>state.units.find(x=>x.key===key);
const marked=pick(after,'a2');
const hit='map-boost:hit:BUFF_LW_AKST_M_3_T_AD1', luck='map-boost:luk:BUFF_LW_AKST_M_3_T_AD2';
assert.equal(marked.status[hit].delta,30);
assert.equal(marked.status[luck].delta,25);
assert.equal(marked.status[hit].turns,4);
assert.equal(effectiveReport(marked).stats.hit,40);
assert.equal(effectiveReport(marked).stats.luk,140);
assert.equal(pick(after,'a3').status[hit],undefined);
assert.equal(pick(after,'b1').status[hit],undefined);
const chances=state=>previewMapAction({...state,activeKey:'a2',phase:'action',acted:false},
 {moveId:'strike',targetKey:'b1'}).targets[0]?.hitChance;
assert.ok(chances(after)>chances(before),'Boost affects a later attack’s actual forecast');
let time=after;
for(let i=0;i<4;i++)time=finishFacing({...time,phase:'facing',activeKey:'a2',statusTouched:[]},'east');
const expired=pick(time,'a2');
assert.equal(expired.status[hit],undefined);
assert.equal(expired.status[luck],undefined);
assert.equal(effectiveReport(expired).stats.hit,10);
assert.equal(effectiveReport(expired).stats.luk,115);
console.log('Akstar: +30 Accuracy and +25% Basic Luck Boost stack with ordinary buffs, affect the next attack, and expire separately after four turns.');
const mont=await find('UN_LW_P_MONT_10');
const teaching=mont.mapMoves.find(x=>x.id==='SK_LW_MONT_10_S_4');
assert.equal(teaching.battle.effectsFullyModeled,false);
const leader={...caster,report:{...mont,stats,basicStats:{luk:100,spd:80,atk:100},moves:mont.mapMoves}};
const prior=stage([leader,ally,far,enemy]);
const result=resolveMapAction(prior,{moveId:teaching.id,targetKey:'a1'});
assert.ok(result.used,result.error);
const next=applyActionResult(prior,result);
const ownDamage='map-boost:physical-boost:BUFF_LW_MONT_10_S_4_PB_AD1';
assert.equal(pick(next,'a1').status[ownDamage].delta,20);
assert.equal(pick(next,'a2').status[ownDamage],undefined);
const partyAttack='map-boost:atk:BUFF_LW_MONT_10_S_4_AD3';
assert.equal(pick(next,'a2').status[partyAttack].delta,20);
assert.equal(pick(next,'a3').status[partyAttack],undefined);
assert.equal(pick(next,'b1').status[partyAttack],undefined);
console.log('Mont: verified self-only Physical Damage Boost stays separate from the area ATK Boost.');
const summer=await find('UN_LW_P_AMNR_01');
const playing=summer.mapMoves.find(x=>x.id==='SK_LW_AMNR_01_S_2');
assert.equal(playing.battle.effectsFullyModeled,false);
assert.ok(playing.battle.unmodeledEffects.includes('Aura'));
const swimmer={...caster,report:{...summer,stats,basicStats:{},moves:summer.mapMoves}};
const swimState=stage([swimmer,ally,enemy]);
const swim=resolveMapAction(swimState,{moveId:playing.id,targetKey:'a1'});
assert.ok(swim.used,swim.error);
const swimAfter=applyActionResult(swimState,swim),def='map-boost:def:BUFF_LW_AMNR_01_S_2_1_AD1';
assert.equal(pick(swimAfter,'a1').status[def].delta,25);
assert.equal(pick(swimAfter,'a2').status[def],undefined);
assert.equal(pick(swimAfter,'a1').tp,74);
assert.equal(effectiveReport(pick(swimAfter,'a1')).stats.def,25);
console.log('Amnelis (Summer): Playing in the Sea pays TP and grants its self DEF Boost; the unverified aura remains partial.');

const bothChainBoosts=[
 ['type-chain-res','Type Chain Resistance','BUFF_LW_AMNR_01_S_2_1_AD2'],
 ['element-chain-res','Elemental Chain Resistance','BUFF_LW_AMNR_01_S_2_1_AD3'],
];
const simpleAlly={...ally,status:{'map-stat:type-chain-res':{delta:10,turns:6},
  'map-stat:element-chain-res':{delta:10,turns:6}}};
const swimAgain=stage([swimmer,simpleAlly,far,enemy]);
const appliedSwim=applyActionResult(swimAgain,resolveMapAction(swimAgain,{moveId:playing.id,targetKey:'a1'}));
const boosted=pick(appliedSwim,'a1');
for(const [lane,label,sourceId] of bothChainBoosts){
  assert.equal(boosted.status['map-boost:'+lane+':'+sourceId]?.turns,4);
  assert.equal(boosted.status['map-boost:'+lane+':'+sourceId]?.delta,40);
  assert.equal(effectiveReport(boosted).offense[label],40);
  assert.equal(effectiveReport(pick(appliedSwim,'a2')).offense[label],10,'self-only, does not replace adjacent ally’s ordinary buff');
  assert.equal(effectiveReport(pick(appliedSwim,'b1')).offense[label],undefined);
}
const baseDefender={...unit('a1','a',1,1),status:simpleAlly.status};
const boostedDefender={...baseDefender,status:{...baseDefender.status,...Object.fromEntries(Object.entries(boosted.status).filter(([key])=>key.startsWith('map-boost:')&&key.includes('-chain-res:')))}};
const fireStrike={...strike,element:1};
const attacker={...enemy,report:{...enemy.report,moves:[fireStrike]}};
const damage=(defender,chains={})=>{
 const result=resolveMapAction(stage([{...defender,chains},attacker],'b1'),{moveId:strike.id,targetKey:'a1',hitOutcome:'hit'});
 assert.ok(result.used,result.error);
 return result.outcomes[0].damage;
};
assert.equal(damage(boostedDefender),damage(baseDefender),'does not mitigate unchained damage');
for(const [kind,key] of [['type','asl'],['element','efi']]){
 const chain={[kind]:{key,hits:5}};
 assert.ok(damage(baseDefender,chain)>damage(baseDefender),kind+' chain adds damage');
 assert.ok(damage(boostedDefender,chain)<damage(baseDefender,chain),kind+' chain Boost affects actual damage');
}
let swimTime=appliedSwim;
for(let i=0;i<4;i++)swimTime=finishFacing({...swimTime,phase:'facing',activeKey:'a1',statusTouched:[]},'east');
for(const [lane,,sourceId] of bothChainBoosts)assert.equal(pick(swimTime,'a1').status['map-boost:'+lane+':'+sourceId],undefined);
console.log('Amnelis (Summer): self-only Type and Elemental Chain Resistance Boosts reduce their own active chains and expire after four turns.');
const fryevia=await find('UN_LW_P_FRVA');
const radiance=fryevia.mapMoves.find(x=>x.id==='SK_LW_FRVA_M_3');
assert.ok(radiance);
const bearer={...caster,report:{...fryevia,stats,basicStats:{spd:80},moves:fryevia.mapMoves}};
const group=stage([bearer,simpleAlly,far,enemy]);
const blessing=resolveMapAction(group,{moveId:radiance.id,targetKey:'a1'});
assert.ok(blessing.used,blessing.error);
const blessed=applyActionResult(group,blessing);
for(const [key,label] of bothChainBoosts){
  assert.equal(effectiveReport(pick(blessed,'a1')).offense[label],40);
  assert.equal(effectiveReport(pick(blessed,'a2')).offense[label],50,'ordinary and Boost layers stack');
  assert.equal(effectiveReport(pick(blessed,'a3')).offense[label],undefined);
  assert.equal(effectiveReport(pick(blessed,'b1')).offense[label],undefined);
}
assert.equal(radiance.battle.effectsFullyModeled,false,'separate linked KO rider must not be counted complete');
console.log('Fryevia: four-turn Chain Resistance Boosts affect caster and nearby ally, stack with ordinary resistance, and exclude enemies and out-of-range allies.');
