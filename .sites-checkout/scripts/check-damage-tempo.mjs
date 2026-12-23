import assert from 'node:assert/strict';
import {forecastDamageTempo,summarizeDamageLaps,nextDamageAgiOutcomes} from '../worker/damage-tempo.js';
import {simulateTurns, tickGain} from '../worker/turn-calculator.js';
import {readFile} from 'node:fs/promises';
import site from '../dist/server/index.js';
const pack=(name,agi,status='normal',spend=100,start=0)=>({name,agi,status,spend,start});
const profile=[pack('Dark Fina',53),pack('Alaya the Alabaster',56)];
const simple=forecastDamageTempo(profile);
const breaks=nextDamageAgiOutcomes(profile,[]);
assert.ok(breaks.every(Boolean));
for(const candidate of breaks){
  const i=candidate.unit, trial=forecastDamageTempo(profile.map((u,j)=>j===i?{...u,agi:candidate.agi}:u));
  if(candidate.kind==='opens')assert.equal(trial.turns[0].unit,i);
  else assert.equal(trial.turns.find(t=>t.unit===i&&t.turn===2).tick,candidate.tick);
}
assert.notDeepEqual(nextDamageAgiOutcomes(profile,[{actor:1,turn:1,target:0,kind:'ct',amount:-20}]),breaks);
assert.deepEqual(simple.turns.map(x=>[x.unit,x.turn,x.tick,x.ct,x.after]),
  simulateTurns({combatants:profile,limit:40}).map(x=>[x.unit,x.turn,x.tick,x.ct,x.after]));
assert.deepEqual(simple.turns.slice(0,2).map(x=>[x.unit,x.tick]),[[1,18],[0,19]]);
assert.equal(tickGain(100,'haste'),14.2);
const fast=[pack('Alaya',69,'haste',80),pack('Rival',53)];
const fastResult=forecastDamageTempo(fast);
assert.equal(fastResult.lap[0],false);
assert.deepEqual(fastResult.lapCounts[0].near,[{tick:19,opponentTick:19,margin:0}]);
assert.deepEqual(fastResult.lapCounts[0].laps,[{tick:35,opponentTick:38}]);
const realLap=forecastDamageTempo([pack('Fast',100,'haste',80),pack('Slow',40)]);
assert.equal(realLap.lap[0],true);
assert.equal(realLap.lapCounts[0].beforeOpponentFirst,4);
const synthetic=(...rows)=>rows.map(([unit,tick,reachedThreshold=true])=>({unit,tick,reachedThreshold}));
const three=summarizeDamageLaps(synthetic([0,2],[0,5],[0,7],[1,9]),10);
assert.equal(three[0].beforeOpponentFirst,3);
assert.deepEqual(three[0].laps,[{tick:5,opponentTick:9},{tick:7,opponentTick:9}]);
assert.deepEqual(summarizeDamageLaps(synthetic([0,2],[1,5],[0,7]),10)[0].near,[]);
assert.deepEqual(summarizeDamageLaps(synthetic([0,2],[0,4,false],[1,5]),10)[0].laps,[]);
assert.deepEqual(summarizeDamageLaps(synthetic([1,2],[1,5]),10)[1].laps,[{tick:5,opponentTick:null}]);
const rend=forecastDamageTempo([pack('Bradley',137,'haste'),pack('Target',120)],
  [1,2,3,4].map(turn=>({actor:0,target:0,turn,kind:'ct',amount:20})));
assert.deepEqual(rend.turns.filter(t=>t.unit===0).slice(0,4).map(t=>t.tick),[6,10,14,18]);
assert.deepEqual(rend.lapCounts[0],{beforeOpponentFirst:1,firstOpponentTick:9,
  laps:[{tick:14,opponentTick:17},{tick:22,opponentTick:25},{tick:32,opponentTick:34}],
  near:[{tick:10,opponentTick:9,margin:1}]});
