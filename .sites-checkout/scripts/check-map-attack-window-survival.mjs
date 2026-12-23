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
const {resolveMapAction,resolvePendingMapCast,previewMapAction}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async(unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const {createTurnState,advanceBattle,finishFacing,applyActionResult}=await import(mod((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1])).replace("'./turn-calculator.js'",JSON.stringify(mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))))))));
const [addison,sterne,joker]=await Promise.all([find('UN_ADSN_P_ADSN'),find('UN_LW_P_STRN_10'),find('UN_PRS5_P_JOKT')]);
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const combatant=(report,key,side,x,y,stats={},status={})=>({key,side,x,y,z:0,hp:9000,maxHp:9000,ap:100,maxAp:100,tp:100,maxTp:100,ct:100,agi:100,move:3,jump:1,
 facing:'east',status,report:{...report,stats:{...report.stats,atk:1200,mag:1200,brv:50,fai:97,...stats},moves:report.mapMoves}});
const active=(c,a,b)=>({...createTurnState({terrain,units:[c,a,b]}),phase:'action',activeKey:c.key,turnStartCt:100});
const patch=(result,key)=>result.changes.find(x=>x.key===key)?.patch;
const fake=addison.mapMoves.find(m=>m.name==='Rhythmic Fake');
assert.ok(fake?.battle.effectsFullyModeled,'all Rhythmic Fake rows are modeled');
assert.deepEqual(fake.battle.actionLocalDefenseBreaks.map(r=>[r.key,r.amount]),[['sprDown',30]]);
const caster=combatant(addison,'a1','a',2,2), ally=combatant(sterne,'a2','a',1,2),
 target=combatant(joker,'b1','b',3,2,{mnd:55});
const before=active(caster,ally,target), aim={moveId:fake.id,targetKey:'b1',hitOutcome:'hit'};
const hit=resolveMapAction(before,aim);
assert.ok(hit.used,hit.error);
const noBreak={...fake,down:{},battle:{...fake.battle,actionLocalDefenseBreaks:[]}};
const control={...caster,report:{...caster.report,moves:[noBreak]}};
const normal=resolveMapAction(active(control,ally,target),aim);
assert.ok(normal.used,normal.error);
assert.ok(patch(hit,'b1').hp<patch(normal,'b1').hp,'timing-local SPR break affects real damage');
assert.ok(!Object.keys(patch(hit,'b1').status??{}).some(k=>k.includes('map-stat:mnd')));
const miss=resolveMapAction(before,{...aim,hitOutcome:'miss'});
assert.ok(miss.used,miss.error);
assert.equal(patch(miss,'b1')?.hp??9000,9000);
assert.ok(!Object.keys(patch(miss,'b1')?.status??{}).some(k=>k.includes('map-stat:mnd')));
assert.ok(!resolveMapAction(active(caster,ally,{...target,x:6,y:6}),aim).used,'out-of-range target is illegal');

const art=sterne.mapMoves.find(m=>m.id==='SK_LW_STRN_10_S_2');
assert.equal(art.battle.effectsFullyModeled,false,'Courage does not count as the follow-up or the HP-triggered rider');
const lion=combatant(sterne,'a1','a',2,2);
const shishi=active(lion,ally,target);
const shield=resolveMapAction(shishi,{moveId:art.id,targetKey:'a2'});
assert.ok(shield.used,shield.error);
assert.equal(patch(shield,'a2').status.courage.turns,4);
assert.equal(patch(shield,'a1')?.status?.courage,undefined);
assert.ok(!resolveMapAction(shishi,{moveId:art.id,targetKey:'a1'}).used,'other-ally only');
let timeline=applyActionResult(shishi,shield);
for(let turns=3;turns>=0;turns--){
 timeline=finishFacing({...timeline,phase:'facing',activeKey:'a2',turnStartCt:100,moved:false,acted:false,statusTouched:[]},'east');
 assert.equal(timeline.units[1].status.courage?.turns,turns||undefined);
}
const survive=joker.mapMoves.find(m=>m.id==='SK_PRS5_JOKT_M_3');
const thief=combatant(joker,'a1','a',2,2), team=active(thief,ally,target);
const resolve=resolveMapAction(team,{moveId:survive.id,targetKey:'a1'});
assert.ok(resolve.used,resolve.error);
assert.equal(survive.battle.effectsFullyModeled,false,'Reraise does not stand in for the missing barrier');
assert.deepEqual(patch(resolve,'a1').status.reraise,{rate:25,turns:3,source:survive.name});
assert.equal(patch(resolve,'a2')?.status?.reraise,undefined);
console.log('Rhythmic Fake uses its SPR break only in that hit. Shishi Courage resolves on the chosen ally, lasts four turns, and rejects self. Joker Reraise resolves only on the caster. Remaining riders stay partial.');
