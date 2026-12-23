import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan}=await import(url(bundle+
  '\nexport {tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan};'));
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const build=await readFile('worker/build.mjs','utf8');
const paths=build.match(/'\/(map-turn-actions\.v\d+\.js)'/);
const fetchText=async path=>(await worker.fetch(new Request('https://workshop.test/'+path),{})).text();
const hp=url((await fetchText('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {previewMapAction,resolveMapAction,effectiveReport,selectPracticeAutoAction}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));

const body=(key,side,x,y,m,res=0)=>({key,side,x,y,z:0,hp:800,maxHp:800,ct:100,tp:100,maxTp:100,
 ap:40,maxAp:100,status:{},report:{basicStats:{atk:100,mag:100},stats:{fai:97,cdo:res,atk:100,mag:100,mov:3},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const id='SK_LW_NIN_S_2', hide=compile(id);
assert.equal(hide.battle.effectsFullyModeled,false);
for(const sibling of ['SK_LW_NIN_S_2_INIT','SK_FFT_MSTD_S_3']){
 const {battle}=compile(sibling);
 assert.equal(battle.effectsPlan?.[0]?.amount,-8);
 assert.equal(battle.effectsFullyModeled,false);
}
const strike={id:'strike',name:'Strike',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
 attackType:1,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},
 targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
const guaranteed={...strike,guaranteedHit:true};
const unit=(key,side,x,y,m,extra={})=>{
 const u=body(key,side,x,y,m);
 return {...u,...extra,report:{...u.report,stats:{...u.report.stats,brv:97,hit:100,dex:100,luk:100,def:0,avd:0}}};
};
const a=unit('a','a',1,2,hide), b=unit('b','b',2,2,strike), n=unit('n','a',3,2);
const state={units:[a,b,n],terrain,activeKey:'a',phase:'action',casting:[]};
const action={moveId:id,targetKey:'a'};
const first=resolveMapAction(state,action);
assert.ok(first.used,first.error);const after={...a,...patch(first,'a')};
assert.equal(patch(first,'a').tp,76); assert.equal(patch(first,'a').uses[id],1);
assert.equal(effectiveReport(after,state).stats.hate,-8);
const repeat=resolveMapAction({...state,units:[after,b,n]},action);
assert.ok(repeat.used,repeat.error);assert.equal(patch(repeat,'a').battleHate,-16);
assert.equal(patch(repeat,'a').tp,52);assert.equal(patch(repeat,'a').uses[id],2);
assert.ok(!resolveMapAction(state,{...action,targetKey:'n'}).used);
const striker={...after,report:{...after.report,moves:[strike]}};
const hit={moveId:'strike',targetKey:'b',hitOutcome:'hit'};
const strikeState={...state,units:[striker,b,n]};
assert.equal(patch(resolveMapAction(strikeState,hit),'a').battleHate,-6);
const triple={...strike,hits:3,hitRate:100/3};
const tripler={...striker,report:{...striker.report,moves:[triple]}};
const tripled=resolveMapAction({...strikeState,units:[tripler,{...b,battleHate:8,status:{barrier:{scope:'all',reduction:50,hits:3}}},n]},hit);
assert.ok(tripled.used,tripled.error);
assert.equal(tripled.outcomes.find(row=>row.hit).hits.length,3,'damage and chain packets remain separate');
assert.equal(patch(tripled,'a').battleHate,-6);
assert.equal(patch(tripled,'b').battleHate,6);
assert.equal(patch(tripled,'b').damageInstancesTaken,1);
assert.equal(patch(tripled,'b').status.barrier.hits,2);
const tripledRaw=resolveMapAction({...strikeState,units:[tripler,b,n]},hit);
assert.ok(tripled.outcomes.find(row=>row.hit).hits.every((n,i)=>Math.abs(n-Math.floor(tripledRaw.outcomes.find(row=>row.hit).hits[i]/2))<=1));

assert.equal(patch(resolveMapAction(strikeState,{...hit,hitOutcome:'miss'}),'a')?.battleHate,undefined);
const almostZero={...striker,battleHate:-1};
assert.equal(patch(resolveMapAction({...strikeState,units:[almostZero,b,n]},hit),'a').battleHate,0);
const autoEnemy={...b,report:{...b.report,moves:[guaranteed]}};
const auto={...state,activeKey:'b',units:[{...after,hp:1},autoEnemy,n]};
assert.equal(selectPracticeAutoAction(auto).choice.targetKey,'n');
const targeted={...after,battleHate:1};
assert.equal(patch(resolveMapAction({...auto,units:[targeted,b,n]},{...hit,targetKey:'a'}),'a').battleHate,0);
console.log('Ninja Hide: additive untimed Hate, exact TP/uses, motion toward zero, miss isolation, and scoped single-target Practice Auto priority pass.');
