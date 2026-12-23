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
const addison=await find('UN_ADSN_P_ADSN');
const soul=addison.mapMoves.find(m=>m.id==='SK_ADSN_ADSN_EN_A_01B');
assert.ok(soul.battle.effectsFullyModeled,'Soul Regram has Courage, after-hit healing and nullification');
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const strike={id:'hit',name:'Guaranteed test strike',mode:'physical',attackType:1,element:0,modifier:100,size:'unit',hits:1,baseStat:'atk',
 formulaKnown:true,weights:[0,0,0],guaranteedHit:true,battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:5},
 targeting:{range:{shape:1,radius:1,height:0}}};
const dispel={...strike,id:'dispel',name:'Guaranteed test strike with pre-damage Dispel',removals:[{operation:'remove',effect:'dispel',timing:'before'}]};
const stats={atk:100,brv:50,fai:97,dex:80,luk:70,hit:0,spd:100,avd:85,def:0,uar:0,asl:0,hp:1000};
const combatant=(key,side,x,y,moves)=>({key,side,x,y,z:0,hp:1000,maxHp:1000,ap:100,maxAp:100,tp:100,maxTp:100,ct:100,agi:100,move:3,jump:1,
 facing:'east',status:{},report:{stats,element:0,moves,basicStats:stats}});
const caster=combatant('a1','a',2,2,addison.mapMoves),friend=combatant('a2','a',3,2,[]),
 enemy=combatant('b1','b',4,2,[strike,dispel]);
const state=(members,key)=>({...createTurnState({terrain,units:members}),phase:'action',activeKey:key,turnStartCt:100});
const patch=(result,key)=>result.changes.find(x=>x.key===key)?.patch;
const before=state([caster,friend,enemy],'a1'), buff=resolveMapAction(before,{moveId:soul.id,targetKey:'a2'});
assert.ok(buff.used,buff.error);
const status=patch(buff,'a2').status;
assert.deepEqual(status.nullifyGuaranteed,{turns:3,source:soul.name});
assert.equal(status['after-hit-heal'].threshold,20);
assert.equal(Boolean(status['after-hit-heal'].inclusive),false);
assert.equal(status['after-hit-heal'].rate,50);
assert.ok(status.courage);
assert.equal(patch(buff,'a1')?.status?.nullifyGuaranteed,undefined);
assert.ok(!resolveMapAction(before,{moveId:soul.id,targetKey:'b1'}).used);
const enemyAim=(id,hitOutcome)=>({moveId:id,targetKey:'a2',...(hitOutcome?{hitOutcome}:{})});
const fight=(hp,statusOverride=status)=>state([caster,{...friend,hp,status:statusOverride},enemy],'b1');
assert.equal(previewMapAction(fight(1000,{}),enemyAim('hit')).targets[0].hitChance,100);
const preview=previewMapAction(fight(1000),enemyAim('hit')).targets[0];
assert.ok(Number.isFinite(preview.hitChance)&&preview.hitChance<100,'falls back to the normal accuracy roll');
const missed=resolveMapAction(fight(1000),enemyAim('hit','miss'));
assert.ok(missed.used,missed.error);
assert.equal(patch(missed,'a2')?.hp??1000,1000);
assert.equal(previewMapAction(fight(1000),enemyAim('dispel')).targets[0].hitChance,100,'direct pre-damage dispel restores Guaranteed Hit');
const withDispel=resolveMapAction(fight(1000),enemyAim('dispel','hit'));
assert.ok(withDispel.used,withDispel.error);
assert.equal(patch(withDispel,'a2').status?.nullifyGuaranteed,undefined);
const measured=resolveMapAction(fight(1000,{}),enemyAim('hit','hit'));
const damage=1000-patch(measured,'a2').hp;
assert.ok(damage>0&&damage<200);
const at=resolveMapAction(fight(200+damage),enemyAim('hit','hit'));
assert.equal(patch(at,'a2').hp,200,'exactly 20% does not trigger');
const below=resolveMapAction(fight(199+damage),enemyAim('hit','hit'));
assert.equal(patch(below,'a2').hp,699,'heals 50% Max HP after crossing below threshold');
assert.equal(patch(below,'a2').status?.['after-hit-heal'],false,'armed heal is consumed once');
let timeline=applyActionResult(before,buff);
for(let turns=2;turns>=0;turns--){
 timeline=finishFacing({...timeline,phase:'facing',activeKey:'a2',turnStartCt:100,moved:false,acted:false,statusTouched:[]},'east');
 assert.equal(timeline.units[1].status.nullifyGuaranteed?.turns,turns||undefined);
}
console.log('Soul Regram: correct recipient; strict 20% one-use recovery; ordinary accuracy instead of Guaranteed Hit; pre-damage dispel; three recipient turns; illegal enemy target rejected.');
