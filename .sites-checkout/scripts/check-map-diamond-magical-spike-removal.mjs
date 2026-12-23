import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const uri=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,mapDiamondMagicSpikeBreak} = await import(uri(bundle+'\nexport {tableData,mapDiamondMagicSpikeBreak};'));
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
const kok='SK_LB_LW_STRN_10_B', alaya='SK_LW_ALIA_03_EN_A_01';
for(const id of ['SK_LB_LW_STRN_10',kok,alaya]){
 const r=skills[id];assert.equal(mapDiamondMagicSpikeBreak(r,r.data,ready),'magical');
 for(const d of [{csbrk:2},{eff_s:5},{eff_l:3},{timing:1},{line:1}])assert.equal(mapDiamondMagicSpikeBreak(r,{...r.data,...d},ready),null,id);
}
for(const id of ['SK_LW_EC_OBRN_01_C_01B','SK_LW_EC_OBRN_01_C_01C']){
 const r=skills[id],d=r.data;
 assert.equal(mapDiamondMagicSpikeBreak(r,d,ready),'magical');
 assert.equal(mapDiamondMagicSpikeBreak(r,{...d,strength:[{type:103,exc:'unproved'}]},ready),null);
 assert.equal(mapDiamondMagicSpikeBreak({...r,description:r.description.replace('destroys Magic Spike','does not have a confirmed break')},d,ready),null);
}
const baseOberon=skills.SK_LW_OBRN_01_M_2;
assert.equal(mapDiamondMagicSpikeBreak(baseOberon,baseOberon.data,ready),null);
const getReport=async id=>(await (await get('/party-formation?unit='+id+'&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const sterne=await getReport('UN_LW_P_STRN_10'), record=sterne.mapMoves.find(x=>x.id===kok);
assert.equal(record.battle.preDamageSpikeBreak,'magical');
assert.equal(record.attackType,2);
assert.deepEqual([record.targeting.area.shape,record.targeting.area.radius,record.targeting.area.height],[1,1,4]);
const sp=scope=>({'map-spikes':{scope,reduction:85,returnRate:0,hits:2}});
const state={terrain:terrain.map(t=>t.x===6&&t.y===3?{...t,z:5}:t),phase:'action',activeKey:'caster',casting:[],units:[
 {...unit('caster','a',2,3),report:{...sterne,moves:[record]}},
 {...unit('center','b',5,3),status:{...sp('magical'),barrier:{scope:'all',reduction:60,hits:2}}},
 {...unit('cardinal','b',5,4),status:sp('magical')},
 {...unit('physical','b',4,3),status:sp('physical')},
 {...unit('diagonal','b',6,4),status:sp('magical')},
 {...unit('height','b',6,3),z:5,status:sp('magical')}
]};
const action={moveId:kok,targetKey:'center'};
const p=previewMapAction(state,action);
assert.deepEqual(p.targets.map(x=>x.key).sort(),['cardinal','center','physical']);
const x=resolveMapAction(state,action);
assert.ok(x.used,x.error);
assert.equal(patch(x,'caster').ap,51);
assert.equal(patch(x,'caster').uses[kok],1);
for(const k of ['center','cardinal']){
 assert.equal(patch(x,k).status['map-spikes'],undefined);
 assert.ok(x.outcomes.some(o=>o.key===k&&o.impact?.removed?.some(r=>r.name==='Magical Spikes'&&r.timing==='before')));
}
assert.ok(x.outcomes.some(o=>o.key==='center'&&o.impact?.removed?.some(r=>r.name==='Barrier'&&r.timing==='before')));
assert.ok(patch(x,'physical').status['map-spikes']);
assert.equal(patch(x,'diagonal'),undefined);
assert.equal(patch(x,'height'),undefined);
const ambiguous={...state,units:state.units.map(u=>u.key==='cardinal'?{...u,status:sp('all')}:u)};
const held=resolveMapAction(ambiguous,action);
assert.equal(held.used,false);
assert.match(held.error,/all-damage Spikes/);
assert.deepEqual(held.changes,[]);
const queen=await getReport('UN_LW_P_ALIA_03');
const dragon=queen.mapMoves.find(m=>m.id===alaya);
assert.equal(dragon.battle.preDamageSpikeBreak,'magical');
assert.equal(dragon.targeting.area.radius,2);
console.log('Diamond magical Spike removal: same pre-hit transaction, Pierce does not select the Spike lane, normal barrier clear preserved, excluded panels unchanged, ambiguous all-damage held.');
const full={...state,terrain,units:[
 {...unit('caster','a',2,3),report:{...queen,moves:[dragon]}},
 {...unit('center','b',5,3),status:sp('magical')},
 {...unit('at-two','b',7,3),status:sp('magical')},
 {...unit('off-diamond','b',7,4),status:sp('magical')}
]};
const hitAlaya=resolveMapAction(full,{moveId:alaya,targetKey:'center'});
assert.ok(hitAlaya.used,hitAlaya.error);
assert.equal(patch(hitAlaya,'at-two').status['map-spikes'],undefined);
assert.equal(patch(hitAlaya,'off-diamond'),undefined);
console.log('Piercing Execution Strike executes the same typed clear at diamond radius two without touching radius three.');
