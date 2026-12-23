import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {default:worker}=await import('data:text/javascript;base64,'+(await readFile('dist/server/index.js')).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const response=await get('/party-formation?'+new URLSearchParams({unit:'UN_LW_P_SAKR',mode:'4',view:'damage-inputs',battle:'map'}));
assert.equal(response.status,200);
const {attacker}=await response.json(), move=attacker.mapMoves.find(m=>m.id==='SK_LW_EC_SAKR_C_01C');
assert.equal(move?.name,"Quick Thunder's Light");
assert.ok(move.damageState.rules.some(rule=>rule.op==='any'&&rule.value===60));
const tmp=await mkdtemp(join(tmpdir(),'map-conditional-'));
try{
  await writeFile(join(tmp,'package.json'),'{"type":"module"}');
  for(const name of ['map-turn-actions.js','battle-calculators.js','battle-critical-math.js','calculator-inputs.js'])
    await writeFile(join(tmp,name),await readFile(new URL('../worker/'+name,import.meta.url)));
  const damage=await get('/damage-calc.map-parity-v3.js');
  assert.equal(damage.status,200);
  await writeFile(join(tmp,'damage-calc.map-parity-v3.js'),await damage.text());
  const {battleActionOptions,previewMapAction,resolveMapAction,previewPendingMapCast,resolvePendingMapCast,liveMapDamageState}=await import(pathToFileURL(join(tmp,'map-turn-actions.js')));
  const terrain=Array.from({length:5},(_,x)=>({x,y:0,z:0}));
  const actor={key:'a1',side:'a',x:0,y:0,hp:500,maxHp:1000,ap:100,tp:50,report:{...attacker,moves:[move]}};
  const defender={key:'b1',side:'b',x:1,y:0,hp:10000,maxHp:10000,facing:'west',
    report:{stats:{hp:10000,fai:97,mnd:0,ama:0,eth:0,uar:0,aar:0,spd:60,luk:100,avd:0}}};
  const fallen={key:'a2',side:'a',x:3,y:0,hp:0};
  const state=status=>({activeKey:'a1',phase:'action',terrain,units:[actor,{...defender,status},fallen]});
  const action={moveId:move.id,targetKey:'b1',hitOutcome:'hit'};
  const cold=state({}), hasted=state({haste:2}), apRestore=state({'map-ap-auto-restore':{turns:2,rate:20}});
  for(const scenario of [cold,hasted,apRestore]){
    const offered=battleActionOptions(scenario).find(row=>row.id===move.id);
    assert.equal(offered.disabled,false,offered.reason);
    const out=previewMapAction(scenario,action);
    assert.ok(out.targets[0].damage>0,out.targets[0].forecastError);
    const actionResult=resolveMapAction(scenario,action);
    assert.equal(actionResult.used,true,actionResult.error);
    const release=actionResult.cast?{...scenario,phase:'cast'}:null;
    const resolved=release?resolvePendingMapCast(release,actionResult.cast,{hitOutcome:'hit'}):actionResult;
    assert.equal(resolved.outcomes.find(row=>row.hit===true)?.damage,out.targets[0].damage,resolved.error);
    if(release)assert.equal(previewPendingMapCast(release,actionResult.cast).targets[0].damage,out.targets[0].damage);
  }
  const baseline=previewMapAction(cold,action).targets[0], withHaste=previewMapAction(hasted,action).targets[0];
  assert.ok(withHaste.damage>baseline.damage);
  assert.equal(withHaste.calculation.modifier-baseline.calculation.modifier,60);
  assert.equal(withHaste.hits.reduce((a,b)=>a+b,0),withHaste.damage);
  assert.match(withHaste.forecastNotes.join(' '),/\+60 damage modifier/);
  assert.doesNotMatch(baseline.forecastNotes.join(' '),/Conditions not included/);
  assert.equal(previewMapAction(apRestore,action).targets[0].damage,withHaste.damage,'either status triggers once');
  const stripped=liveMapDamageState(hasted,actor,hasted.units[1],move,[defender],{haste:false});
  assert.equal(stripped.bonus,0,'a removed Haste is not present at damage time');
  const both=state({haste:2,apAutoRestore:true});
  assert.equal(liveMapDamageState(both,actor,both.units[1],move,[defender],{haste:true}).bonus,60);
  const live=liveMapDamageState(cold,actor,defender,{battle:{targetSide:'enemy'},damageState:{unresolved:[],rules:[
    {key:'hpMissing',label:'Missing HP',op:'percent',max:100,value:80},
    {key:'koAllies',label:'KO allies',op:'ramp',max:2,value:40},
    {key:'distance',label:'Range',op:'beyond',max:5,start:0,value:5},
    {key:'hitsTaken',label:'Hits taken',op:'ramp',max:5,value:20},
  ]}},[defender]);
  assert.equal(live.bonus,65);
  assert.deepEqual(live.missing,[]);
}finally{await rm(tmp,{recursive:true,force:true});}
console.log("Quick Thunder's Light shares live conditions and damage across forecast and resolution.");
