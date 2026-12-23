import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const origin=process.env.WORKSHOP_ORIGIN??'https://workshop.test';
const worker=process.env.WORKSHOP_ORIGIN?null:(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
  const request=new Request(origin+path);
  const response=worker?await worker.fetch(request,{DB}):await fetch(request,{signal:AbortSignal.timeout(18000)});
  assert.equal(response.status,200,path);
  return response;
}
const asset=async path=>(await get('/'+path)).text();
const build=await readFile('worker/build.mjs','utf8');
const file=build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1];
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const {panelDamageReduction}=await import(calc);
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,resolvePendingMapCast,resolveProjectedQuicken,prepareMapCast,mapPossibleAttacks,effectiveReport}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult,beginMapCast,advanceBattle,finishFacing,finishMapCast,upcomingTurns}=await makeModule();
const owner=await member({unit:'UN_LW_P_SIRM',mode:'4',coverage:'components'});
const spell=owner.mapMoves.find(row=>row.id==='SK_LW_EC_RDM_C_01C');
assert.ok(spell);
assert.equal(spell.battle.unsupported,undefined,JSON.stringify(spell.components));
assert.equal(spell.battle.effectsFullyModeled,false);
const grid=Array.from({length:81},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
const report={...owner,moves:[spell]};
const unit=(key,side,x,y)=>({key,side,x,y,z:0,agi:55,move:3,jump:2,ct:100,ap:30,maxAp:100,tp:100,maxTp:100,hp:18000,maxHp:24000,facing:'east',status:{},report});
const caster=unit('caster','a',2,2), ally=unit('ally','a',4,2), near=unit('near','a',4,3), foe=unit('foe','b',4,1);
const board={phase:'action',activeKey:caster.key,terrain:grid,units:[caster,ally,near,foe]};
const aim=k=>({moveId:spell.id,targetKey:k});
for(const bad of ['caster','foe'])assert.equal(prepareMapCast(board,aim(bad)).used,false);
assert.equal(prepareMapCast({...board,units:[{...caster,tp:36},ally,near,foe]},aim('ally')).used,false);
const prep=prepareMapCast(board,aim('ally'));
assert.ok(prep.used,prep.error);
assert.equal(prep.changes[0].patch.tp,63);
assert.equal(prep.cast.castSpeed,280);
assert.equal(prep.changes[0].patch.status?.haste,undefined);
const reserved={...board,phase:'cast',units:[{...caster,...prep.changes[0].patch},...board.units.slice(1)]};
const released=resolvePendingMapCast(reserved,prep.cast);
assert.ok(released.used,released.error);
const patch=k=>released.changes.find(x=>x.key===k)?.patch;
for(const k of ['caster','ally']){
 const s=patch(k).status;
 assert.equal(s.haste,4,JSON.stringify(s));
 assert.ok(k==='caster'?s.courage:!s.courage);
 assert.deepEqual([s['map-stat:def'].delta,s['map-stat:def'].turns],[20,4]);
 for(const lane of ['attack','support']){
  const buff=s['map-stat:'+lane+'-cast-time:down'];
  assert.deepEqual([buff.delta,buff.turns,buff.expiryPhase],[-350,5,'start']);
 }
 for(const lane of ['physical','magical'])
  assert.deepEqual(s['map-distance-dr:'+lane].rule,{lane,start:2,full:5,rate:10,direction:'far'});
 assert.ok(Object.values(s).some(x=>x?.requiresStatus==='haste'&&x.delta===20));
}
assert.equal(patch('foe'),undefined);assert.equal(patch('near'),undefined);
assert.equal(patch('caster').tp,undefined,'TP paid at reserve only');
const affected={...ally,...patch('ally')}, live=effectiveReport(affected,board).stats;
const {haste,...afterHaste}=affected.status;
assert.equal(live.uar-effectiveReport({...affected,status:afterHaste},board).stats.uar,20);
const recast=prepareMapCast({...board,activeKey:'ally',units:[caster,affected,near,foe]},aim('near'));
assert.ok(recast.used,recast.error);
assert.equal(recast.cast.castTimeDelta-prep.cast.castTimeDelta,350);
const missing=resolvePendingMapCast({...reserved,units:reserved.units.map(u=>u.key==='ally'?{...u,hp:0}:u)},prep.cast);
assert.deepEqual(missing.changes,[]);assert.match(missing.log.join(' '),/fizzle|eligible|target/i);
const basic={id:'test-hit',name:'Unit strike',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
 attackType:1,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},targeting:{range:{shape:1,minimum:1,radius:7,height:1}}};
const compare=(dist,def)=>{
 const enemy={...unit('enemy','b',def.x+dist,def.y),report:{...report,moves:[basic]}};
 const r=resolveMapAction({...board,activeKey:'enemy',units:[enemy,def]},
  {moveId:'test-hit',targetKey:'ally',hitOutcome:'hit'});
 assert.ok(r.used,r.error);
 return r.outcomes.find(x=>x.key==='ally').damage;
};
const withoutDR={...affected,status:Object.fromEntries(Object.entries(affected.status).filter(([k])=>!k.startsWith('map-distance-dr:')))};
assert.equal(compare(1,affected),compare(1,withoutDR));
for(const [distance,rate] of [[1,0],[2,10],[3,20],[4,30],[5,40],[6,40]])
 assert.equal(panelDamageReduction(affected.status['map-distance-dr:physical'].rule,distance,'physical'),rate);
assert.ok(compare(3,affected)<compare(3,withoutDR));
assert.ok(compare(4,affected)<compare(3,affected));
console.log('Fast Cast: Protection pays 37 TP once; only caster and locked ally buffed, Courage caster-only; Haste gates Unit Res, cast accelerates, distance fixture works.');
