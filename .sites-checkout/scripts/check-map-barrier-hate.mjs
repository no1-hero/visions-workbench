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
const cases=[
 ['SK_LW_VRSB_S_2',25,-5,'self',{scope:'all',capacity:5000}],
 ['SK_LB_LW_ELDE_C',43,6,'self',{scope:'all',hits:3,reduction:50}],
 ['SK_LW_EC_SCR_A_02',42,-6,'ally',{scope:'physical',hits:3,reduction:50}]
];
const strike={id:'strike',name:'Strike',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
 attackType:1,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},
 targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
for(const [id,cost,amount,scope,expected] of cases){
 const m=compile(id),a=body('a','a',2,2,m),b=body('b','a',3,2),e=body('e','b',2,3);
 const state={units:[a,b,e],terrain,activeKey:'a',phase:'action',casting:[]};
 assert.equal(m.battle.effectsFullyModeled,false,id);
 const grant=m.battle.effectsPlan.find(x=>x.op==='grant-barrier');
 for(const [k,v] of Object.entries(expected))assert.equal(grant?.[k],v,id);
 const result=resolveMapAction(state,{moveId:id,targetKey:scope==='self'?'a':'b'});
 assert.ok(result.used,result.error);
 const caster=patch(result,'a'),recipient=patch(result,scope==='self'?'a':'b');
 assert.equal(caster.tp,100-cost);assert.equal(caster.uses[id],1);assert.equal(caster.battleHate,amount);
 assert.ok(!patch(result,'e'));
 const subject=scope==='self'?a:b;
 const target={...subject,...recipient};
 assert.ok(target.status);
 const status=Object.values(target.status).find(x=>x?.scope===expected.scope);
 assert.ok(status,JSON.stringify(target.status));
 for(const [k,v] of Object.entries(expected))assert.equal(status[k],v,id);
 if(id==='SK_LB_LW_ELDE_C'){
  assert.ok(target.status.courage);
  const aar=effectiveReport(target,state).stats.uar;
  assert.ok(aar>0);
 }
 if(scope==='ally'){
  assert.equal(recipient.battleHate,undefined);
  assert.ok(!Object.values(caster.status??{}).some(x=>x?.scope));
  assert.ok(recipient.status['map-immunity:cch']||recipient.status['map-immunity:charm']);
  assert.ok(recipient.status['map-immunity:frz']);
 }
 const attacker={...e,report:{...e.report,moves:[strike],stats:{...e.report.stats,brv:97,hit:100,dex:100,luk:100}}};
 const defender={...target,report:{...target.report,stats:{...target.report.stats,def:0,avd:0,dex:100,luk:100,brv:97}}};
 const cmd={moveId:strike.id,targetKey:defender.key,hitOutcome:'hit'};
 const defenseState={...state,activeKey:'e',units:[attacker,defender]};
 const baseline=resolveMapAction({...defenseState,units:[attacker,{...defender,status:{...defender.status,barrier:undefined}}]},cmd);
 const defended=resolveMapAction(defenseState,cmd);
 assert.ok(baseline.used&&defended.used,baseline.error??defended.error);
 const raw=baseline.outcomes.find(x=>x.hit).damage, damage=defended.outcomes.find(x=>x.hit).damage;
 if(expected.capacity){
  assert.equal(damage,0);
  assert.equal(patch(defended,defender.key).status.barrier.capacity,expected.capacity-raw);
 }else{
  assert.ok(Math.abs(raw/2-damage)<1);
  assert.equal(patch(defended,defender.key).status.barrier.hits,expected.hits-1);
 }
 assert.ok(!resolveMapAction(state,{moveId:id,targetKey:'e'}).used);
 assert.ok(!resolveMapAction(state,{moveId:id,targetKey:scope==='self'?'b':'a'}).used);
}
console.log('Barrier and Hate: caster/ally separation, rank-max shields and other grants, resource/use payment and illegal targets passed.');
