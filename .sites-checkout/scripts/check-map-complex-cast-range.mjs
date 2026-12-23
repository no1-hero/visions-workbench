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
const {battleActionOptions,previewMapAction,resolveMapAction,mapPossibleAttacks,resolvePendingMapCast}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const [addison,cloud,luartha]=await Promise.all([
  'UN_ADSN_P_ADSN','UN_FF7_P_CLUD','UN_LW_P_LATH'
].map(unit=>member({unit})));
const tile=(x,y,z=0)=>({x,y,z});
const field=Array.from({length:81},(_,i)=>tile(i%9,Math.floor(i/9)));
const stub=(key,side,x,y,hp=5000)=>({key,side,x,y,hp,maxHp:5000,ap:100,maxAp:100,tp:100,maxTp:100,
  report:{stats:{hp:5000,atk:500,mag:500,brv:97,fai:97},moves:[]}});
const state=(m,move,units,terrain=field)=>({phase:'action',activeKey:'caster',terrain,units:[
  {...stub('caster','a',4,5),report:{...m,moves:[move]}},...units]});
const keys=preview=>preview.targets.map(row=>row.key).sort();
const attacks=(r)=>{assert.ok(r.outcomes,JSON.stringify(r));return r.outcomes.filter(row=>row.hit).map(row=>row.key).sort();};
const normal=addison.mapMoves.find(m=>m.name==='Normal Attack');
const normalState=state(addison,normal,[stub('diag','b',5,4),stub('side','b',4,4),stub('far','b',4,3)]);
assert.equal(normal.targeting.range.shape,2);
assert.deepEqual(battleActionOptions(normalState)[0].targets.map(row=>row.key),['diag','side']);
assert.deepEqual(attacks(resolveMapAction(normalState,{moveId:normal.id,targetKey:'diag',hitOutcome:'hit'})),['diag']);
// At larger radius, shape 2 has crosswise strips, not a filled square.
const larger={...normal,targeting:{...normal.targeting,range:{shape:2,radius:3,height:1}}};
const largerState=state(addison,larger,[stub('corner','b',6,3),stub('strip','b',5,2),stub('middle','b',4,2)]);
assert.deepEqual(battleActionOptions(largerState)[0].targets.map(row=>row.key),['strip','middle']);

const wedge=cloud.mapMoves.find(m=>m.name==='Blade Burst');
assert.equal(wedge.targeting.range.shape,13);
assert.equal(wedge.size,'area');
const wedgeUnits=[stub('axis','b',4,4),stub('shoulder','b',3,3),stub('edge','b',6,2),
  stub('far','b',4,1),stub('off','b',6,3),stub('tall','b',2,2),stub('ally','a',5,3)];
const wedgeState=state(cloud,wedge,wedgeUnits,field.map(t=>t.x===2&&t.y===2?{...t,z:5}:t));
const wedgeAim={moveId:wedge.id,targetKey:'shoulder'};
assert.deepEqual(keys(previewMapAction(wedgeState,wedgeAim)),['ally','axis','edge','shoulder']);
const wedgeResult=resolveMapAction(wedgeState,{...wedgeAim,hitOutcome:'hit'});
assert.deepEqual(attacks(wedgeResult),['ally','axis','edge','shoulder']);
assert.equal(wedgeResult.changes.find(x=>x.key==='caster').patch.ap,100-wedge.battle.ap);
assert.equal(wedgeResult.changes.find(x=>x.key==='caster').patch.uses[wedge.id],1);
assert.ok(mapPossibleAttacks({...wedgeState,units:wedgeState.units.map(x=>({...x,side:x.side==='a'?'b':'a'}))},'edge').attackers
  .some(x=>x.attacks.some(m=>m.id===wedge.id)));

const split=luartha.mapMoves.find(m=>m.name==='Split Shot');
assert.equal(split?.targeting.range.shape,11);
assert.equal(split.size,'area');
const splitUnits=[stub('diagonal','b',3,4),stub('left','b',3,3),stub('right','a',5,2),
  stub('middle','b',4,3),stub('far','b',3,1),stub('outer','b',2,2)];
const splitState=state(luartha,split,splitUnits);
assert.ok(battleActionOptions(splitState)[0].aimTiles.some(row=>row.x===4&&row.y===4));
const wingAim={moveId:split.id,tile:{x:4,y:4}};
assert.deepEqual(keys(previewMapAction(splitState,wingAim)),['diagonal','left','right']);
assert.deepEqual(attacks(resolveMapAction(splitState,{...wingAim,hitOutcome:'hit'})),['diagonal','left','right']);
assert.deepEqual(keys(previewMapAction(splitState,{moveId:split.id,targetKey:'left'})),['diagonal','left','right']);
assert.equal(resolveMapAction(splitState,{moveId:split.id,targetKey:'diagonal',hitOutcome:'hit'}).used,false,
  'The ambiguous first-row diagonal never rotates the attack without explicit directional aim');
assert.equal(resolveMapAction(splitState,{moveId:split.id,targetKey:'middle',hitOutcome:'hit'}).used,false,
  'The centerline is not an affected target');
console.log('Archive-backed diagonal single targets, wedges, split lanes, legal orientation, cost and height checked.');
