import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const started=performance.now(),base='https://workshop.test';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(url(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const asset=async p=>{const r=await w.fetch(new Request(base+'/'+p),{DB});assert(r.ok,p);return r.text()};
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const commons=url(await asset('calculator-inputs.js'));
const healing=url((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const build=await readFile('worker/build.mjs','utf8');
const {resolveMapAction,previewMapAction,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {abilityStartingInputs,archivedDefenses,calculateWorkshopDamage,forecastTargetEffectInput}=await import(calc);
const find=async unit=>JSON.parse(await asset('party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'}))).attacker;
const [auron,noctis,tifa,adelard,def]=await Promise.all(['UN_FF10_P_ARON','UN_FF15_P_NCTS','UN_FF7_P_TIFA','UN_LW_P_ADLD_01','UN_F13L_P_NOEL'].map(find));
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const unit=(r,key,x)=>({key,side:key,x,y:2,z:0,hp:100000,maxHp:100000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:80,move:3,jump:2,facing:'east',status:{},report:{...r,moves:r.mapMoves}});
const target={...def,stats:{hp:100000,def:0,mnd:0,dex:0,spd:50,luk:0,fai:97},offense:{}};
for(const [report,id,count,rate] of [[auron,'SK_FF10_ARON_M_2',2,41],[noctis,'SK_FF15_NCTS_S_3',3,23],[tifa,'SK_FF7_TIFA_M_1',4,15],[adelard,'SK_LW_EC_ADLD_C_01B',4,15]]){
 const move=report.mapMoves.find(x=>x.id===id);
 assert(move,id);assert.equal(move.hits,count);assert.equal(move.hitRate,rate);
 const a=unit(report,'a',1),b=unit(target,'b',2);
 const state={terrain,units:[a,b],activeKey:'a',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]};
 const cmd={moveId:id,targetKey:'b',targetKeys:['b'],tile:{x:2,y:2},hitOutcome:'hit',statusOutcomes:{b:'resisted'}};
  const matching=move.mode, opposing=matching==='physical'?'magical':'physical';
 for(const [scope,representation] of [[matching,'single'],[opposing,'single'],[matching,'lanes'],['all','single']]){
 const protects=scope!==opposing;
 const shield={reduction:50,hits:2,scope};
 const battle={...state,units:[a,{...b,status:representation==='lanes'?{barriers:{[scope]:shield}}:{barrier:shield}}]};
 const guarded=previewMapAction(battle,cmd).targets.find(x=>x.key==='b');
 const hit=resolveMapAction(battle,cmd);
 assert(hit.used,hit.error);
 const landed=hit.outcomes.find(x=>x.key==='b'&&x.damage>0);
 const effective=effectiveReport(a,state);
 const input=abilityStartingInputs(effective,move,{...target,id:'formation:b',tiers:[target.stats]},{roleDefaults:false});
 const plain={...input,...archivedDefenses(target.stats,{type:input.targetType,def:input.targetDef,element:input.targetElement,size:input.targetSize})};
 const barrier={...plain,targetBarrier:true,barrierRate:50,barrierHits:2,barrierScope:scope};
 const result=calculateWorkshopDamage({...barrier,targetEffects:forecastTargetEffectInput(barrier,move)});
 const unguarded=calculateWorkshopDamage(plain);
 const packets=result.hits.map(x=>x.beforeCap);
 assert.deepEqual(guarded.calculation?.beforeCap??landed?.calculation?.beforeCap,packets);
 assert.equal(result.total,guarded.damage);
 assert.equal(result.total,landed.damage);
 for(let i=0;i<count;i++){
 const bare=unguarded.hits[i].damage;
 if(protects&&i<2)assert(packets[i]<bare);else assert.equal(packets[i],bare);
 }
 const updated=hit.changes.find(x=>x.key==='b')?.patch?.status;
 const remaining=updated===undefined?2:updated.barrier?.hits??updated.barriers?.[scope]?.hits??0;
  assert.equal(remaining,protects?0:2);
 if(protects){
  const miss=resolveMapAction(battle,{...cmd,hitOutcome:'miss',hitOutcomes:{b:'miss'}});
  if(move.guaranteedHit){
   assert(!miss.used);
   assert.match(miss.error,/Guaranteed Hit cannot be declared a miss/);
  }else{
   assert(miss.used,miss.error);
   const missed=miss.outcomes.find(x=>x.key==='b');
   assert.equal(missed?.damage??0,0);
   const missedStatus=miss.changes.find(x=>x.key==='b')?.patch?.status;
   assert.equal(missedStatus?.barrier?.hits??missedStatus?.barriers?.[scope]?.hits??2,2);
  }
 }
 if(count===3&&protects)assert.deepEqual(packets,[328,459,1182]);
 console.log(JSON.stringify({unit:report.name,move:move.name,scope,unguarded:unguarded.total,packets,total:result.total,remaining}));
 }
 const forecast=previewMapAction(state,cmd);
 const preview=forecast.targets.find(x=>x.key==='b');
 assert(preview?.damage,forecast.error??JSON.stringify(preview));
 const actual=resolveMapAction(state,cmd);
 assert(actual.used,actual.error);
 const effective=effectiveReport(a,state); console.log(JSON.stringify({rawSpd:report.stats.spd,mapSpd:effective.stats.spd,rawAtk:report.stats.atk,mapAtk:effective.stats.atk,rawDex:report.stats.dex,mapDex:effective.stats.dex,rawLuck:report.stats.luk,mapLuck:effective.stats.luk})); const input=abilityStartingInputs(effective,move,{...target,id:'formation:b',tiers:[target.stats]},{roleDefaults:false});
 const res=calculateWorkshopDamage({...input,...archivedDefenses(target.stats,{type:input.targetType,def:input.targetDef,element:input.targetElement,size:input.targetSize})});
 assert.equal(res.hits.length,count);
 const landed=actual.outcomes.find(x=>x.key==='b'&&x.damage>0);
 console.log(JSON.stringify({move:move.name,id,rate,calc:res.total,packets:res.hits.map(x=>x.damage??x.result??x.beforeCap),map:preview.damage,landed:landed?.damage,mapPackets:preview.calculation?.beforeCap??landed?.calculation?.beforeCap}));
 assert.equal(preview.damage,landed?.damage);
 assert.equal(preview.damage,res.total);
 assert.deepEqual(preview.calculation?.beforeCap??landed?.calculation?.beforeCap,res.hits.map(x=>x.beforeCap));
}
console.log('seconds '+((performance.now()-started)/1000).toFixed(2));



