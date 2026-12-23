import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan,mapCompoundRecovery}=await import(url(bundle+
  '\nexport {tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan,mapCompoundRecovery};'));
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const build=await readFile('worker/build.mjs','utf8');
const paths=build.match(/'\/(map-turn-actions\.v\d+\.js)'/);
const fetchText=async path=>(await worker.fetch(new Request('https://workshop.test/'+path),{})).text();
const hp=url((await fetchText('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,effectiveReport,prepareMapCast,resolvePendingMapCast}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null,r.description,r.id);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));

const body=(key,side,x,y,m,res=0)=>({key,side,x,y,z:0,hp:800,maxHp:800,ct:100,tp:100,maxTp:100,
 ap:40,maxAp:100,status:{},report:{basicStats:{atk:100,mag:100},stats:{fai:97,cdo:res,atk:100,mag:100,mov:3},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const plain=(key,side,x,y,m)=>{const u=body(key,side,x,y,m);return {...u,hp:2500,maxHp:5000,ap:70,maxAp:180,ct:41,
 report:{...u.report,basicStats:{...u.report.basicStats,mag:200},stats:{...u.report.stats,mag:200,atk:75,hp:5000}}};};
function setup(id){
 const m=compile(id),a=plain('a','a',2,2,m),b=plain('b','a',3,2),c=plain('c','a',2,3),e=plain('e','b',3,3),f=plain('f','a',5,2);
 assert.ok(m.battle.effectsPlan?.length,id+' must have an executable source plan');
 return {m,a,b,c,e,f,state:{units:[a,b,c,e,f],terrain,activeKey:'a',phase:'action',casting:[]}};
}
function release(state,m,key){
 const q=prepareMapCast(state,{moveId:m.id,targetKey:key});assert.ok(q.used,q.error);
 const s={...state,phase:'cast',casting:[q.cast],units:state.units.map(u=>({...u,...patch(q,u.key)}))};
 const r=resolvePendingMapCast(s,q.cast);assert.ok(r.used&&!r.fizzle,r.error??r.log.join(' '));return {q,s,r};
}
for(const id of ['SK_FFT_DELT_S_2','SK_FFT_RAMZ_S_2']){
 const {m,a,b,e,state}=setup(id), cmd={moveId:id,targetKey:'b'};
 assert.equal(m.battle.healMagModifier,210);
 const r=resolveMapAction(state,cmd);assert.ok(r.used,r.error);
 assert.deepEqual([patch(r,'a').tp,patch(r,'a').hp,patch(r,'a').uses[id]],[84,2000,1]);
 assert.ok(patch(r,'b').hp>b.hp);
 assert.equal(resolveMapAction(state,{...cmd,targetKey:'a'}).used,false);
 assert.equal(resolveMapAction(state,{...cmd,targetKey:'e'}).used,false);
 for(const hp of [99,100,101]){
  const caster={...a,maxHp:1000,hp}, attempt={...state,units:state.units.map(u=>u.key==='a'?caster:u)};
  const choice=battleActionOptions(attempt).find(x=>x.id===id), tried=resolveMapAction(attempt,cmd);
  if(hp<=100){
   assert.equal(choice.disabled,true);
   assert.match(choice.reason,/^Not enough HP to pay this cost and survive\.$/);
   assert.equal(tried.used,false);assert.deepEqual(tried.changes,[]);
  }else{
   assert.equal(choice.disabled,false);
   assert.equal(tried.used,true,tried.error);
   assert.deepEqual([patch(tried,'a').hp,patch(tried,'a').tp,patch(tried,'a').uses[id]],[1,84,1]);
   assert.ok(patch(tried,'b').hp>b.hp);
  }
 }
 const fractional={...state,units:state.units.map(u=>u.key==='a'?{...a,maxHp:1001,hp:101}:u)};
 assert.match(battleActionOptions(fractional).find(x=>x.id===id).reason,/Fractional/);
}
for(const id of ['SK_LW_GLMS_S_1','SK_LW_SRKN_S_4','SK_LW_SLVE_S_3']){
 const {m,a,b,c,e,f,state}=setup(id), area=id==='SK_LW_GLMS_S_1';
 const {q,s,r}=release(state,m,area?'a':'b');
 assert.equal(patch(q,'a').tp,100-m.battle.tp);assert.equal(patch(q,'a').uses[id],1);
 assert.equal(patch(r,'a')?.tp,undefined);
 assert.ok(patch(r,'b')?.hp>b.hp,id+' heals selected ally');
 assert.equal(patch(r,'f')?.hp,undefined);
 assert.equal(patch(r,'e')?.hp,undefined);
 if(area){
  assert.ok(patch(r,'a')?.hp>a.hp&&patch(r,'c')?.hp>c.hp,'centered at the caster, including own panel');
 }else if(id==='SK_LW_SRKN_S_4'){
  assert.ok(patch(r,'a').hp>a.hp);
  assert.equal(patch(r,'a').ap,103);assert.equal(patch(r,'b').ap,90);
  assert.equal(prepareMapCast(state,{moveId:id,targetKey:'a'}).used,false);
  const moved={...s,units:s.units.map(u=>u.key==='b'?{...u,x:6,y:6}:u)};
  const movedResult=resolvePendingMapCast(moved,q.cast);assert.ok(movedResult.used&&!movedResult.fizzle,movedResult.error);
  assert.equal(patch(movedResult,'b').ap,90);assert.equal(patch(movedResult,'a').ap,103);
 }else assert.equal(patch(r,'a')?.status?.['map-stat:mag']?.delta,80);
}
{
 const {m,a,b,c,e,f,state}=setup('SK_LB_FF04_ROSA_B'),id=m.id;
 const r=resolveMapAction(state,{moveId:id,targetKey:'a'});assert.ok(r.used,r.error);
 assert.equal(patch(r,'a').ap,12,'spent the cost; no self recovery');
 assert.equal(r.outcomes.filter(x=>x.key==='a'&&x.healed>0).length,1);
 for(const u of [b,c]){assert.ok(patch(r,u.key).hp>u.hp);assert.equal(patch(r,u.key).ap,90);}
 assert.equal(patch(r,'f'),undefined);assert.equal(patch(r,'e'),undefined);
}
{
 const {m,a,b,c,e,state}=setup('SK_LW_BELL_M_2'),id=m.id;
 const r=resolveMapAction(state,{moveId:id,targetKey:'b'});assert.ok(r.used,r.error);
 assert.equal(patch(r,'b').hp,4500);assert.equal(patch(r,'b').ap,85);
 assert.equal(patch(r,'b').status['map-quicken'],true);
 assert.equal(patch(r,'a').tp,74);assert.equal(patch(r,'a').hp,undefined);
 assert.equal(patch(r,'a').status?.['map-quicken'],undefined);
 const resisted=resolveMapAction({...state,units:[a,{...b,status:{stop:{turns:30,clock:'ticks'},frostbite:{turns:3,potency:10}}},c,e]},{moveId:id,targetKey:'b'});
 assert.ok(resisted.used,resisted.error);assert.equal(patch(resisted,'b').hp,4500);
 assert.equal(patch(resisted,'b').ap??b.ap,b.ap);assert.equal(patch(resisted,'b').status?.['map-quicken'],undefined);
}
{
 const {m,a,b,e,state}=setup('SK_LW_RAIN_01_S_3'),id=m.id;
 for(const hp of [1500,1501]){
  const r=resolveMapAction({...state,units:[{...a,hp,status:{poison:{turns:2,potency:10},frostbite:{turns:2,potency:10},slow:{turns:2},blind:{turns:2},disable:{turns:2}}},b,e]},{moveId:id,targetKey:'a'});
  if(!r.used&&/Disable/.test(r.error)){
   const clean={...state,units:[{...a,hp,status:{poison:{turns:2,potency:10},frostbite:{turns:2,potency:10},slow:{turns:2},blind:{turns:2}}},b,e]};
   const q=resolveMapAction(clean,{moveId:id,targetKey:'a'});
   assert.ok(q.used,q.error);assert.equal(patch(q,'a').hp,hp+2500);
   assert.equal(patch(q,'a').ct,hp===1500?71:undefined);
   for(const x of ['poison','frostbite','slow','blind'])assert.equal(patch(q,'a').status[x],undefined);
  }else assert.fail(r.error??'Disable should disallow the action');
 }
}
console.log('Compound recovery: seven preserved archive records with verified payments, recipients, healing, cleanse, resource timing and charged behavior.');
{
 const {m,a,b,c,e,f,state}=setup('SK_LW_EC_RSNC_02_C_01B'),id=m.id;
 assert.equal(m.battle.effectsFullyModeled,false,'active barrier replacement remains distinct');
 const r=resolveMapAction(state,{moveId:id,targetKey:'b'});assert.ok(r.used,r.error);
 for(const u of [a,b,c,f]){
  const x=patch(r,u.key);assert.ok(x?.hp>u.hp,u.key);
  const wards=Object.values(x.status).filter(x=>x?.scope==='magical');
  assert.ok(wards.some(x=>x.reduction===50&&x.hits===2),JSON.stringify(x.status));
 }
 assert.equal(patch(r,'e'),undefined);assert.equal(patch(r,'a').tp,66);assert.equal(patch(r,'a').uses[id],1);
 assert.equal(resolveMapAction(state,{moveId:id,targetKey:'e'}).used,false);
 const previous={scope:'magical',reduction:70,hits:1};
 const laneKey=Object.keys(patch(r,'b').status).find(key=>patch(r,'b').status[key]?.scope==='magical');
 const priorState={...state,units:state.units.map(u=>u.key==='b'?{...u,status:{[laneKey]:previous}}:u)};
 const retry=resolveMapAction(priorState,{moveId:id,targetKey:'b'});
 assert.ok(retry.used,retry.error);assert.ok(patch(retry,'b').hp>b.hp);
 assert.deepEqual(patch(retry,'b').status?.[laneKey]??priorState.units[1].status[laneKey],previous);
 assert.equal(patch(retry,'c').status[laneKey].hits,2);
}
{
 const {m,a,b,e,state}=setup('SK_LW_SOLL_S_4'),id=m.id;
 assert.equal(m.battle.effectsFullyModeled,true);
 for(const hp of [1499,1500,1501]){
  const s={...state,units:[{...a,hp,battleHate:5},b,e]};
  const r=resolveMapAction(s,{moveId:id,targetKey:'a'});assert.ok(r.used,r.error);
  const x=patch(r,'a');assert.ok(x.hp>hp);assert.equal(x.ct,hp<=1500?71:undefined);
  assert.equal(x.battleHate,2);assert.equal(x.tp,74);assert.equal(x.uses[id],1);
  assert.equal(patch(r,'b'),undefined);
  assert.equal(resolveMapAction(s,{moveId:id,targetKey:'b'}).used,false);
 }
}
for(const id of ['SK_LW_AMNR_01_S_4','SK_LW_VRRE_M_3']){
 const {m,a,b,e,state}=setup(id),mantle=id==='SK_LW_VRRE_M_3';
 assert.equal(m.battle.effectsFullyModeled,true);
 for(const hp of [2450,2500,2550]){
  const debuffs={'map-stat:atk':{turns:2,delta:-20},'map-stat:def-pen':{turns:2,delta:20}};
  const s={...state,units:[{...a,hp,status:debuffs,battleHate:5},b,e]};
  const cmd={moveId:id,targetKey:'a'}, forecast=previewMapAction(s,cmd);
  const r=resolveMapAction(s,cmd);assert.ok(r.used,r.error);
  const x=patch(r,'a');assert.equal(x.tp,76);assert.equal(x.uses[id],1);
  assert.equal(patch(r,'b'),undefined);
  assert.equal(resolveMapAction(s,{...cmd,targetKey:'b'}).used,false);
  if(hp>2500){
   assert.equal(x.hp,undefined);assert.equal(x.ct,undefined);assert.equal(x.battleHate,undefined);
   assert.equal(x.status,undefined);assert.equal(forecast.targets[0].healed,0);continue;
  }
  assert.equal(x.hp,hp+2500);assert.equal(forecast.targets[0].healed,2500);
  if(mantle){
   assert.equal(x.battleHate,17);assert.equal(x.ct,undefined);
   for(const [k,a] of [['def',40],['crta',50],['aar',25]]){
    assert.deepEqual([x.status['map-stat:'+k]?.delta,x.status['map-stat:'+k]?.turns],[a,3]);
   }
  }else{
   assert.equal(x.battleHate,undefined);assert.equal(x.ct,71);
   assert.equal(x.status['map-stat:atk'],undefined);
   assert.equal(x.status['map-stat:def-pen']?.delta,20);
  }
 }
}
console.log('HP condition, not command lock: payment and no effects above 50%, all packets at 50% or below.');
