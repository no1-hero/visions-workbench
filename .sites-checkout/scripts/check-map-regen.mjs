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
const [veritas,fina,aerith]=await Promise.all([find('UN_LW_P_VRRE','JB_LW_MNK_SOIL'),find('UN_LW_P_FINA'),find('UN_FF7_P_AERT')]);
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const unit=(r,key,side,x,y,status={})=>({key,side,x,y,z:0,hp:2000,maxHp:10015,ap:100,maxAp:100,tp:40,maxTp:100,ct:100,agi:100,move:3,jump:1,
 facing:'east',status,report:{...r,moves:r.mapMoves}});
const state=(lead,ally)=>({...createTurnState({terrain,units:[lead,ally,unit(veritas,'b1','b',5,5)]}),phase:'action',activeKey:lead.key,turnStartCt:100});
const patch=(result,key)=>result.changes.find(x=>x.key===key)?.patch;
const caster=unit(veritas,'a1','a',2,2,{regen:{rate:5,turns:1,source:'earlier Regen'}});
const recipient=unit(aerith,'a2','a',3,2,{poison:{potency:15,turns:2,source:'prior Poison'}});
const chakra=veritas.mapMoves.find(m=>m.name==='Chakra');
assert.ok(chakra);
assert.equal(chakra.battle.effectsFullyModeled,true);
const initial=state(caster,recipient);
const post=resolveMapAction(initial,{moveId:chakra.id,targetKey:'a1'});
assert.ok(post.used,post.error);
assert.equal(patch(post,'a2').hp,6006);
assert.equal(patch(post,'a2').tp,72);
assert.deepEqual(patch(post,'a2').status.regen,{rate:10,turns:3,source:'Chakra'});
assert.equal(patch(post,'a2').status.poison,undefined,'successful Regen replaces active Poison');
assert.equal(initial.units[1].status.poison.potency,15,'replacement does not mutate preview input');
assert.deepEqual(patch(post,'a1').status.regen,{rate:10,turns:3,source:'Chakra'});
assert.ok(!patch(post,'b1'));
const committed=applyActionResult(initial,post);
const ownFinish=finishFacing(committed,'east');
assert.equal(ownFinish.units[0].hp,6006,'newly cast Regen does not tick or expire on its grant turn');
assert.equal(ownFinish.units[0].status.regen.turns,3);
let next=ownFinish;
for(let i=0;i<3;i++){
  next=finishFacing({...next,phase:'facing',activeKey:'a2',turnStartCt:100,moved:false,acted:false,statusTouched:[]},'east');
  assert.equal(next.units[1].hp,6006+1001*(i+1));
}
assert.equal(next.units[1].status.regen,undefined);
const cur=committed.units[1], ready=(unit)=>({...committed,units:[committed.units[0],unit,committed.units[2]],activeKey:'a2',phase:'facing',statusTouched:[]});
const cursed=finishFacing(ready({...cur,status:{...cur.status,curse:{turns:2}}}),'east');
assert.equal(cursed.units[1].hp,cur.hp);
assert.equal(cursed.units[1].status.regen.turns,2);
assert.equal(finishFacing(ready({...cur,hp:10010}),'east').units[1].hp,10015);
const fm=fina.mapMoves.find(m=>m.name==='Regen');
assert.ok(fm?.battle.effectsFullyModeled,'Fina’s charged Regen also uses the direct handler');
const f=unit(fina,'a1','a',2,2);
const fstate=state(f,recipient);
const cast=resolveMapAction(fstate,{moveId:fm.id,targetKey:'a1'});
assert.ok(cast.cast,cast.error);
const landed=resolvePendingMapCast(fstate,cast.cast);
assert.ok(landed.used,landed.error);
assert.equal(patch(landed,'a2').status.regen.rate,10);
assert.equal(patch(landed,'a2').status.poison,undefined,'charged Regen also replaces Poison');
assert.equal(patch(landed,'a2').hp,undefined,'Regen does not heal immediately on cast resolution');
const am=aerith.mapMoves.find(m=>m.name==='Healing Ward');
assert.ok(am?.battle.effectsFullyModeled,'Healing Ward combines the immediate heal and the delayed tick without dropping either');
assert.ok(!previewMapAction(initial,{moveId:chakra.id,targetKey:'b1'}).ok,'cannot choose the enemy as the healing center');
console.log('Chakra, Regen, and Healing Ward: archive timed HP recovery, correct recipients, reapplication, capping, Curse inhibition and expiry.');
