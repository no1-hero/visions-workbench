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
const {battleActionOptions,previewMapAction,resolveMapAction,resolvePendingMapCast,resolveProjectedQuicken,prepareMapCast,mapPossibleAttacks}=await import(mod(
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
const kit=await member({unit:'UN_LW_P_OBRN_01',mode:'4'});
const id='SK_LW_EC_OBRN_01_C_01C';
const move=kit?.mapMoves?.find(row=>row.id===id);
const serial=move?.battle?.sequence?.[0];
assert.equal(serial?.name,"Blessed Dragon's Auspices");
assert.equal(serial.executable,true,JSON.stringify(serial));
assert.equal(move.battle.effectsFullyModeled,false,'primary move still has unverified riders');
assert.deepEqual(serial.targeting.range,{shape:1,radius:3,height:1,minimum:0});
assert.equal(serial.targeting.area.radius,0);
assert.equal(serial.plan.allowSelf,true);
const terrain=Array.from({length:64},(_,i)=>({x:i%8,y:Math.floor(i/8),z:i===10?2:0}));
const u=(key,side,x,y,more={})=>({key,side,x,y,z:0,agi:50,move:3,jump:2,ct:0,ap:100,maxAp:100,tp:100,maxTp:100,hp:40000,maxHp:40000,facing:'east',
 report:{basicStats:{atk:100,mag:100},stats:{hp:40000,fai:97,brv:97,atk:100,mag:100,def:0,mnd:0,hit:100,dex:100,luk:100,avd:0,mov:3},moves:[]},...more});
const stage={phase:'action',activeKey:'oberon',turnStartCt:100,casting:[],terrain,units:[
 u('oberon','a',2,2,{ct:100,report:{...kit,moves:[move]}}),u('ally','a',2,3),u('other','a',2,4),u('far','a',2,6),u('high','a',2,1,{z:2}),u('enemy','b',4,2)
]};
const aim={moveId:id,targetKey:'enemy',hitOutcome:'miss'};
const wait=resolveMapAction(stage,aim);
assert.deepEqual(wait.awaitingSequence?.targets.map(t=>t.key),['oberon','ally','other'],wait.error);
assert.deepEqual(wait.changes,[]);
for(const bad of ['far','high','enemy']){
 const reject=resolveMapAction(stage,{...aim,sequenceTargetKey:bad});
 assert.equal(reject.used,false,bad);assert.deepEqual(reject.changes,[]);
}
const patch=(result,key)=>result.changes.find(x=>x.key===key)?.patch;
const keys=['asl','ama'];
for(const hitOutcome of ['hit','miss']){
 const result=resolveMapAction(stage,{...aim,hitOutcome,sequenceTargetKey:'ally'});
 assert.equal(result.used,true,result.error);
 assert.equal(patch(result,'oberon').ap,66);
 assert.equal(patch(result,'oberon').uses[id],1);
 const self=patch(result,'oberon').status,ally=patch(result,'ally').status;
 for(const k of keys){
  assert.deepEqual([ally['map-stat:'+k]?.delta,ally['map-stat:'+k]?.turns],[25,3]);
  assert.equal(self['map-stat:'+k],undefined);
  const boost=Object.values(Object.fromEntries(Object.entries(self).filter(([id])=>id.startsWith('map-boost:'+k+':'))));
  assert.deepEqual(boost.map(o=>[o.delta,o.turns]),[[25,3]]);
  assert.ok(!Object.keys(ally).some(id=>id.startsWith('map-boost:')));
 }
 assert.equal(patch(result,'other'),undefined);
 assert.equal(patch(result,'far'),undefined);
 assert.equal(patch(result,'high'),undefined);
}
const self=resolveMapAction(stage,{...aim,sequenceTargetKey:'oberon'});
assert.equal(self.used,true,self.error);
for(const k of keys)assert.equal(patch(self,'oberon').status['map-stat:'+k]?.delta,25);
const initial=createTurnState({terrain,units:stage.units});
const opening={...initial,phase:'action',activeKey:'oberon',turnStartCt:100};
const paid=resolveMapAction(opening,{...aim,sequenceTargetKey:'ally'});
assert.ok(paid.used,paid.error);
const applied=applyActionResult(opening,paid);
let timeline=finishFacing(applied,'east'),elapsed={oberon:0,ally:0};
const ordinary='map-stat:asl', boost='map-boost:asl:BUFF_LW_OBRN_01_M_2_AD_S_AD1';
const units=()=>Object.fromEntries(timeline.units.map(u=>[u.key,u]));
assert.equal(units().oberon.status[boost]?.turns,3,'refreshed Boost does not expire on the cast turn');
assert.equal(units().ally.status[ordinary]?.turns,3);
for(let step=0;step<60&&(elapsed.oberon<3||elapsed.ally<3);step++){
 const next=advanceBattle(timeline);
 assert.ok(next.activeKey);
 const k=next.activeKey;
 timeline=finishFacing(applyActionResult(next),'east');
 if(!(k in elapsed))continue;
 ++elapsed[k];
 const key=k==='oberon'?boost:ordinary;
 assert.equal(units()[k].status[key]?.turns,elapsed[k]<3?3-elapsed[k]:undefined,k+' expiry');
}
assert.ok(elapsed.oberon>=3&&elapsed.ally>=3);
console.log('Auspices executes after hit and miss; range/height/allegiance verified, ordinary Slash/Magic Res +25 for 3T go only to the selected ally, separate caster Boost, one AP spend.');

// The archive announces the typed break on the primary, before the two hits;
// the child still resolves separately and never retargets that removal.
assert.equal(move.battle.preDamageSpikeBreak,'magical');
const spike=scope=>({'map-spikes':{scope,reduction:85,returnRate:0,hits:2}});
const spikeBoard={...stage,terrain:terrain.map(t=>t.x===4&&t.y===1?{...t,z:2}:t),units:[
 ...stage.units.map(unit=>unit.key==='enemy'?{...unit,status:spike('magical')}:unit),
 u('cardinal','b',5,2,{status:spike('magical')}),
 u('physical','b',4,3,{status:spike('physical')}),
 u('highEnemy','b',4,1,{z:2,status:spike('magical')}),
 u('offDiamond','b',6,3,{status:spike('magical')})
]};
const requested={...aim,sequenceTargetKey:'ally'};
for(const hitOutcome of ['hit','miss']){
 const r=resolveMapAction(spikeBoard,{...requested,hitOutcome});
 assert.equal(r.used,true,r.error);
 for(const k of ['enemy','cardinal']){
  assert.equal(patch(r,k).status['map-spikes'],undefined);
  assert.ok(r.outcomes.some(o=>o.key===k&&o.impact?.removed?.some(x=>x.name==='Magical Spikes'&&x.timing==='before')),k);
 }
 const physical=patch(r,'physical')?.status??spike('physical');
 assert.equal(physical['map-spikes']?.scope,'physical');
 assert.equal(patch(r,'highEnemy'),undefined);
 assert.equal(patch(r,'offDiamond'),undefined);
 assert.equal(patch(r,'oberon').ap,66);
 assert.equal(patch(r,'ally').status['map-stat:asl'].delta,25);
}
const allSpike={...spikeBoard,units:spikeBoard.units.map(unit=>unit.key==='cardinal'?{...unit,status:spike('all')}:unit)};
const ambiguous=resolveMapAction(allSpike,requested);
assert.equal(ambiguous.used,false);
assert.match(ambiguous.error,/all-damage Spikes/);
assert.deepEqual(ambiguous.changes,[]);
const choose=resolveMapAction(spikeBoard,{...aim});
assert.ok(choose.awaitingSequence?.targets?.length);
assert.deepEqual(choose.changes,[],'no mutation before recipient selection');
console.log('Blitz destroys only matching magical Spikes before the two-hit packet or miss; height and diamond filters, unverified all-damage hold, and single-payment sequence all verified.');
