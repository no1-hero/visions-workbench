import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const calculator=(await readFile(new URL('../worker/turn-calculator.js',import.meta.url),'utf8'))
  .replace(/^import[^\n]+\n/,'');
const {HASTE_RATE,simulateTurns,ticksToTurn}=await import('data:text/javascript;base64,'+Buffer.from(calculator).toString('base64'));
const growth=JSON.parse(await readFile(new URL('../worker/permanent-job-data.json',import.meta.url),'utf8')).records;
const weight=growth.UN_LW_P_BRWL.jobs.reduce((n,j)=>n+j.values.spd*j.weight,0);
const basic=raw=>raw+Math.floor(raw*weight/1e6);
assert.equal(basic(35),53);
assert.equal(basic(36),55);
assert.equal(basic(37),56);
assert.equal(ticksToTurn(basic(35)),19);
assert.equal(ticksToTurn(basic(36)),19);
assert.equal(ticksToTurn(basic(37)),18);
const decision=JSON.parse(await readFile(new URL('../docs/bsu-approved-agi-amendment.json',import.meta.url),'utf8'));
assert.deepEqual(decision.rows.map(({unitId,originalBaseline,approved})=>[unitId,originalBaseline,approved]),[['UN_LW_P_BRWL',35,37]]);
assert.ok(decision.rows.every(row=>row.approved>=row.originalBaseline));
assert.equal(decision.doNotBuild.find(x=>x.unit==='King Bradley').keepCt,20);
assert.equal(HASTE_RATE,1.42);
const scenarios=[
  ['Natural, move + act',0,'normal',100,0],
  ['Opening Haste, move + act',0,'haste',100,0],
  ['Opening Haste, act only',0,'haste',80,0],
  ['Opening Haste, act only, +15 AGI both',15,'haste',80,0],
  ['Opening Haste, act only, +30 AGI both',30,'haste',80,0],
  ['Opening Haste, act only, +15 AGI both and +10 fast CT',15,'haste',80,10],
];
function result(fast, slow, [name, offset, status, spend, start]){
  const e=simulateTurns({combatants:[{name:'fast',agi:fast+offset,status,start,spend},
    {name:'slow',agi:slow+offset,status:'normal',start:0,spend:100}],limit:65,carry:true});
  const at=(name,turn)=>e.findIndex(r=>r.name===name&&r.turn===turn);
  const first=e[at('fast',1)],second=e[at('fast',2)],response=e[at('slow',1)];
  const lap=at('fast',2)<at('slow',1);
  return {scenario:name,fastBasic:fast,slowBasic:slow,fastEffectiveAgi:fast+offset,slowEffectiveAgi:slow+offset,
    hasteRate:status==='haste'?HASTE_RATE:1,fastStartCt:start,fastCtSpend:spend,
    fastFirstTick:first.tick, fastSecondTick:second.tick,slowFirstTick:response.tick,lap,
    fastSecondCt:+second.ct.toFixed(3),slowFirstCt:+response.ct.toFixed(3)};
}
const rows=scenarios.flatMap(s=>[67,69].flatMap(f=>[53,55,56,58].map(v=>result(f,v,s))));
for(const fast of [67,69]){
  assert.equal(result(fast,53,scenarios[0]).lap,false);
  assert.equal(result(fast,53,scenarios[1]).lap,false);
  assert.equal(result(fast,53,scenarios[2]).lap,true);
  assert.equal(result(fast,56,scenarios[2]).lap,false);
}
assert.equal(result(67,55,scenarios[2]).lap,false,'55 wins this same-tick CT tie case, but still acts on tick 19');
assert.equal(result(69,55,scenarios[2]).lap,true,'55 does not answer the 69 stress case');
assert.equal(result(69,56,scenarios[5]).lap,true,'starting CT plus Haste is a separate lever');
// Two turns only: subtracting a one-time post-action refund from the first
// CT spend is equivalent when CT overflow is retained. Do not reuse past T2.
const bradley=(responseAgi,refund)=>result(64,responseAgi,['Opening Haste + first-action CT refund',0,'haste',80-refund,0]);
const bradleyCases=[53,56,58].flatMap(agi=>[0,15,20].map(refund=>({refund,...bradley(agi,refund)})));
assert.deepEqual([bradley(56,20).fastSecondTick,bradley(56,20).slowFirstTick,bradley(56,20).lap],[18,18,true]);
assert.deepEqual([bradley(56,15).fastSecondTick,bradley(56,15).slowFirstTick,bradley(56,15).lap],[19,18,false]);
assert.equal(bradley(53,15).lap,true);
assert.equal(bradley(58,20).lap,false);
console.log(JSON.stringify({bradleyCases,bronwell:{baselineRaw:35,baselineBasic:53,intermediateRaw:36,intermediateBasic:55,candidateRaw:37,candidateBasic:56},rows},null,2));
