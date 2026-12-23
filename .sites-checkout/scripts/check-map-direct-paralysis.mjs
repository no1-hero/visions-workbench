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
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast,mapPendingCastFootprint}=await import(url(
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
 ap:40,maxAp:100,status:{},report:{stats:{fai:97,cpa:res},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const ids=[['SK_LW_ASS_S_2',14,1],['SK_LW_ARC_S_4',21,2]];
for(const [id,tp,count] of ids){
 const m=compile(id),status=m.battle.manualStatus;
 assert.equal(m.battle.effectsFullyModeled,false,id);
 assert.deepEqual(status,{key:'paralysis',name:'Paralysis',turns:3,potency:80});
 m.statuses=[{id:m.record.effectIds.target[0],name:'Paralysis',key:'cpa',rate:25,turns:3}];
 const a=body('a','a',1,2,m),b=body('b','b',3,2),c=body('c','a',3,3);
 const state={units:[a,b,c],terrain,activeKey:'a',phase:'action',casting:[]};
 const action={moveId:id,targetKey:'b',statusOutcomes:{b:'landed',c:'resisted'}};
 const preview=previewMapAction(state,action);
 assert.equal(preview.targets.length,count);
 assert.equal(preview.targets.find(x=>x.key==='b').manualStatus.chance,48);
 const result=resolveMapAction(state,action);
 assert.ok(result.used,result.error);
 assert.deepEqual(patch(result,'b').status.paralysis,{turns:3,source:m.name,potency:80});
 assert.equal(patch(result,'a').tp,100-tp);
 assert.equal(patch(result,'a').uses[id],1);
 assert.equal(patch(result,'c')?.status?.paralysis,undefined);
 const immune=body('b','b',3,2,undefined,100);
 assert.equal(previewMapAction({...state,units:[a,immune,c]},action).targets.find(x=>x.key==='b').manualStatus.chance,0);
}
console.log('Bind / Paralyzing Trap: infliction, resistance, target geometry, 80 potency, three-turn status and payment verified; turn restrictions deliberately partial.');
