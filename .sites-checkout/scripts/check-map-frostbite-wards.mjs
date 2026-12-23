import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const {default:worker}=await import(url(await readFile('dist/server/index.js','utf8')));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test/'+path),{DB});
const asset=async path=>(await get(path)).text();
const build=await readFile('worker/build.mjs','utf8');
const assets=stem=>build.match(new RegExp("'/("+stem+"\\.v[0-9]+\\.js)'"))[1];
const input=url(await asset('calculator-inputs.js'));
const dep=(src,name,value)=>src.replace("'./"+name+"'",JSON.stringify(value));
const healing=url(dep(await asset('battle-calculators.js'),'calculator-inputs.js',input));
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const {previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast,battleActionOptions}=await import(url(dep(dep(await asset(assets('map-turn-actions')),'battle-calculators.js',healing),'damage-calc.map-parity-v4.js',calc)));
const turn=url(dep(await asset('turn-calculator.js'),'calculator-inputs.js',input));
const {createTurnState,finishFacing}=await import(url(dep(await asset(assets('map-turn-engine')),'turn-calculator.js',turn)));
const builds=[['UN_FF4_P_ROSA'],['UN_LW_P_KADI','JB_LW_CLR_WIND'],
  ['UN_LW_P_KADI','JB_LW_WHM_WIND'],['UN_LW_P_QILF_01'],['UN_FFT_P_AGRA','JB_LW_CLR_ICE']];
