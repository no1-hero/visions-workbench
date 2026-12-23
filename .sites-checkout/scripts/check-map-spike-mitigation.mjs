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
const {previewMapAction,resolveMapAction,effectiveReport}=await import(url(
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
const turnCalc=url((await fetchText('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const turnAsset=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const {createTurnState,finishFacing}=await import(url((await fetchText(turnAsset)).replace("'./turn-calculator.js'",JSON.stringify(turnCalc))));
const ids=[
 ['SK_F13L_EC_SNOW_C_01B','physical',50,60,4,null],
 ['SK_LW_BELL_S_2','all',50,40,4,null],
 ['SK_LW_THLA_03_S_2','physical',50,40,null,4],
 ['SK_LW_VOLK_01_S_4','physical',70,40,4,null],
 ['SK_VKPF_ARUZ_M_3','physical',50,40,4,null],
 ['SK_VKPF_FREY_S_2','all',50,40,4,null]
];
const strike={id:'strike',name:'Strike',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
 attackType:1,elements:[0],element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},
 targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
const unit=(key,side,x,y,m)=>{
 const u=body(key,side,x,y,m);
 return {...u,report:{...u.report,stats:{...u.report.stats,brv:97,hit:100,dex:100,luk:100,def:0,mnd:0,avd:0}}};
};
for(const [id,scope,reduction,returnRate,hits,turns] of ids){
 const m=compile(id), a=unit('a','a',2,2,m), b=unit('b','a',3,2), e=unit('e','b',2,3,strike);
 const state={units:[a,b,e],terrain,activeKey:'a',phase:'action',casting:[]};
 assert.equal(m.battle.effectsFullyModeled,false,id);
 const grant=m.battle.effectsPlan.find(step=>step.op==='grant-spikes');
 assert.equal(grant?.scope,scope,id);assert.equal(grant.reduction,reduction,id);
 assert.equal(grant.returnRate,returnRate,id);assert.equal(grant.hits??null,hits,id);assert.equal(grant.turns??null,turns,id);
 const command={moveId:id,targetKey:'a'};
 const result=resolveMapAction(state,command);
 assert.ok(result.used,result.error??id);
 const caster=patch(result,'a'), shielded={...a,...caster};
 assert.equal(caster.tp,100-m.battle.tp);assert.equal(caster.uses[id],1);
 assert.equal(shielded.status['map-spikes'].scope,scope);
 assert.equal(shielded.status.barrier,undefined);
 assert.equal(patch(result,'b')?.status?.['map-spikes'],undefined);
 assert.ok(!resolveMapAction(state,{...command,targetKey:'e'}).used);
 const hit={moveId:strike.id,targetKey:'a',hitOutcome:'hit'};
 const test={...state,activeKey:'e',units:[e,shielded,b]};
 const raw=resolveMapAction({...test,units:[e,{...shielded,status:{...shielded.status,'map-spikes':undefined}},b]},hit), defended=resolveMapAction(test,hit);
 assert.ok(raw.used&&defended.used,raw.error??defended.error);
 const total=raw.outcomes.find(x=>x.hit).damage;
 assert.equal(defended.outcomes.find(x=>x.hit).damage,Math.floor(total*(100-reduction)/100),id);
 const status=patch(defended,'a')?.status?.['map-spikes'];
 assert.equal(status?.hits??null,hits?hits-1:null);
 assert.equal(patch(defended,'e')?.hp,e.hp-Math.floor(total*returnRate/100),'return uses incoming damage before Spike mitigation');
 const knocked=resolveMapAction({...test,units:[e,{...shielded,hp:1},b]},hit);
 assert.ok(knocked.used,knocked.error);
 assert.equal(patch(knocked,'a').hp,0);
 assert.equal(patch(knocked,'e').hp,e.hp-Math.floor(total*returnRate/100),'defender KO does not stop Spikes');

 const triple={...strike,hits:3,hitRate:100/3};
 const source={...e,report:{...e.report,moves:[triple]}};
 const three=resolveMapAction({...test,units:[source,shielded,b]},hit);
 const threeRaw=resolveMapAction({...test,units:[source,{...shielded,status:{...shielded.status,'map-spikes':undefined}},b]},hit);
 assert.ok(three.used&&threeRaw.used,three.error??threeRaw.error);
 assert.equal(patch(three,'a')?.status?.['map-spikes']?.hits??null,hits?hits-1:null);
 assert.equal(patch(three,'e')?.hp,e.hp-Math.floor(threeRaw.outcomes.find(x=>x.hit).damage*returnRate/100));
 if(turns){
  const seed=createTurnState({terrain,units:[shielded,e].map(u=>({...u,agi:10,move:3,jump:2,facing:'east'}))});
  const ticker=duration=>finishFacing({...seed,phase:'facing',activeKey:'a',units:seed.units.map(u=>
    u.key==='a'?{...u,status:{...u.status,'map-spikes':{...shielded.status['map-spikes'],turns:duration}}}:u)},'east');
  assert.equal(ticker(4).units[0].status['map-spikes'].turns,3);
  assert.equal(ticker(1).units[0].status['map-spikes'],undefined);
 }

 const miss=resolveMapAction(test,{...hit,hitOutcome:'miss'});
 assert.ok(miss.used,miss.error);assert.equal(patch(miss,'a')?.status?.['map-spikes'],undefined);
 const overlap={...shielded,status:{...shielded.status,barrier:{scope:'all',reduction:30,hits:3}}};
 assert.ok(!resolveMapAction({...test,units:[e,overlap,b]},hit).used,'unverified stacking held');
 if(hits){
  const last={...shielded,status:{...shielded.status,'map-spikes':{...shielded.status['map-spikes'],hits:1}}};
  assert.equal(patch(resolveMapAction({...test,units:[e,last,b]},hit),'a').status['map-spikes'],undefined);
 }
 if(scope==='physical'){
  const mag={...strike,mode:'magical',baseStat:'mag',attackType:5};
  const magicAttacker={...e,report:{...e.report,moves:[mag]}};
  const noMatch=resolveMapAction({...test,units:[magicAttacker,shielded,b]},hit);
  assert.ok(noMatch.used,noMatch.error);assert.equal(patch(noMatch,'a')?.status?.['map-spikes'],undefined);
 }
}
// Hero confirmed the two grants can coexist. Applying the second one
// spends its ordinary cost without clearing or consuming the first.
{
 const m=compile('SK_VKPF_ARUZ_M_3'),barrier=compile('SK_LB_LW_ELDE_C');
 const a=unit('a','a',2,2,m),enemy=unit('e','b',2,3,strike);
 const state={units:[a,enemy],terrain,activeKey:'a',phase:'action',casting:[]};
 const trying=(actor,move)=>resolveMapAction({...state,units:[{...actor,report:{...actor.report,moves:[move]}},enemy]},
   {targetKey:'a',moveId:move.id});
 const firstShield={scope:'physical',capacity:5000};
 const grantedSpikes=trying({...a,status:{barrier:firstShield}},m);
 assert.ok(grantedSpikes.used,grantedSpikes.error);
 assert.equal(patch(grantedSpikes,'a').tp,100-m.battle.tp);
 assert.deepEqual(patch(grantedSpikes,'a').status.barrier,firstShield);
 assert.equal(patch(grantedSpikes,'a').status['map-spikes'].hits,4);
 const firstSpikes={scope:'physical',hits:4,reduction:50,returnRate:40};
 const grantedBarrier=trying({...a,status:{'map-spikes':firstSpikes}},barrier);
 assert.ok(grantedBarrier.used,grantedBarrier.error);
 assert.equal(patch(grantedBarrier,'a').status.barrier.hits,3);
 assert.deepEqual(patch(grantedBarrier,'a').status['map-spikes'],firstSpikes);
 const hit={moveId:strike.id,targetKey:'a',hitOutcome:'hit'};
 const blocked=resolveMapAction({...state,activeKey:'e',units:[enemy,{...a,...patch(grantedBarrier,'a')}]},hit);
 assert.equal(blocked.used,false);
 assert.deepEqual(blocked.changes,[]);
 const magBarrier={scope:'magical',reduction:50,hits:3};
 const split=resolveMapAction({...state,activeKey:'e',units:[enemy,{...a,status:{'map-spikes':firstSpikes,barrier:magBarrier}}]},hit);
 assert.ok(split.used,split.error);
 assert.deepEqual(patch(split,'a').status.barrier,magBarrier);
 assert.equal(patch(split,'a').status['map-spikes'].hits,3);
}
console.log('Coexistence: both grant orders work, only matching overlap is held, and a nonmatching barrier keeps its charges.');
console.log('Direct Spike grants: caster scope, separate state, ordinary mitigation, charge use, miss and type mismatch, and verified incoming-basis return and uncertain overlap held.');
