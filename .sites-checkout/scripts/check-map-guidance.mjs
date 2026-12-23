import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const worker=(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
  const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});
  assert.equal(r.status,200,path);
  return r;
}
const asset=async path=>(await get('/'+path)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const inputs=mod(await asset('calculator-inputs.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {resolveMapAction,previewMapAction,effectiveReport}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const turns=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {applyActionResult,finishFacing}=await import(mod((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const find=async (unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;


const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const strike={id:'strike',name:'Strike',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
 attackType:1,element:0,modifier:100,size:'unit',battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:2},
 targeting:{range:{shape:1,minimum:1,radius:3,height:1}}};
const unit=(key,side,x,y)=>({key,side,x,y,z:0,hp:1000,maxHp:1000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:100,move:3,jump:2,turns:0,status:{},facing:'east',
 report:{stats:{atk:100,mag:100,brv:50,fai:50,def:0,mnd:0},moves:[strike]}});
const ally=unit('a2','a',1,2), far=unit('a3','a',5,5), enemy=unit('b1','b',2,2);
const stage=(units,key='a1')=>({terrain,sides:['a','b'],activeKey:key,phase:'action',units,log:[],casting:[],statusTouched:[]});
async function buff(unitId,moveId,complete=false,subjob=''){
 const source=await find(unitId,subjob), move=source.mapMoves.find(x=>x.id===moveId);
 if(complete!==null)assert.equal(move.battle.effectsFullyModeled,complete,'check sibling rider coverage');
 const caster={...unit('a1','a',1,1),report:{...source,moves:source.mapMoves}};
 const state=stage([caster,ally,far,enemy]), action=resolveMapAction(state,{moveId,targetKey:'a1'});
 assert.ok(action.used,action.error);
 return applyActionResult(state,action).units;
}
const getUnit=(r,k)=>r.find(u=>u.key===k);
const patch=(a,b,outcome)=>{const result=resolveMapAction(stage([a,b],a.key),{moveId:'strike',targetKey:b.key,hitOutcome:outcome});
 assert.ok(result.used,result.error);return result.changes.find(x=>x.key===b.key)?.patch??{};};
const id='SK_LW_GRSR_04_M_3';
const glaciela=await find('UN_LW_P_GRSR_04');
const guidance=glaciela.mapMoves.find(x=>x.id===id);
assert.equal(guidance.battle.effectsFullyModeled,false);
assert.ok(guidance.battle.unmodeledEffects.includes('Courage-linked Nullify Remove All Buffs'));
const caster={...unit('a1','a',1,1),report:{...glaciela,moves:glaciela.mapMoves}};
const initial=stage([caster,ally,far,enemy]);
const cast={moveId:id,targetKey:'a1'};
const result=resolveMapAction(initial,cast);
assert.ok(result.used,result.error);
const after=applyActionResult(initial,result).units;
const c=getUnit(after,'a1'), near=getUnit(after,'a2'), outside=getUnit(after,'a3'), opponent=getUnit(after,'b1');
assert.equal(c.tp,68);
assert.equal(c.ap,100);
const boosters=['physical-wide:BUFF_LW_GRSR_04_M_3_T_1_AD1','magical-wide:BUFF_LW_GRSR_04_M_3_T_1_AD2'].map(k=>'map-boost:'+k);
const grant='map-granted-debuff:BUFF_LW_GRSR_04_M_3_T_2_EN';
const stat='map-stat:uar:linked:courage:BUFF_LW_GRSR_04_M_3_S_2';
for(const u of [c,near]){
 for(const k of boosters)assert.deepEqual([u.status[k]?.delta,u.status[k]?.turns],[25,4]);
 assert.deepEqual(u.status[grant]?.rows,[['type-chain-res','Type Chain Res',-30,3,'before']]);
 assert.equal(u.status[grant]?.turns,4);
}
for(const u of [near,outside,opponent]){assert.equal(u.status.courage,undefined);assert.equal(u.status[stat],undefined);}
for(const u of [outside,opponent])for(const k of [...boosters,grant])assert.equal(u.status[k],undefined);
assert.ok(c.status.courage);
assert.equal(c.status.dispelGuard,undefined);
assert.deepEqual([c.status[stat]?.delta,c.status[stat]?.requiresStatus],[25,'courage']);
assert.equal(effectiveReport(c).stats.uar,effectiveReport(caster).stats.uar+25);
const {courage,...noCourage}=c.status;
assert.equal(effectiveReport({...c,status:noCourage}).stats.uar,effectiveReport(caster).stats.uar);
const target={...enemy,chains:{type:{key:'asl',hits:2},element:null},
  report:{...enemy.report,offense:{'Type Chain Resistance':50}}};
const loaded=patch(near,target,'hit'), clean=patch(ally,target,'hit');
assert.ok(loaded.hp<clean.hp);
const expected={'map-stat:type-chain-res:down':{delta:-30,turns:3}};
assert.equal(loaded.hp,patch(ally,{...target,status:expected},'hit').hp);
assert.equal(loaded.status['map-stat:type-chain-res:down'].delta,-30);
assert.equal(previewMapAction(stage([near,target],near.key),{moveId:strike.id,targetKey:target.key}).targets[0].damage,target.hp-loaded.hp);
const miss=patch(near,target,'miss');
assert.equal(miss.hp??target.hp,target.hp);
assert.equal(miss.status['map-stat:type-chain-res:down'].turns,3);
let clock=stage(after,'a2');
for(let i=0;i<4;i++)clock=finishFacing({...clock,phase:'facing',activeKey:'a2',statusTouched:[]},'east');
const expired=getUnit(clock.units,'a2');
for(const k of [...boosters,grant])assert.equal(expired.status[k],undefined);
assert.equal(patch(expired,target,'hit').hp,clean.hp);
const low={...caster,tp:31};
const denied=resolveMapAction(stage([low,ally,enemy]),cast);
assert.equal(denied.used,false);
assert.deepEqual(denied.changes,[]);
console.log('Guidance to Advance: pays 32 TP; correct recipients and expiry; +25 UR only under own Courage; same-hit -30 Type Chain Res also on miss. Dispel immunity remains partial.');
for(const mode of ['physical','magical']){
 const attack={...strike,mode,baseStat:mode==='magical'?'mag':'atk',size:'area',battle:{...strike.battle}};
 const source={...enemy,report:{...enemy.report,moves:[attack]}};
 const damageTo=t=>{
   const r=resolveMapAction(stage([source,t],source.key),{moveId:strike.id,targetKey:t.key,hitOutcome:'hit'});
   assert.equal(r.used,true,r.error);
   return t.hp-r.changes.find(x=>x.key===t.key).patch.hp;
 };
 const areaBase=damageTo(ally);
 assert.ok(areaBase>0);
 assert.equal(damageTo(near),Math.floor(areaBase*.75),mode+' area uses its own Boost lane');
 attack.size='unit';
 assert.equal(damageTo(near),damageTo(ally),mode+' single target does not use an area Boost');
}
console.log('Physical and magical Boost mitigate matching modeled area damage, not single-target damage.');