const reports=await Promise.all(builds.map(([id,job])=>get('party-formation?unit='+id+'&mode=4&view=damage-inputs&battle=map'+(job?'&subjob='+job:'')).then(r=>r.json()).then(r=>r.attackers[0])));
const [rosa,cadia,cadiaAlt,qilf,agrias]=reports;
const frost=qilf.mapMoves.find(m=>m.battle.impactAilments?.some(s=>s.key==='frostbite')&&m.battle.cast==='instant');
const terrain=Array.from({length:64},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
const frozen={turns:2,potency:10,source:frost.name};
const unit=(r,key,side,x,y,status={})=>({key,side,x,y,z:0,hp:9000,maxHp:10000,currentMaxHp:10000,baseMaxHp:10000,ap:60,maxAp:109,tp:200,
  status,agi:80,move:3,jump:1,ct:100,turns:0,facing:'east',
  report:{...r,stats:{...r.stats,hp:10000,fai:97,frz:0},moves:r.mapMoves}});
const patch=(r,k)=>r.changes?.find(v=>v.key===k)?.patch;
const find=(id,reports)=>reports.flatMap(r=>r.mapMoves.filter(m=>m.id===id).map(m=>({r,m})))[0];
const ward=(p)=>p?.status?.['map-immunity:frz'];
const press=(state,moveId,targetKey)=>resolveMapAction(state,{moveId,targetKey});
const hold=(state,moveId,targetKey)=>{
 const start=prepareMapCast(state,{moveId,targetKey});
 assert.ok(start.used,start.error);
 assert.ok(start.cast);
 assert.ok(!start.changes.some(x=>x.patch.status||x.patch.hp),'no effect before release');
 const pending={...state,phase:'cast',casting:[start.cast],
   units:state.units.map(u=>({...u,...patch(start,u.key)}))};
 return {start,pending};
};
{
 const prayer=rosa.mapMoves.find(m=>m.id==='SK_FF4_EC_ROSA_C_01B');
 const a=unit(rosa,'a','a',2,2), b=unit(rosa,'b','a',3,2,{frostbite:frozen}),
   far=unit(rosa,'far','a',4,2),e=unit(qilf,'e','b',2,3);
 const state={units:[a,b,e,far],terrain,activeKey:'a',phase:'action',casting:[]};
 const result=press(state,prayer.id,'a');
 assert.ok(result.used,result.error);
 assert.equal(prayer.battle.effectsFullyModeled,true);
 assert.equal(patch(result,'a').tp,200-26);assert.equal(patch(result,'a').uses[prayer.id],1);
 for(const k of ['a','b'])assert.equal(ward(patch(result,k))?.turns,3);
 assert.deepEqual(patch(result,'b')?.status.frostbite,frozen,'ward is not a cleanse');
 const stats=[...prayer.battle.effects??[],...(prayer.battle.effectsPlan??[]).map(s=>s.effect).filter(Boolean)];
 assert.ok(stats.some(x=>x.key==='mnd'&&x.amount===25));
 assert.ok(stats.some(x=>x.key==='healing-power'&&x.amount===30));
 assert.equal(ward(patch(result,'far')),undefined);
 assert.equal(ward(patch(result,'e')),undefined);
 assert.equal(press(state,prayer.id,'e').used,false);
 const shielded={...a,...patch(result,'a')};
 const incoming=previewMapAction({...state,activeKey:'e',units:[shielded,b,e,far]},
   {moveId:frost.id,targetKey:'a',hitOutcome:'hit'});
 assert.equal(incoming.targets.find(t=>t.key==='a')?.manualStatuses?.find(s=>s.key==='frostbite')?.chance,0);
 const seed=createTurnState({terrain,units:[shielded,e]});
 let turned=seed;
 for(let remaining=2;remaining>=0;remaining--){
   turned=finishFacing({...turned,phase:'facing',activeKey:'a',statusTouched:[]},'east');
   assert.equal(ward(turned.units[0])?.turns??0,remaining);
 }
 assert.ok(!ward(turned.units[0]),'the ward expires without leaving a resistance buff');
}
for(const id of ['SK_LW_CLR_M_3','SK_LW_CLR_M_3_SUB']){
 const {r,m}=find(id,[cadia,cadiaAlt,agrias])??{};
 assert.ok(m,id+' is available through Formation');
 assert.equal(m.battle.cast,'pending');
 const a=unit(r,'a','a',1,2),b=unit(rosa,'b','a',3,2,{frostbite:frozen}),
   near=unit(rosa,'n','a',3,3),far=unit(rosa,'f','a',3,4),e=unit(qilf,'e','b',4,2);
 const state={units:[a,b,near,far,e],terrain,activeKey:'a',phase:'action',casting:[]};
 assert.notEqual(battleActionOptions(state).find(x=>x.id===id)?.disabled,true);
 const {start,pending}=hold(state,id,'b');
 assert.equal(patch(start,'a').tp,200-17);
 assert.equal(patch(start,'a').uses[id],1);
 const result=resolvePendingMapCast(pending,start.cast);
 assert.ok(result.used,result.error);
 assert.equal(patch(result,'a')?.tp,undefined);
 for(const k of ['b','n']){
   const p=patch(result,k);
   assert.equal(ward(p)?.turns,3,id+' '+k);
   assert.equal(p.hp,10500,id+' '+k);
   assert.equal(p.maxHp,11500,id+' '+k);
   assert.deepEqual([p.status.barrier?.hits,p.status.barrier?.reduction,p.status.barrier?.scope],[1,50,'all']);
 }
 const guarded={...b,...patch(result,'b')};
 const basic=e.report.moves.find(x=>x.battle?.normal);
 const attack={moveId:basic.id,targetKey:'b',hitOutcome:'hit'};
 const strike=target=>resolveMapAction({...state,activeKey:'e',units:[a,target,near,far,e]},attack);
 const hit=strike(guarded);
 const {barrier:oldBarrier,...noBarrier}=guarded.status;
 const raw=strike({...guarded,status:noBarrier});
 assert.ok(hit.used&&raw.used,hit.error??raw.error);
 assert.equal(guarded.hp-patch(hit,'b').hp,Math.floor((guarded.hp-patch(raw,'b').hp)/2));
 assert.equal(patch(hit,'b')?.status?.barrier??null,null,'a single matching hit uses the barrier');
 assert.equal(ward(patch(hit,'b'))?.turns,3,'a spent barrier does not remove the ward');
 assert.deepEqual(patch(result,'b')?.status.frostbite,frozen);
 for(const k of ['a','f','e'])assert.equal(ward(patch(result,k)),undefined);
 assert.equal(prepareMapCast(state,{moveId:id,targetKey:'e'}).used,false);
}
{
 const clear=find('SK_LW_CLR_M_4',[cadia,cadiaAlt,agrias])??find('SK_LW_CLR_M_4_SUB',[cadia,cadiaAlt,agrias]);
 assert.ok(clear,'Esunaga is available through Formation');
 const {r,m}=clear;
 const a=unit(r,'a','a',2,2), b=unit(rosa,'b','a',4,2,{frostbite:frozen,'map-immunity:frz':{turns:3}}),
   ally=unit(rosa,'ally','a',4,3,{frostbite:frozen}),far=unit(rosa,'far','a',7,2,{frostbite:frozen}),
   e=unit(qilf,'e','b',5,2,{frostbite:frozen});
 const state={units:[a,b,ally,far,e],terrain,activeKey:'a',phase:'action',casting:[]};
 const {start,pending}=hold(state,m.id,'b');
 const result=resolvePendingMapCast(pending,start.cast);
 assert.ok(result.used,result.error);
 for(const k of ['b','ally']){
   const p=patch(result,k);
   assert.ok(p?.status,k+' should be affected');
   assert.equal(p.status.frostbite,undefined);
   assert.equal(p.ap,undefined,'cleanse does not reimburse past AP losses');
 }
 assert.equal(ward(patch(result,'b'))?.turns,3,'status clear does not remove the ward');
 for(const k of ['far','e'])assert.equal(patch(result,k)?.status,undefined);
}
console.log('Righteous Prayer and both Calamity Guard records: sourced immunity and allies only, expiry, charged payment, HP plus barrier; Esunaga cleanses Frostbite without removing its ward.');