assert.equal(rend.lapCounts[1].laps.length,0);
assert.equal(forecastDamageTempo([{...fast[0],spend:100},fast[1]]).lap[0],false);
const qe={actor:1,target:1,turn:1,kind:'quicken'};
const q=forecastDamageTempo(profile,[qe]);
assert.deepEqual(q.turns.slice(0,3).map(x=>[x.unit,x.tick,x.quicken]),[[1,18,false],[1,18,true],[0,19,false]]);
const blocked=forecastDamageTempo(profile,[{...qe,kind:'stop',duration:30},qe,{...qe,kind:'ct',amount:20}]);
assert.ok(blocked.trace.some(t=>t.kind==='Quicken'&&t.detail==='Blocked by Stop'));
assert.ok(blocked.trace.some(t=>t.kind==='CT change'&&t.detail==='Blocked by Stop'));
assert.deepEqual(blocked.turns.slice(0,2).map(x=>[x.unit,x.tick]),[[1,18],[0,19]]);
const buff=forecastDamageTempo(profile,[{...qe,kind:'haste',duration:1}]);
assert.equal(buff.turns.find(t=>t.unit===1&&t.turn===2).tick,31);
assert.ok(buff.trace.some(e=>e.kind==='Haste'&&e.detail==='Expired'));
const exactTimed=forecastDamageTempo([pack('Source',100),pack('Recipient',100)],[
  {actor:0,turn:1,target:1,kind:'haste',duration:1}
]).buffTiming[0];
assert.deepEqual(exactTimed,{kind:'haste',source:0,sourceTurn:1,recipient:1,startTick:10,duration:1,
  end:{tick:10,actor:1,turn:1,reason:'expired'},payoffs:[{tick:10,turn:1,active:true},{tick:20,turn:2,active:false}]});
assert.deepEqual(forecastDamageTempo([pack('Source',100,'haste'),pack('Recipient',100)]).buffTiming,[]);
const cted=forecastDamageTempo(profile,[{...qe,target:0,kind:'ct',amount:10}]);
const ctRecord=cted.trace.find(e=>e.kind==='CT change');
assert.equal(ctRecord.ctAfter-ctRecord.ctBefore,10);
assert.ok(blocked.trace.filter(e=>e.kind==='CT change').every(e=>!Object.hasOwn(e,'ctBefore')));
assert.deepEqual(cted.turns.slice(0,2).map(t=>[t.unit,t.tick]),[[1,18],[0,18]]);
const ties=forecastDamageTempo(profile.map(x=>({...x,agi:55})));
assert.equal(ties.exactOpeningTie,true);
assert.equal(forecastDamageTempo([{...profile[0],agi:null},profile[1]]),null);
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const routes=await Promise.all(['/damage-calculator','/matchup-lab?view=single','/map-browser','/damage-tempo.v2.js'].map(async path=>{
 const r=await site.fetch(new Request('https://workshop.test'+path),{});assert.equal(r.status,200,path);return r.text();
}));
assert.match(routes[0],/data-damage-tempo/);
assert.match(routes[0],/\/damage-tempo\.v2\.js/);
assert.doesNotMatch(routes[1],/data-damage-tempo/);
assert.doesNotMatch(routes[2],/data-damage-tempo|damage-tempo\.v2\.js/);
assert.match(routes[3],/forecastDamageTempo/);
assert.match(routes[3],/Lap and near-lap ticks/);
assert.match(bundle,/damageTempoMatchup\(formation,selectedEnemy,targetEditorRecord\(\),battleMode/);
const src=await readFile(new URL('../worker/damage-calc.js',import.meta.url),'utf8');
const code='data:text/javascript;base64,'+Buffer.from(src).toString('base64');
const {damageTempoMatchup}=await import(code);
const snapshot=damageTempoMatchup({id:'fina',name:'Dark Fina',stats:{spd:123},basicStats:{spd:60}},
 {id:'alaya',name:'Alaya the Alabaster',basicStats:{spd:61}},{spd:132.5},4,
 {attacker:'Recent A',target:'Recent B',attackKey:'recent:aaa',targetKey:'recent:bbb'});
assert.deepEqual(snapshot.units.map(r=>[r.key,r.agi,r.basic,r.source]),[['recent:aaa',123,60,'Recent A'],['recent:bbb',132.5,61,'Recent B']]);
assert.equal(snapshot.mode,'Guild War / Arena');
assert.deepEqual(damageTempoMatchup(null,{id:'manual'},null,1).units.map(x=>x.agi),[null,null]);
console.log('Damage timing passed: exact snapshot and mode, missing AGI, 1.42 Haste, spend and lap controls, CT/Stop/Quicken events, and distinct served pages.');
