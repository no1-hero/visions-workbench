import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,damageMoveStatuses}=await import(url(bundle+
  '\nexport {tableData,workshopHealingAction,mapBattleAbilityMeta,mapBattleSupport,damageMoveStatuses};'));
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const build=await readFile('worker/build.mjs','utf8');
const paths=build.match(/'\/(map-turn-actions\.v\d+\.js)'/);
const fetchText=async path=>(await worker.fetch(new Request('https://workshop.test/'+path),{})).text();
const hp=url((await fetchText('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await fetchText('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction}=await import(url(
  (await fetchText(paths[1])).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(url(await fetchText('damage-calc.map-parity-v4.js'))))));
function compile(id){
  const r=skills[id],d=r.data,meta=mapBattleAbilityMeta(d,d.eff_type===4?'buff':null);
  const support=mapBattleSupport(r,d,effects,meta,skills);
  return {id,name:r.name,record:r,model:support,battle:{...meta,...support},
    targeting:{range:{shape:d.range_s??0,radius:d.range_l??0,height:d.range_h??0,minimum:d.range_m??0},
      area:{shape:d.eff_s??0,radius:d.eff_l??0,height:d.eff_h??0},maxTargets:d.selectable_target_num??null}};
}

const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));

const body=(key,side,x,y,m,res=0)=>({key,side,x,y,z:0,hp:800,maxHp:800,ct:100,tp:100,maxTp:100,
 ap:40,maxAp:100,status:{},report:{basicStats:{atk:100,mag:100},stats:{fai:97,csl:res,atk:100,mag:100,mov:3},moves:m?[m]:[]}});
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const id='SK_LW_PSI_S_4', m=compile(id);
assert.deepEqual(m.battle.manualStatus,{key:'sleep',name:'Sleep',turns:3});
assert.equal(m.battle.effectsFullyModeled,false);
m.statuses=damageMoveStatuses(m.record,effects);
const a=body('a','a',1,2,m), b=body('b','b',2,2), c=body('c','a',2,3), d=body('d','b',3,3);
const state={units:[a,b,c,d],terrain,activeKey:'a',phase:'action',casting:[]};
const action={moveId:id,tile:{x:2,y:2},statusOutcomes:{b:'landed',c:'resisted'}};
const view=previewMapAction(state,action);
assert.deepEqual(view.targets.map(u=>u.key),['b','c']);
assert.equal(view.targets[0].manualStatus.chance,null);
assert.equal(view.targets[0].manualStatus.reason,'Variable rate not verified');
const result=resolveMapAction(state,action);
assert.ok(result.used,result.error);
assert.equal(patch(result,'a').tp,82); assert.equal(patch(result,'a').uses[id],1);
assert.deepEqual(patch(result,'b').status.sleep,{turns:3,source:m.name});
assert.equal(patch(result,'c')?.status?.sleep,undefined);
assert.equal(patch(result,'d'),undefined);
assert.ok(!resolveMapAction(state,{...action,statusOutcomes:{c:'resisted'}}).used,'manual result required');
const elevated={...state,terrain:terrain.map(p=>p.x===2&&p.y===3?{...p,z:1}:p)};
assert.deepEqual(previewMapAction(elevated,action).targets.map(u=>u.key),['b']);
const emptyTile={...action,tile:{x:3,y:2},statusOutcomes:{b:'resisted',d:'resisted'}};
assert.ok(battleActionOptions(state)[0].aimTiles.some(t=>t.x===3&&t.y===2));
assert.ok(resolveMapAction(state,emptyTile).used);
const immune={...state,units:[a,{...b,status:{'map-immunity:csl':{turns:3}}},c,d]};
assert.equal(previewMapAction(immune,action).targets.find(x=>x.key==='b').manualStatus.chance,0);
assert.ok(!resolveMapAction(immune,action).used,'explicit landed outcome cannot override immunity');
console.log('Rejuvenation: selected cross, mixed sides excluding caster, exact 18 TP/use, three-turn Sleep and immunity pass; variable rate left open.');
