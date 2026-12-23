import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=x=>'data:text/javascript;base64,'+Buffer.from(x).toString('base64');
const origin=process.env.WORKSHOP_ORIGIN??'https://workshop.test';
const worker=process.env.WORKSHOP_ORIGIN?null:(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
 const req=new Request(origin+path),res=worker?await worker.fetch(req,{DB}):await fetch(req,{signal:AbortSignal.timeout(35000)});
 assert.equal(res.status,200,path);return res;
}
const asset=async p=>(await get('/'+p)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {resolveMapAction,prepareMapCast,resolvePendingMapCast,effectiveReport}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async(unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [agla,brawl]=await Promise.all([find('UN_MN03_P_AGLA'),find('UN_LW_P_BRWL')]);
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const buildUnit=(report,key,side,x,y,status={})=>({key,side,x,y,z:0,ap:100,maxAp:100,tp:100,maxTp:100,hp:30000,maxHp:30000,ct:0,status,report:{...report,moves:report.mapMoves}});
const aglaurea=buildUnit(agla,'a1','a',0,0);
const ally=buildUnit(brawl,'a2','a',0,1);
const target=buildUnit(brawl,'b1','b',2,1,{
  'map-stat:physical-wide':{delta:32,turns:3},
  'map-stat:magical-wide':{delta:44,turns:3},
  'map-stat:def:down':{delta:-10,turns:3},
  'map-ap-auto-restore':{rate:20,turns:3}
});
target.report.stats={...target.report.stats,'physical-wide':5,'magical-wide':6};
const state=(activeKey,units)=>({activeKey,phase:'action',terrain,units});
const ancient=agla.mapMoves.find(m=>m.name==='Ancient Curse');
assert.ok(ancient?.battle.effectsFullyModeled);
assert.deepEqual(ancient.battle.typedAttackRemovals.map(r=>r.effect).sort(),['wide:magical','wide:physical']);
const before=state('a1',[aglaurea,target]);
const open=prepareMapCast(before,{moveId:ancient.id,targetKey:'b1'});
assert.ok(open.used,open.error);
const units=before.units.map(unit=>({...unit,...open.changes.find(row=>row.key===unit.key)?.patch}));
for(const hitOutcome of ['hit','miss']){
  const result=resolvePendingMapCast({...before,units,phase:'cast'},open.cast,{hitOutcome});
  assert.ok(result.used,result.error);
  const enemy=result.changes.find(row=>row.key==='b1').patch;
  assert.ok(enemy.status);
  assert.equal(enemy.status['map-stat:physical-wide'],undefined);
  assert.equal(enemy.status['map-stat:magical-wide'],undefined);
  assert.equal(enemy.status['map-stat:def:down'].delta,-10);
  assert.equal(enemy.status['map-ap-auto-restore'].turns,3);
  assert.equal(effectiveReport({...target,status:enemy.status}).stats['magical-wide'],6);
}

const negate=brawl.mapMoves.find(m=>m.name==='Negation Order');
assert.ok(negate?.battle.effectsFullyModeled);
const support=buildUnit(brawl,'a1','a',0,0);
const buffed=resolveMapAction(state('a1',[support,ally,target]),{moveId:negate.id,targetKey:'a1'});
assert.ok(buffed.used,buffed.error);
for(const key of ['a1','a2'])
 assert.equal(buffed.changes.find(row=>row.key===key).patch.status['map-granted-remove:after:ap-auto-restore'].turns,3);
const active={...ally,...buffed.changes.find(row=>row.key==='a2').patch};
const attack=active.report.moves.find(m=>m.battle.kind==='damage'&&m.battle.normal);
assert.ok(attack);
const adjacent={...target,x:1,y:1};
for(const hitOutcome of ['hit','miss']){
 const result=resolveMapAction(state('a2',[support,active,adjacent]),{moveId:attack.id,targetKey:'b1',hitOutcome});
 assert.ok(result.used,result.error);
 const status=result.changes.find(row=>row.key==='b1')?.patch.status??adjacent.status;
 assert.equal(Boolean(status['map-ap-auto-restore']),hitOutcome==='miss');
 assert.equal(status['map-stat:physical-wide'].delta,32);
}
console.log('Typed removals: Ancient Curse removes only timed wider-area DR even on charged misses; Negation Order grants after-hit AP Auto-Restore removal separately to both eligible units.');
