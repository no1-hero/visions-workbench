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
const pairs=[
 ['UN_MN03_P_AGLA','DARK','Darkbreak Rune','eda'],['UN_FF5_P_EXDT','DARK','Darkbreak Rune','eda'],
 ['UN_LW_P_RYEL','SOIL','Earthbreak Rune','eea'],['UN_LW_P_ADLD_01','FIRE','Firebreak Rune','efi'],
 ['UN_LW_P_FRVA','ICE','Icebreak Rune','eic'],['UN_LW_P_ELSI','SHINE','Lightbreak Rune','esh'],
 ['UN_LW_P_ALIA_03','THUN','Lightningbreak Rune','eth'],['UN_FF7_P_AERT','WATER','Waterbreak Rune','ewa'],
 ['UN_LW_P_HWLT','WIND','Windbreak Rune','ewi']
];
const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
const allIds=new Set();
for(const [uid,job,name,lane] of pairs){
  const r=await get('/party-formation?'+new URLSearchParams({unit:uid,subjob:'JB_LW_MKN_'+job,mode:4,view:'damage-inputs',battle:'map'}));
  assert.equal(r.status,200);
  const {attacker}=await r.json(), move=attacker.mapMoves.find(v=>v.name===name);
  assert.ok(move?.battle.effectsFullyModeled,uid+' '+name+' '+JSON.stringify(move?.battle));
  allIds.add(move.id);
  const {battle}=move;
  assert.equal(battle.targetSide,'any');
  assert.deepEqual(battle.effects.map(({key,amount,turns})=>[key,amount,turns]),[[lane,-38,3]]);
  assert.equal(battle.tp,24);assert.equal(battle.ap,0);
  const piece=(key,side,x,y,z=0)=>({key,side,x,y,z,hp:1000,maxHp:1000,ap:0,maxAp:100,tp:100,maxTp:100,ct:100,agi:80,
    move:3,jump:2,turns:0,status:{},facing:'east',report:{...attacker,stats:{...attacker.stats,[lane]:10},moves:attacker.mapMoves}});
  const caster=piece('a','a',1,1), friend=piece('ally','a',1,2), foe=piece('foe','b',2,1), far=piece('far','b',4,1), high=piece('high','b',0,1,2);
  const land=terrain.map(t=>t.x===high.x&&t.y===high.y?{...t,z:2}:t);
  const stage={terrain:land,units:[caster,friend,foe,far,high],activeKey:'a',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]};
  for(const t of [foe,friend]){
    const resolved=resolveMapAction(stage,{moveId:move.id,targetKey:t.key});
    assert.ok(resolved.used,resolved.error);
    const {patch}=resolved.changes.find(x=>x.key===t.key);
    assert.equal(patch.hp,undefined);
    assert.equal(resolved.changes.find(x=>x.key===caster.key).patch.tp,76);
    assert.equal(resolved.changes.find(x=>x.key===caster.key).patch.uses[move.id],1);
    assert.equal(patch.status['map-stat:'+lane+':down'].delta,-38);
    assert.equal(effectiveReport({...t,...patch}).stats[lane],-28);
    for(const wrong of pairs.map(p=>p[3]).filter(k=>k!==lane))assert.equal(effectiveReport({...t,...patch}).stats[wrong],t.report.stats[wrong]);
    let advanced={...stage,units:stage.units.map(u=>u.key===t.key?{...u,...patch}:u)};
    for(let i=0;i<3;i++)advanced=finishFacing({...advanced,activeKey:t.key,phase:'facing',statusTouched:[],turnStartCt:100},'west');
    assert.equal(effectiveReport(advanced.units.find(u=>u.key===t.key)).stats[lane],10);
  }
  for(const t of [caster,far,high]){
    const invalid=resolveMapAction(stage,{moveId:move.id,targetKey:t.key});
    assert.equal(invalid.used,false);
    assert.equal(invalid.changes.length,0);
  }
}
assert.equal(allIds.size,9);
console.log('All nine Rune Knight Break Runes: elemental resistance, archive values, recipients, cost, range, height and expiry verified.');
