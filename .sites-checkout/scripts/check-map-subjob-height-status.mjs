import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan,damageMoveStatuses}=await import(url(bundle+
  '\nexport {tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,mapDirectEffectPlan,damageMoveStatuses};'));
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const build=await readFile('worker/build.mjs','utf8');
const paths=build.match(/'\/(map-turn-actions\.v\d+\.js)'/);
const fetchText=async path=>(await worker.fetch(new Request('https://workshop.test/'+path),{})).text();
const hp=url((await fetchText('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},statuses:damageMoveStatuses(r,effects),
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const turnAsset=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const turns=url((await fetchText('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {applyActionResult}=await import(url((await fetchText(turnAsset)).replace("'./turn-calculator.js'",JSON.stringify(turns))));
const unit=(key,side,x,y,z,move,status={},res=0)=>({key,side,x,y,z,hp:500,maxHp:5000,ct:100,move:3,agi:65,jump:1,turns:0,
  facing:'east',status,tp:100,maxTp:100,ap:50,maxAp:100,report:{stats:{mag:100,fai:50,hp:5000,cda:res,ccf:0},moves:move?[move]:[]}});
const state=(units,casting=[])=>({units,activeKey:units[0].key,phase:'action',casting,tick:0,statusTouched:[],log:[],evocation:{a:0,b:0},
 terrain:Array.from({length:49},(_,i)=>{const x=i%7,y=Math.floor(i/7),u=units.find(u=>u.x===x&&u.y===y);return {x,y,z:u?.z??units[0].z};})});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
function heightRun(id,z,res=0){
 const move=compile(id);
 assert.equal(move.battle.kind,'status',id);
 assert.equal(move.battle.tileAim,true,id);
 assert.ok(move.battle.unmodeledEffects.includes('Reflect on this status spell'));
 const a=unit('a','a',0,1,z,move), b=unit('b','b',3,1,z,null,{disable:{turns:1}},res);
 const c=unit('c','a',3,2,z+1,null), far=unit('far','b',0,0,z,null);
 const cast={id:1,casterKey:'b',dueTick:9,name:'Reserved spell'};
 const board=state([a,b,c,far],[cast]),cmd={moveId:id,tile:{x:3,y:1}};
 const forecast=previewMapAction(board,cmd),by=Object.fromEntries(forecast.targets.map(t=>[t.key,t]));
 assert.deepEqual(Object.keys(by).sort(),['b','c']);
 assert.equal(by.b.manualStatus.chance,(z>0?35:15)-res);
 assert.equal(by.c.manualStatus.chance,15);
 const good=resolveMapAction(board,{...cmd,statusOutcomes:{b:'landed',c:'resisted'}});
 assert.ok(good.used,good.error);
 assert.equal(patch(good,'a').tp,68);
 assert.equal(patch(good,'b').status.disable.turns,3);
 assert.equal(patch(good,'c'),undefined);
 const battle=applyActionResult(board,good);
 assert.deepEqual(battle.casting,[]);
 assert.match(battle.log.at(-1),/canceled by Disable/);
 assert.equal(battle.units.find(x=>x.key==='b').tp,b.tp);
 const bad=resolveMapAction(board,{...cmd,statusOutcomes:{b:'resisted',c:'landed'}});
 assert.ok(bad.used,bad.error);
 assert.equal(patch(bad,'b'),undefined);
 assert.equal(patch(bad,'c').status.disable.turns,3);
 const next=applyActionResult({...board,units:[a,{...b,status:{}},c,far]},bad);
 assert.equal(next.casting.length,1);
 const longer=resolveMapAction({...board,units:[a,{...b,status:{disable:{turns:4}}},c,far]},{
   ...cmd,statusOutcomes:{b:'landed',c:'resisted'}
 });
 assert.ok(longer.used,longer.error);
 assert.equal(patch(longer,'b').status.disable.turns,4);
}
heightRun('SK_LW_CAL_S_3',3,5);
heightRun('SK_LW_CAL_S_3',0);
heightRun('SK_LW_CAL_S_3_B',2);
for(const id of ['SK_LW_MMC_S_3','SK_LW_MST_S_3']){
 const move=compile(id);
 const a=unit('a','a',2,2,0,move),b=unit('b','b',2,3,0,null),c=unit('c','a',2,1,0,null);
 const board=state([a,b,c]),cmd={moveId:id,targetKey:'a'};
 const p=previewMapAction(board,cmd);
 assert.deepEqual(p.targets.map(x=>x.key).sort(),['b','c']);
 assert.equal(p.targets.every(x=>x.manualStatus.turns===3),true);
 const result=resolveMapAction(board,{...cmd,statusOutcomes:{b:'landed',c:'resisted'}});
 assert.ok(result.used,result.error);
 assert.equal(patch(result,'b').status.confusion.turns,3);
 assert.equal(patch(result,'c'),undefined);
 assert.equal(patch(result,'a').tp,70);
}
console.log('Verified Height Disable selected panel, per-recipient chance, refresh and paid-cast cancellation; Confusing Staff and Diffusive Perplexity apply from the caster footprint without affecting the caster.');
