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
const {battleActionOptions,resolveMapAction,previewMapAction,prepareMapCast,resolvePendingMapCast}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const turns=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {applyActionResult,finishFacing}=await import(mod((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const find=async unit=>(await(await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;

const frost=await find('UN_LW_P_VRFB');
const silver=frost.mapMoves.find(x=>x.id==='SK_LW_VRFB_M_3B_B');
assert.ok(silver);
assert.equal(silver.battle.effectsFullyModeled,false,'Hate and granted-attack riders are still partial');
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const unit=(key,side,x,y)=>({key,side,x,y,z:0,hp:10000,maxHp:10000,ap:100,maxAp:100,tp:100,maxTp:100,
  ct:100,agi:100,move:3,jump:2,turns:0,status:{},facing:'east',report:{stats:{atk:100,mag:100,brv:50,fai:50,def:0,mnd:0}}});
const caster={...unit('a1','a',1,1),report:{...frost,moves:frost.mapMoves}};
const ally=unit('a2','a',1,2), far=unit('a3','a',4,4), foe=unit('b1','b',2,1);
const stage=(units,key='a1')=>({terrain,sides:['a','b'],activeKey:key,phase:'action',units,log:[],casting:[],statusTouched:[]});
const state=stage([caster,ally,far,foe]);
const action=resolveMapAction(state,{moveId:silver.id,targetKey:'a1'});
assert.ok(action.used,action.error);
const applied=applyActionResult(state,action);
const getUnit=(key,battle=applied)=>battle.units.find(x=>x.key===key);
assert.equal(getUnit('a1').tp,66);
assert.equal(getUnit('a1').uses[silver.id],1);
assert.ok(getUnit('a1').status.courage);
assert.ok(!getUnit('a2').status.courage);
for(const key of ['a1','a2']){
  assert.equal(getUnit(key).status.shell.rate,25);
  assert.equal(getUnit(key).status.shell.turns,4);
  assert.equal(getUnit(key).status['map-stat:element-chain-res'].delta,40);
  assert.equal(getUnit(key).status['map-stat:element-chain-res'].turns,4);
}
for(const key of ['a3','b1']){
  assert.equal(getUnit(key).status.shell,undefined);
  assert.equal(getUnit(key).status['map-stat:element-chain-res'],undefined);
}
const strike=(id,mode,element=0)=>({id,name:id,mode,formulaKnown:true,baseStat:mode==='physical'?'atk':'mag',
  weights:[0,0,0],hits:1,attackType:mode==='physical'?1:5,element,modifier:100,size:'unit',
  battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},targeting:{range:{shape:1,minimum:1,radius:3,height:1}}});
const enemy={...foe,report:{...foe.report,moves:[strike('physical','physical'),strike('magical','magical'),strike('fire','physical',1)]}};
function hit(id,defender){
  const result=resolveMapAction(stage([defender,enemy],'b1'),{moveId:id,targetKey:'a2',hitOutcome:'hit'});
  assert.ok(result.used,result.error);
  return result.outcomes[0].damage;
}
const defended=getUnit('a2');
assert.equal(hit('physical',defended),hit('physical',ally));
assert.equal(hit('magical',ally),100);
assert.equal(hit('magical',defended),75);
const chain=(u)=>({...u,chains:{element:{key:'efi',hits:5}}});
assert.ok(hit('fire',chain(ally))>hit('fire',ally),'fixture really enters a five-link elemental chain');
assert.ok(hit('fire',chain(defended))<hit('fire',chain(ally)),'Element Chain Res must reduce actual chain damage');
let time=applied;
for(let i=0;i<4;i++)time=finishFacing({...time,phase:'facing',activeKey:'a2',statusTouched:[]},'east');
const expired=getUnit('a2',time);
assert.equal(expired.status.shell,undefined);
assert.equal(expired.status['map-stat:element-chain-res'],undefined);
assert.equal(hit('fire',chain(expired)),hit('fire',chain(ally)));
assert.equal(hit('magical',expired),100);
console.log('Silverite Defense: actual hits verify four-turn Shell and Element Chain Res on caster and nearby ally only; both expire. Unverified riders remain partial.');

const healKey='map-post-event:SK_LW_VRFB_M_3_B_EN';
assert.equal(getUnit('a1').status[healKey].turns,null);
assert.equal(getUnit('a2').status[healKey],undefined,'only the caster gets the listener');
function afterHit(battle,hp,damage=true){
  return applyActionResult({...battle,acted:false,activeKey:'b1',phase:'action'},{
    changes:[{key:'a1',patch:{hp}}],used:true,
    outcomes:damage?[{key:'a1',hit:true,damage:getUnit('a1',battle).hp-hp}]:[]
  });
}
assert.equal(getUnit('a1',afterHit(applied,2001)).hp,2001);
assert.equal(getUnit('a1',afterHit(applied,2000,false)).hp,2000,'HP costs do not trigger recovery');
const recovered=afterHit(applied,2000);
assert.equal(getUnit('a1',recovered).hp,9000,'inclusive 20% threshold restores 70% of max HP');
assert.equal(getUnit('a1',recovered).status[healKey],undefined);
assert.equal(getUnit('a1',afterHit(recovered,1500)).hp,1500,'does not trigger a second time');
const cursed={...applied,units:applied.units.map(u=>u.key==='a1'?{...u,status:{...u.status,curse:{turns:2}}}:u)};
assert.equal(getUnit('a1',afterHit(cursed,2000)).hp,2000,'Curse still prevents healing');
console.log('Silverite Defense: one verified damage-triggered self-heal at or below 20%; excluded HP costs, repeated damage, and healing under Curse.');
const estinien=await find('UN_FF14_P_ESTN');
const lance=estinien.mapMoves.find(x=>x.id==='SK_FF14_ESTN_S_2');
assert.equal(lance.battle.effectsFullyModeled,true);
const lancer=stage([{...caster,ap:20,report:{...estinien,moves:estinien.mapMoves}},foe]);
const lanceCast=resolveMapAction(lancer,{moveId:lance.id,targetKey:'a1'});
assert.ok(lanceCast.used,lanceCast.error);
const lanceReady=applyActionResult(lancer,lanceCast);
const lanceProc=afterHit(lanceReady,5000);
assert.equal(getUnit('a1',lanceProc).hp,9000);
assert.equal(getUnit('a1',lanceProc).ap,getUnit('a1',lanceReady).ap+20);
const lanceAgain=afterHit(lanceProc,4000);
assert.equal(getUnit('a1',lanceAgain).hp,4000);
assert.equal(getUnit('a1',lanceAgain).ap,getUnit('a1',lanceProc).ap);
console.log('Estinien Lance Charge: the same inclusive threshold triggers both the 40% HP heal and separate 20 AP child, once each.');
