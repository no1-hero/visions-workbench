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
const {battleActionOptions,previewMapAction,resolveMapAction,resolvePendingMapCast,resolveProjectedQuicken,prepareMapCast,mapPossibleAttacks,effectiveReport}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult,beginMapCast,advanceBattle,finishFacing,finishMapCast,upcomingTurns}=await makeModule();

const magicOwner=await member({unit:'UN_ADSN_P_ADSN',mode:'4'});
const magic=magicOwner.mapMoves.find(x=>x.name==='Rhythmic Fake');
assert.ok(magic?.battle?.kind==='damage');
const specs=[
 ['UN_FF5_P_FRIS','SK_FF5_EC_FRIS_EN_A_01B',25,'Accuracy Rate'],
 ['UN_LW_P_RESL','SK_LW_RESL_S_2_B',24,'Debuff Reduction Rate'],
];
for(const [unit,id,tp,extraGap] of specs){
  const report=await member({unit,mode:'4',coverage:'components'});
  const move=report.mapMoves.find(v=>v.id===id);
  assert.ok(move,id+' available: '+report.mapMoves.map(x=>x.id).join(','));
  assert.equal(move.battle.unsupported,undefined);
  assert.equal(move.battle.effectsFullyModeled,false);
  assert.ok(move.battle.unmodeledEffects.join(' ').includes(extraGap));
  assert.ok(move.battle.unmodeledEffects.join(' ').includes('AP Consumption Down'));
  assert.ok(move.battle.effectsPlan.every(x=>x.op==='apply-timed'&&x.recipient==='caster'));
  const actor={key:'a1',side:'a',x:0,y:0,z:0,hp:1000,maxHp:1000,tp:60,maxTp:100,ap:60,maxAp:100,ct:100,agi:80,move:3,jump:2,turns:0,facing:'east',
    status:{},report:{...report,moves:[move]}};
  const ally={...actor,key:'a2',x:1}, enemy={...actor,key:'b1',side:'b',x:2};
  const arena={sides:['a','b'],phase:'action',activeKey:actor.key,terrain:[actor,ally,enemy].map(({x,y,z})=>({x,y,z})),
    units:[actor,ally,enemy],log:[],casting:[],statusTouched:[],tick:1};
  const use=(u=actor,targetKey='a1')=>resolveMapAction({...arena,units:[u,ally,enemy]},{moveId:id,targetKey});
  for(const other of ['a2','b1'])assert.equal(use(actor,other).used,false);
  assert.equal(use({...actor,tp:tp-1}).used,false);
  const result=use();
  assert.ok(result.used,result.error);
  assert.deepEqual(result.changes.map(c=>c.key),['a1']);
  const patch=result.changes[0].patch;
  assert.deepEqual([patch.tp,patch.uses[id]],[60-tp,1]);
  for(const status of ['protect','shell'])assert.deepEqual(patch.status[status],{rate:25,turns:3,source:move.name});
  for(const stat of ['hit','aar','ap-cost-reduction','debuff-weakening'])assert.equal(patch.status['map-stat:'+stat],undefined);
  if(unit==='UN_LW_P_RESL')assert.equal(patch.status['map-stat:crta'].delta,60);
  const normal=report.mapMoves.find(x=>x.battle?.kind==='damage'&&x.battle.normalAttack===true)??report.mapMoves.find(x=>/_ATK$/i.test(x.id));
  assert.ok(normal?.battle?.kind==='damage',id+' normal attack');
  for(const [hit,owner,mitigation] of [[normal,report,'protect'],[magic,magicOwner,'shell']]){
    const caster={...enemy,x:1,report:{...owner,moves:[hit],stats:{...owner.stats,atk:1200,mag:1200}}};
    const damage=status=>{
      const victim={...actor,hp:20000,maxHp:20000,status};
      const attack=resolveMapAction({...arena,activeKey:caster.key,units:[victim,caster]},
        {moveId:hit.id,targetKey:victim.key,hitOutcome:'hit'});
      assert.ok(attack.used,attack.error);
      return victim.hp-attack.changes.find(x=>x.key===victim.key)?.patch.hp;
    };
    const bare=damage({});
    const guarded=damage(patch.status);
    const other=mitigation==='protect'?'shell':'protect';
    assert.ok(bare>0&&guarded>0&&guarded<bare,id+' '+mitigation+': '+bare+' → '+guarded);
    assert.equal(damage({[other]:patch.status[other]}),bare,mitigation+' damage must not use '+other);
  }
  const stronger=use({...actor,status:{protect:{rate:40,turns:4,source:'Fixture'}}});
  assert.deepEqual(stronger.changes[0].patch.status.protect,{rate:40,turns:4,source:'Fixture'});
  assert.equal(stronger.changes[0].patch.status.shell.rate,25);
  assert.equal(use({...actor,tp:60,uses:{[id]:2}}).used,false);
  let next=finishFacing(applyActionResult(arena,result),'east');
  for(const lane of ['protect','shell'])assert.equal(next.units[0].status[lane].turns,3);
  for(let end=1;end<=3;end++){
    next=finishFacing({...next,phase:'facing',activeKey:'a1',turnStartCt:100,statusTouched:[]},'east');
    for(const lane of ['protect','shell'])assert.equal(next.units[0].status[lane]?.turns,end===3?undefined:3-end);
  }
  console.log(move.name+': self-only, '+tp+' TP, 2 uses, 25% Protect + Shell for 3 turns; no conditional riders applied.');
}
