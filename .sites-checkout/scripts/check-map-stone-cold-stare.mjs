import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(url(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=p=>w.fetch(new Request('https://workshop.test'+p),{DB});
const asset=async p=>(await get('/'+p)).text();
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const commons=url(await asset('calculator-inputs.js'));
const healing=url((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const turns=url((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const build=await readFile('worker/build.mjs','utf8');
const {resolveMapAction,previewMapAction,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {finishFacing}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const find=async unit=>(await(await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const s=(await(await get('/party-formation?unit=UN_FF8_P_SIFR&subjob=JB_FF8_SIFR&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const [snow,mage]=await Promise.all(['UN_F13L_P_SNOW','UN_LW_P_JEDN_04'].map(find));
const id='SK_FF8_SIFR_S_3', move=s.mapMoves.find(x=>x.id===id);
assert.ok(move&&!move.battle.unsupported,JSON.stringify(move?.battle));
assert.deepEqual([move.battle.tp,move.battle.uses,move.battle.effectsFullyModeled],[20,3,false]);
const level=Array.from({length:63},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
level.find(t=>t.x===4&&t.y===1).z=2;
const unit=(r,key,side,x,y=2,extra={})=>({key,side,x,y,z:0,hp:100000,maxHp:100000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:100,move:3,jump:2,facing:'east',status:{},report:{...r,stats:{...r.stats,fai:80,csw:0},moves:r.mapMoves},...extra});
const a=unit(s,'a','a',1),b=unit(snow,'b','b',4),c=unit(mage,'c','a',5),d=unit(snow,'d','b',6), high=unit(snow,'high','b',4,1,{z:2});
const state=(units,activeKey='a',other={})=>({terrain:level,units,activeKey,phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[],...other});
const board=state([a,b,c,d,high]);
const cmd={moveId:id,targetKey:'b'};
const roll={b:'landed',c:'resisted'};
const preview=previewMapAction(board,cmd);
assert.deepEqual(preview.targets.map(t=>[t.key,t.manualStatus?.chance]),[['b',40],['c',40]]);
assert.ok(preview.targets.every(t=>t.buffEffects?.some(label=>label.includes('Physical Dmg Down -20'))));
for(const key of ['a','d','high'])assert.equal(resolveMapAction(board,{...cmd,targetKey:key,statusOutcomes:roll}).used,false);
assert.equal(resolveMapAction(board,cmd).used,false);
const used=resolveMapAction(board,{...cmd,statusOutcomes:roll});
assert.ok(used.used,used.error);
const patch=(key,result=used)=>result.changes.find(x=>x.key===key)?.patch;
const lane='map-stat:physical-damage-down:down';
assert.deepEqual([patch('a').tp,patch('a').uses[id]],[80,1]);
for(const key of ['b','c']){
 const s=patch(key).status;
 assert.equal(s[lane].delta,-20);
 assert.equal(s[lane].turns,3);
 assert.equal(s.slow?.turns,key==='b'?3:undefined);
 assert.equal(patch(key).ct,undefined);
 assert.equal(patch(key).hp,undefined);
}
for(const key of ['d','high'])assert.equal(patch(key),undefined);
const resistant={...b,status:{'map-stat:debuff-res':{delta:45,turns:2}}};
const resistBoard=state([a,resistant,c,d,high]);
const resistPreview=previewMapAction(resistBoard,cmd).targets.find(x=>x.key==='b');
const gauge=resistPreview.statDebuffs?.find(x=>x.name==='Physical Dmg Down');
assert.equal(gauge?.chance,55);
assert.equal(resistPreview.manualStatus.chance,40);
const resisted=resolveMapAction(resistBoard,{...cmd,statusOutcomes:{...roll,['b:'+gauge.key]:'resisted'}});
assert.ok(resisted.used,resisted.error);
assert.equal(patch('b',resisted).status[lane],undefined);
assert.equal(patch('b',resisted).status.slow.turns,3);
const landed=resolveMapAction(resistBoard,{...cmd,statusOutcomes:{b:'resisted',c:'resisted',['b:'+gauge.key]:'landed'}});
assert.ok(landed.used,landed.error);
assert.equal(patch('b',landed).status[lane].delta,-20);
assert.equal(patch('b',landed).status.slow,undefined);
for(const [st,status,reason] of [
 [{}, {slow:{turns:2}}, /Refreshing active Slow/],
 [{casting:[{casterKey:'b'}]}, {}, /pending cast/],
]){
 const trial=resolveMapAction(state([a,{...b,status},c,d,high],'a',st),{...cmd,statusOutcomes:roll});
 assert.equal(trial.used,false);
 assert.match(trial.error,reason);
 assert.deepEqual(trial.changes,[]);
}
const axe=snow.mapMoves.find(v=>v.name==='Brutal Axe'),flame=mage.mapMoves.find(v=>v.name==='Bushido: Flame Vein');
const enemy=unit(s,'e','b',3);
const damage=(attacker,defender,v)=>{
 const result=resolveMapAction(state([attacker,defender],attacker.key),
  {moveId:v.id,targetKey:defender.key,tile:{x:defender.x,y:defender.y},hitOutcome:'hit',statusOutcomes:{[defender.key]:'resisted'}});
 assert.ok(result.used,result.error);
 return result.outcomes.find(x=>x.key===defender.key&&x.hit)?.damage;
};
const attacker={...b,side:'a',x:2}, caster={...c,side:'a',x:2};
const physical=damage(attacker,enemy,axe), magic=damage(caster,enemy,flame);
assert.ok(physical>0&&magic>0);
assert.equal(damage({...attacker,status:patch('b').status},enemy,axe),Math.floor(physical*.8));
assert.equal(damage({...caster,status:patch('c').status},enemy,flame),magic);
assert.equal(damage(attacker,{...enemy,status:patch('b').status},axe),physical);
let later=state([a,{...b,status:patch('b').status},c,d,high]);
for(let n=1;n<=3;n++){
 later=finishFacing({...later,activeKey:'b',phase:'facing',turnStartCt:100,statusTouched:[]},'east');
 assert.equal(later.units.find(x=>x.key==='b').status[lane]?.turns,n<3?3-n:undefined);
}
console.log('Stone-Cold Stare: actual Seifer loadout, one 20 TP payment, independent stat/Slow outcomes, exact outgoing physical damage, unchanged magic and received damage, three turns.');
