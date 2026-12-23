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
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,mapPossibleAttacks,resolvePendingMapCast}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const engine=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const ticks=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {applyActionResult,finishFacing}=await import(mod((await asset(engine)).replace("'./turn-calculator.js'",JSON.stringify(ticks))));
const [a2,mont,prompto,bodyReport]=await Promise.all([
  member({unit:'UN_NIER_P_N2TA'}),member({unit:'UN_LW_P_MONT_10'}),member({unit:'UN_FF15_P_PRMP'}),member({unit:'UN_FFT_P_GFGR',subjob:'JB_LW_WAR_DARK'})
]);
const terrain=Array.from({length:81},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
const stats={hp:50000,atk:1000,mag:600,brv:97,fai:97,dex:120,spd:100,luk:120,def:0,mnd:0,hit:0,avd:0};
const body=(key,side,x,y)=>({key,side,x,y,z:0,hp:50000,maxHp:50000,ap:100,maxAp:100,tp:100,maxTp:100,
  facing:'south',agi:100,move:3,jump:2,turns:0,ct:100,status:{},report:{stats,moves:[]}});
function fixture(move,positions){
  const attacker={...body('a1','a',1,3),report:{stats,moves:[move]}};
  return {terrain,activeKey:'a1',phase:'action',units:[attacker,...positions.map(([key,x,y])=>body(key,'b',x,y))],
    sides:['a','b'],statusTouched:[],log:[],tick:0,casting:[],evocation:{a:0,b:0}};
}
for(const [report,name,origin] of [[a2,'YoRHa Annihilation Assault',[5,3]],[mont,'Leonis Will Never Fall!',[5,4]],[prompto,'Gravisphere',[5,4]]]){
  const move=report.mapMoves.find(row=>row.name.toLowerCase()===name.toLowerCase());
  assert.deepEqual(move?.battle?.targetMotion,{kind:'pull',panels:1},name);
  const state=fixture(move,[['b1',...origin]]);
  const action={moveId:move.id,tile:{x:4,y:3},hitOutcome:'hit'};
  const preview=previewMapAction(state,action);
  assert.match(preview.effect,/toward the area center/);
  assert.match(preview.targets[0].forecastNotes.join(' '),/Moves to \(4, 3\) on a hit/);
  const result=resolveMapAction(state,action);
  assert.ok(result.used,result.error);
  assert.deepEqual(result.displacements,[{key:'b1',x:4,y:3,z:0,kind:'pull'}]);
  assert.equal(result.changes.find(entry=>entry.key==='a1').patch.ap,100-move.battle.ap);
  assert.deepEqual(resolveMapAction(state,{...action,hitOutcome:'miss'}).displacements,undefined);
  const after=applyActionResult(state,result), target=after.units[1];
  assert.equal(target.x,4);assert.equal(target.y,3);assert.equal(target.facing,'south');
  assert.throws(()=>applyActionResult(state,{...result,displacements:[{key:'b1',x:1,y:3,z:0}]}),/Invalid forced movement panel/);
}
const bodySlam=bodyReport.mapMoves.find(move=>move.name==='Body Slam');
assert.deepEqual(bodySlam?.battle?.targetMotion,{kind:'push',panels:1});
const state=fixture(bodySlam,[['b1',2,3]]);
const action={moveId:bodySlam.id,targetKey:'b1',hitOutcome:'hit'};
assert.deepEqual(resolveMapAction(state,action).displacements,[{key:'b1',x:3,y:3,z:0,kind:'push'}]);
const occupied={...state,units:[...state.units,body('b2','b',3,3)]};
for(const blockedState of [occupied,{...state,terrain:terrain.map(t=>t.x===3&&t.y===3?{...t,z:3}:t)}]){
  const preview=previewMapAction(blockedState,action);
  assert.equal(preview.targets.length,1);
  assert.ok(!preview.targets[0].forecastNotes?.some(note=>note.startsWith('Moves to')));
  const blocked=resolveMapAction(blockedState,action);
  assert.ok(blocked.used,blocked.error);
  assert.ok(blocked.outcomes.some(row=>row.key==='b1'&&row.hit&&row.damage>0));
  assert.deepEqual(blocked.displacements??[],[]);
}
console.log('Draw-in aims toward the effect center; blocked one-panel knockback preserves the hit and leaves the target in place.');

for(const z of [1,-4]){
  const sloped={...state,terrain:terrain.map(t=>t.x===3&&t.y===3?{...t,z}:t)};
  const result=resolveMapAction(sloped,action);
  assert.ok(result.used,result.error);
  assert.deepEqual(result.displacements,[{key:'b1',x:3,y:3,z,kind:'push'}]);
  assert.equal(applyActionResult(sloped,result).units.find(u=>u.key==='b1').z,z);
}
console.log('A one-panel push accepts +1 height and a larger drop without spending a movement action.');
for(const [move,origin,aim,kind] of [
  [a2.mapMoves.find(m=>m.name.toLowerCase()==='yorha annihilation assault'),[5,3],{tile:{x:4,y:3}},'pull'],
  [bodySlam,[2,3],{targetKey:'b1'},'push']
]){
  for(const effect of ['courage','reraise']){
    const charged=fixture(move,[['b1',...origin]]);
    charged.units[1]={...charged.units[1],hp:1,status:{[effect]:{rate:25}}};
    const args={...aim,moveId:move.id,hitOutcome:'hit'};
    const result=resolveMapAction(charged,args);
    assert.equal(result.used,true,result.error);
    assert.equal(result.outcomes.find(r=>r.key==='b1').survival,effect);
    assert.equal(result.displacements.find(r=>r.key==='b1').kind,kind);
    const after=applyActionResult(charged,result);
    assert.ok(after.units[1].hp>0);
    assert.notEqual(after.units[1].x,origin[0]);
  }
}
console.log('Courage and Reraise no longer block a legal landed pull or push.');

const [psychic,gladiolus]=await Promise.all([member({unit:'UN_LW_P_GABL'}),member({unit:'UN_FF15_P_GLDS'})]);
const pulse=psychic.mapMoves.find(move=>move.name==='Pulse');
assert.deepEqual(pulse?.battle?.landingSupport,{height:2,landOnly:true});
const pulseState=fixture(pulse,[['b1',3,3]]);
const pulseAction={moveId:pulse.id,tile:{x:3,y:3}};
assert.equal(resolveMapAction(pulseState,pulseAction).used,false);
const emptyPulse={...pulseAction,tile:{x:3,y:4}};
const pulseResult=resolveMapAction(pulseState,emptyPulse);
assert.equal(pulseResult.used,true,pulseResult.error);
assert.deepEqual([pulseResult.relocation.x,pulseResult.relocation.y],[3,4]);
const afterPulse=applyActionResult(pulseState,pulseResult).units.find(u=>u.key==='a1');
assert.equal(afterPulse.tp,100-pulse.battle.tp);
const resBuff=Object.values(afterPulse.status).find(entry=>entry.name==='Debuff Resistance');
assert.deepEqual([resBuff?.delta,resBuff?.turns],[30,3]);
assert.equal(pulse.battle.effectsFullyModeled,false);

const tempest=gladiolus.mapMoves.find(move=>move.name==='Tempest');
assert.deepEqual(tempest?.battle?.targetMotion,{kind:'push',panels:1});
const tempestState=fixture(tempest,[['b1',2,3],['b2',1,4],['b3',4,3]]);
const tempestAction={moveId:tempest.id,targetKey:'a1',hitOutcome:'hit'};
const tempestResult=resolveMapAction(tempestState,tempestAction);
assert.equal(tempestResult.used,true,tempestResult.error);
assert.deepEqual(tempestResult.displacements.map(row=>[row.key,row.x,row.y]).sort(),[['b1',3,3],['b2',1,5]]);
assert.deepEqual(resolveMapAction(tempestState,{...tempestAction,hitOutcome:'miss'}).displacements??[],[]);
console.log('Pulse rejects occupied panels and grants its timed self buff; Tempest pushes both landed targets but not a miss or an out-of-area unit.');
// Exercise the public projection and actual resolver, not just curve math.
assert.equal(tempest.battle.effectsFullyModeled,true);
assert.equal(tempest.modifier,200);
const inside=[['b1',2,3],['b2',1,4],['b3',1,5],['b4',1,2]];
for(const count of [1,2,3,4]){
  const field=fixture(tempest,[...inside.slice(0,count),['outside',4,3]]);
  field.units.push(body('ally','a',0,3));
  const predicted=previewMapAction(field,tempestAction);
  const resolved=resolveMapAction(field,tempestAction);
  assert.equal(resolved.used,true,resolved.error);
  assert.deepEqual(predicted.targets.map(t=>t.key).sort(),inside.slice(0,count).map(r=>r[0]).sort());
  const expected=200+15*(Math.min(3,count)-1);
  for(const t of predicted.targets){
    assert.equal(t.calculation.modifier,expected);
    assert.equal(resolved.outcomes.find(r=>r.key===t.key&&r.hit)?.damage,t.damage);
    assert.deepEqual([resolved.changes.find(r=>r.key===t.key)?.patch.status?.['map-stat:aar:down']?.delta,
      resolved.changes.find(r=>r.key===t.key)?.patch.status?.['map-stat:aar:down']?.turns],[-30,3]);
  }
  const paid=resolved.changes.find(r=>r.key==='a1').patch;
  assert.equal(paid.ap,86);
  assert.equal(paid.uses[tempest.id],1);
}
assert.equal(resolveMapAction(tempestState,{...tempestAction,targetKey:'b1'}).used,false);
const missedTempest=resolveMapAction(tempestState,{...tempestAction,hitOutcome:'miss'});
assert.equal(missedTempest.used,true,missedTempest.error);
assert.equal(missedTempest.changes.find(r=>r.key==='b1')?.patch.status?.['map-stat:aar:down']?.delta,-30);
assert.ok(missedTempest.outcomes.every(r=>!r.hit));
const debuffKey='map-stat:aar:down';
const repeatBoard={...tempestState,units:tempestState.units.map(u=>u.key==='b1'?
  {...u,status:{[debuffKey]:{delta:-30,turns:1}}}:u)};
let expiry=applyActionResult(repeatBoard,resolveMapAction(repeatBoard,{...tempestAction,hitOutcome:'miss'}));
const timed=()=>expiry.units.find(u=>u.key==='b1').status[debuffKey];
assert.deepEqual([timed().delta,timed().turns],[-30,3],'recast refreshes, not stacks');
for(const remaining of [2,1,0]){
  expiry=finishFacing({...expiry,activeKey:'b1',phase:'facing',statusTouched:[]},'east');
  assert.equal(timed()?.turns??0,remaining);
}

console.log('Tempest resolves at 200/215/230/230 for 1/2/3/4 enemies in range; its opening break survives misses but push does not.');


const leblanc=await member({unit:'UN_FFX2_P_LBLN'});
const love=leblanc.mapMoves.find(move=>move.id==='SK_FFX2_P_LBLN_4');
assert.equal(love?.battle?.targetSide,'ally');
assert.equal(love.battle.effectsFullyModeled,true);
const loveBoard=fixture(love,[['b1',2,4]]);
loveBoard.units.push({...body('a2','a',4,3),status:{slow:{turns:2}}});
const loveAction={moveId:love.id,targetKey:'a2'};
assert.deepEqual(battleActionOptions(loveBoard).find(row=>row.id===love.id).targets.map(row=>row.key),['a2']);
assert.equal(battleActionOptions(loveBoard).find(row=>row.id===love.id).canAimTile,false);
for(const invalid of [{targetKey:'b1'},{targetKey:'a1'},{targetKey:undefined,tile:{x:3,y:3}}]){
  const error=resolveMapAction(loveBoard,{...loveAction,...invalid});
  assert.equal(error.used,false,error.error);
  assert.equal(loveBoard.units[0].tp,100);
}
const successful=resolveMapAction(loveBoard,loveAction);
assert.ok(successful.used,successful.error);
assert.deepEqual([successful.relocation.x,successful.relocation.y],[3,3]);
const afterLove=applyActionResult(loveBoard,successful);
assert.equal(afterLove.units[0].tp,88);
assert.equal(afterLove.units[0].uses[love.id],1);
assert.equal(afterLove.units[0].status.haste,undefined);
assert.equal(afterLove.units.find(u=>u.key==='a2').status.haste,3);
assert.equal(afterLove.units.find(u=>u.key==='a2').status.slow,undefined);
console.log('Love Tap approaches an ally only, pays once, and grants its three-turn Haste on that ally.');

const yshtola=await member({unit:'UN_FF14_P_YSTL'});
const aetherial=yshtola.mapMoves.find(m=>m.id==='SK_LW_YSTL_S_2');
assert.equal(aetherial?.battle.unsupported,undefined);
assert.deepEqual(aetherial.battle.sharedCtRoll,{chance:50});
assert.equal(aetherial.battle.effectsFullyModeled,true);
assert.deepEqual(aetherial.battle.landingSupport,{height:2,landOnly:true});
const landingTile={x:5,y:3}, aetherialAction={moveId:aetherial.id,tile:landingTile};
const nearby={...body('a2','a',5,4),ct:62}, beyond=body('a3','a',5,5);
const field=fixture(aetherial,[['b1',6,3],['enemy',7,4]]);
field.units.push(nearby,beyond);
const option=board=>battleActionOptions(board).find(r=>r.id===aetherial.id);
const offered=option(field);
assert.equal(offered.disabled,false,offered.reason);
assert.deepEqual(offered.targets,[]);
assert.ok(offered.aimTiles.some(t=>t.x===5&&t.y===3));
const landingPreview=previewMapAction(field,aetherialAction);
assert.deepEqual(landingPreview.landing,{key:'a1',...landingTile,z:0,facing:'south'});
assert.deepEqual(landingPreview.targets.map(t=>t.key).sort(),['a1','a2']);
assert.match(landingPreview.effect,/One 50% roll for the whole area: \+25 CT/);
const missing=resolveMapAction(field,{...aetherialAction,statusOutcomes:{a1:'landed',a2:'landed'}});
assert.deepEqual(missing.awaitingSharedCt,{chance:50},'per-unit results cannot satisfy one shared roll');
assert.deepEqual(missing.changes,[]);
const roll=(board,outcome)=>resolveMapAction(board,{...aetherialAction,statusOutcomes:{'shared-ct':outcome}});
const exactLanding=roll(field,'landed');
assert.equal(exactLanding.used,true,exactLanding.error);
assert.deepEqual(exactLanding.relocation,landingPreview.landing);
for(const [result,delta] of [[exactLanding,25],[roll(field,'resisted'),0]]){
  const landed=applyActionResult(field,result);
  assert.deepEqual(result.outcomes.filter(r=>r.appliedEffects?.includes('CT +25%')).map(r=>r.key).sort(),delta?['a1','a2']:[]);
  assert.deepEqual(landed.units.map(({key,ct})=>[key,ct]),field.units.map(({key,ct})=>[key,ct+(['a1','a2'].includes(key)?delta:0)]));
  assert.equal(landed.units[0].tp,72);
  assert.equal(landed.units[0].uses[aetherial.id],1);
  assert.equal(landed.units[0].x,5);
  assert.equal(landed.units[0].y,3);
}
const guard={haste:3,'map-ct-up-block:haste:test':{requiresStatus:'haste'}};
const guarded={...field,units:field.units.map(u=>u.key==='a2'?{...u,status:guard}:u)};
assert.deepEqual(roll(guarded,'landed').outcomes.filter(r=>r.appliedEffects?.includes('CT +25%')).map(r=>r.key),['a1']);
const allGuarded={...guarded,units:guarded.units.map(u=>u.key==='a1'?{...u,status:guard}:u)};
const noEligible=resolveMapAction(allGuarded,aetherialAction);
assert.equal(noEligible.used,true,noEligible.error);
assert.equal(noEligible.awaitingSharedCt,undefined);
assert.ok(noEligible.changes.every(r=>r.patch.ct===undefined));
const highAlly={...field,units:field.units.map(u=>u.key==='a2'?{...u,z:2}:u),
  terrain:field.terrain.map(t=>t.x===5&&t.y===4?{...t,z:2}:t)};
assert.deepEqual(roll(highAlly,'landed').outcomes.filter(r=>r.appliedEffects?.includes('CT +25%')).map(r=>r.key),['a1']);
for(const [board, tile] of [
  [field,{x:6,y:3}], // occupied
  [field,{x:6,y:5}], // out of range
  [field,{x:4,y:4}], // off straight lane
  [{...field,units:[...field.units,body('a4','a',3,3)]},landingTile], // obstructed
  [{...field,terrain:field.terrain.map(t=>t.x===5&&t.y===3?{...t,z:3}:t)},landingTile],
  [{...field,terrain:field.terrain.map(t=>t.x===5&&t.y===3?{...t,blocked:true}:t)},landingTile],
]){
  assert.ok(!option(board).aimTiles.some(p=>p.x===tile.x&&p.y===tile.y));
  const bad=resolveMapAction(board,{...aetherialAction,tile});
  assert.equal(bad.used,false);
  assert.deepEqual(bad.changes,[]);
}
assert.equal(resolveMapAction(field,{moveId:aetherial.id,targetKey:'a2'}).used,false);
assert.equal(resolveMapAction(field,{...aetherialAction,targetKeys:['a2']}).used,false);
assert.equal(roll({...field,units:field.units.filter(u=>u.side==='b'||u.key==='a1')},'landed').used,true,'no other ally required for landing');
console.log('Aetherial Manipulation lands on the selected empty panel, previews the post-landing ally footprint, and resolves one CT roll for its entire ally area.');
