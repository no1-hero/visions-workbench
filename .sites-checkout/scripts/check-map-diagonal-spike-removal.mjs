import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const uri=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,mapDiagonalDrainSpikeBreak} = await import(uri(bundle+'\nexport {tableData,mapDiagonalDrainSpikeBreak};'));
const skills=await tableData('abilities');
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const asset=async path=>(await get('/'+path)).text();
const main=(await readFile('worker/build.mjs','utf8')).match(/'\/(map-turn-actions\.v\d+\.js)'/)[1];
const calc=uri(await asset('damage-calc.map-parity-v4.js'));
const healing=uri((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(uri(await asset('calculator-inputs.js')))));
const {previewMapAction,resolveMapAction}=await import(uri((await asset(main)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc)).replace("'./battle-calculators.js'",JSON.stringify(healing))));
const terrain=Array.from({length:81},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
const unit=(key,side,x,y)=>({key,side,x,y,z:0,hp:64000,maxHp:64000,ct:100,tp:100,maxTp:100,ap:100,maxAp:100,status:{},
 report:{basicStats:{atk:100,mag:100},stats:{hp:64000,fai:97,brv:97,atk:100,mag:100,def:0,mnd:0,hit:100,dex:100,luk:100,avd:0,mov:3},moves:[]}});
const ready={kind:'damage',cast:'instant'};
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
const damage=(r,k)=>r.outcomes.find(x=>x.key===k)?.damage;
const splashId='SK_LW_ELSR_02_EN_A_01';
const splashRaw=skills[splashId];
assert.equal(mapDiagonalDrainSpikeBreak(splashRaw,splashRaw.data,ready),null,'do not guess drain metadata');
const drainReady={...ready,hpDrainPercent:50};
assert.equal(mapDiagonalDrainSpikeBreak(splashRaw,splashRaw.data,drainReady),'physical');
for(const fields of [{eff_dst:1},{eff_dst:2},{eff_l:2},{eff_s:2},{eff_type:2},{line:2},{timing:4}]){
 assert.equal(mapDiagonalDrainSpikeBreak(splashRaw,{...splashRaw.data,...fields},drainReady),null,JSON.stringify(fields));
}
assert.equal(mapDiagonalDrainSpikeBreak(splashRaw,splashRaw.data,{...ready,hpDrainPercent:60}),null,'requires matching raw drain');
const elsie=(await(await get('/party-formation?unit=UN_LW_P_ELSR_02&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const splashMove=elsie.mapMoves.find(x=>x.id===splashId);
assert.equal(splashMove.battle.preDamageSpikeBreak,'physical');
assert.equal(splashMove.battle.hpDrainPercent,50);
assert.deepEqual([splashMove.targeting.area.shape,splashMove.targeting.area.radius],[5,1]);
assert.ok(splashMove.damageState.rules.some(r=>r.key==='actions'&&r.op==='multiple'&&r.divisor===3&&r.value===60));
const status=(scope='physical')=>({'map-spikes':{scope,reduction:85,returnRate:40,hits:2}});
const board=terrain.map(t=>({...t,z:t.x===4&&t.y===2?2:0}));
const splashState=(count,extra={})=>({terrain:board,phase:'action',activeKey:'caster',casting:[],units:[
 {...unit('caster','a',2,3),hp:52000,actionCount:count,report:{...elsie,moves:[splashMove]},...extra},
 {...unit('center','b',5,3),status:status()},
 {...unit('diagonal','b',6,2),status:status()},
 {...unit('wrong','a',6,4),status:status('magical')},
 {...unit('cardinal','b',5,4),status:status()},
 {...unit('tall','b',4,2),z:2,status:status()}
]});
const splashAim={moveId:splashId,targetKey:'center',hitOutcomes:{center:'hit',diagonal:'miss',wrong:'miss'}};
const previewOrd=previewMapAction(splashState(1),splashAim);
const previewThird=previewMapAction(splashState(2),splashAim);
assert.deepEqual(previewThird.targets.map(x=>x.key).sort(),['center','diagonal','wrong']);
const regular=resolveMapAction(splashState(1),splashAim),third=resolveMapAction(splashState(2),splashAim);
const following=resolveMapAction(splashState(3),splashAim);
for(const x of [regular,third,following]){
 assert.ok(x.used,x.error);
 assert.ok(damage(x,'center')>0);
 assert.equal(patch(x,'caster').hp,52000+Math.floor(damage(x,'center')/2),'existing 50% drain, no recovery for a miss');
 assert.equal(patch(x,'caster').ap,75);
 assert.equal(patch(x,'caster').uses[splashId],1);
 for(const key of ['center','diagonal']){
  assert.equal(patch(x,key)?.status['map-spikes'],undefined);
  assert.ok(x.outcomes.some(o=>o.key===key&&o.impact?.removed?.some(r=>r.timing==='before'&&r.name==='Physical Spikes')));
 }
 for(const key of ['wrong','cardinal','tall'])assert.equal(patch(x,key),undefined,key);
}
assert.ok(previewThird.targets.find(x=>x.key==='center').damage>previewOrd.targets.find(x=>x.key==='center').damage);
assert.ok(damage(third,'center')>damage(regular,'center'));
assert.equal(damage(following,'center'),damage(regular,'center'),'power increase is every third action, not permanent');
const allMiss=resolveMapAction(splashState(2),{...splashAim,hitOutcomes:{...splashAim.hitOutcomes,center:'miss'}});
assert.ok(allMiss.used,allMiss.error);
assert.equal(patch(allMiss,'caster')?.hp,undefined);
assert.equal(patch(allMiss,'center')?.status['map-spikes'],undefined);
const allSpike=resolveMapAction({...splashState(2),units:splashState(2).units.map(u=>u.key==='center'?{...u,status:status('all')}:u)},splashAim);
assert.equal(allSpike.used,false,'typed destruction against all-damage Spikes stays unverified');
assert.deepEqual(allSpike.changes,[]);
console.log('Splash Upper: exact diagonals, pre-hit or pre-miss physical Spike removal, third-action power and existing 50% HP absorption.');
const contested=splashState(2);
contested.units=contested.units.map(row=>row.key==='diagonal'?{...row,status:status('all')}:row);
const heldMiss=resolveMapAction(contested,splashAim);
assert.equal(heldMiss.used,false);
assert.match(heldMiss.error,/all-damage Spikes/);
assert.deepEqual(heldMiss.changes,[],'no HP, AP or use committed when any legal target is held');
