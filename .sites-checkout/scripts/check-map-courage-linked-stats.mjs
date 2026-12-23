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
const {previewMapAction,resolveMapAction,resolvePendingMapCast,effectiveReport}=await import(url(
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
for(const id of ['SK_LW_EC_SLEN_A_01_B','SK_LW_EC_ADLD_A_01_B']){
 const move=compile(id), a=body('a','a',2,2,move), b=body('b','a',2,3);
 const state={units:[a,b],terrain,activeKey:'a',phase:'action',casting:[]};
 const choice={moveId:id,targetKey:'a'};
 assert.equal(move.battle.effectsFullyModeled,false);
 assert.deepEqual(move.battle.effectsPlan.map(s=>[s.op,s.effect?.status,s.effect?.key,s.effect?.amount]),
  [['apply-timed','courage',undefined,undefined],['apply-status-linked','stat','hit',30],['apply-status-linked','stat','crta',30]]);
 const r=resolveMapAction(state,choice);
 assert.ok(r.used,r.error);
 const p=patch(r,'a');
 assert.equal(p.tp,76);
 assert.equal(p.uses[id],1);
 assert.ok(p.status.courage);
 const stat=(status,key)=>effectiveReport({...a,status},state).stats[key]??0;
 for(const key of ['hit','crta']){
  assert.equal(stat(p.status,key)-stat(a.status,key),30);
  assert.equal(stat({...p.status,courage:false},key),stat(a.status,key));
 }
 assert.equal(patch(r,'b'),undefined);
 assert.ok(!resolveMapAction(state,{...choice,targetKey:'b'}).used);
 const previous={source:'Other Courage'};
 const prior={...a,status:{courage:previous}};
 const recast=resolveMapAction({...state,units:[prior,b]},choice);
 assert.ok(recast.used,recast.error);
 const rp=patch(recast,'a');
 assert.equal(rp.tp,76);
 assert.deepEqual(rp.status?.courage??previous,previous);
 assert.equal(stat(rp.status??prior.status,'hit'),stat(a.status,'hit'));
}
console.log('Courage-linked stat pair: both archive variants, 24 TP, self-only, active/consumed, and conservative pre-existing grant edge.');
