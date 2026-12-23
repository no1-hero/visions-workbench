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

const cases=[
 ['UN_FF6_P_TERA','SK_FF6_TERA_S_3',['cmu','ccf','cch','cda'],true],
 ['UN_FMAM_P_ROYM','SK_FMAM_ROYM_S_4',['csl','ccf','cpe','frz'],false]
];
const make=(key,side,x,y,z,report)=>({key,side,x,y,z,hp:1000,maxHp:1000,ap:100,maxAp:100,tp:100,maxTp:100,
  ct:100,agi:80,move:3,jump:2,facing:'east',turns:0,status:{},report});
for(const [unit,id,keys,complete] of cases){
  const report=await member({unit,subjob:unit==='UN_FF6_P_TERA'?'JB_FF6_TERA':'JB_FMAM_ROYM',mode:'4',coverage:'components'});
  const move=report.mapMoves.find(x=>x.id===id);
  assert.ok(move,report.mapMoves.map(x=>x.id).join(','));
  assert.equal(move.battle.unsupported,undefined);
  assert.equal(move.battle.effectsFullyModeled,complete);
  assert.deepEqual(move.battle.effectsPlan.map(x=>x.effect.key).sort(),[...keys].sort());
  const owner=make('a','a',0,0,0,{...report,moves:[move]}),
    ally=make('ally','a',1,0,1,report), enemy=make('foe','b',0,1,0,report),
    high=make('high','a',-1,0,2,report), far=make('far','a',2,0,0,report);
  const terrain=[owner,ally,enemy,high,far,{x:1,y:1,z:1}].map(({x,y,z})=>({x,y,z}));
  const setup={sides:['a','b'],phase:'action',activeKey:'a',terrain,units:[owner,ally,enemy,high,far],
    log:[],casting:[],statusTouched:[],tick:1};
  const use=(unit=owner,targetKey='a')=>resolveMapAction({...setup,units:[unit,...setup.units.slice(1)]},{moveId:id,targetKey});
  assert.equal(use(owner,'ally').used,false);
  assert.equal(use({...owner,tp:29}).used,false);
  assert.equal(use({...owner,uses:{[id]:3}}).used,false);
  const cast=use();
  assert.ok(cast.used,cast.error);
  assert.deepEqual(cast.changes.map(x=>x.key).sort(),['a','ally']);
  assert.deepEqual(cast.changes.filter(x=>x.key==='a').map(r=>[r.patch.tp,r.patch.uses[id]]),[[70,1]]);
  const live=applyActionResult(setup,cast), warded=live.units.find(x=>x.key==='ally');
  for(const key of keys)assert.equal(warded.status['map-immunity:'+key].turns,3);
  // Confusion itself may change eligibility; use an already-sleeping ally
  // to verify these new grants do not act as an Esuna.
  const afflicted={...setup,units:[owner,{...ally,status:{sleep:{turns:2}}},enemy,high,far]};
  const nobodyCleansed=resolveMapAction(afflicted,{moveId:id,targetKey:'a'});
  assert.ok(nobodyCleansed.used,nobodyCleansed.error);
  assert.equal(nobodyCleansed.changes.find(x=>x.key==='ally').patch.status.sleep.turns,2);
  const probes={cmu:['silence','Silence'],ccf:['confusion','Confusion'],cch:['charm','Charm'],
    cda:['disable','Disable'],csl:['sleep','Sleep'],cpe:['petrify','Petrify'],frz:['frostbite','Frostbite']};
  for(const key of keys){
    const [name,label]=probes[key], ailment={key:name,name:label,turns:3};
    const probe={id:'probe',name:label,targeting:{range:{shape:1,radius:1,height:1},area:{shape:0,radius:0,height:0}},
      statuses:[{key,name:label,rate:50,turns:3}],battle:{kind:'status',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:3,
        manualStatus:ailment,effectsPlan:[{op:'apply-ailment',recipient:'affected',timing:'on-resolve',ailment}]}};
    const caster={...enemy,x:1,y:1,z:1,report:{stats:{fai:97},moves:[probe]}};
    const board=target=>({...setup,activeKey:caster.key,units:[caster,
      {...target,report:{...target.report,stats:{...target.report.stats,fai:97,[key]:0}}}]});
    const command={moveId:probe.id,targetKey:'ally'};
    const forecast=target=>previewMapAction(board(target),command);
    assert.ok(forecast(ally).targets?.[0]?.manualStatus?.chance>0,id+' '+key+' '+JSON.stringify(forecast(ally)).slice(0,700));
    assert.equal(forecast(warded).targets?.[0]?.manualStatus?.chance,0,id+' '+key+' '+JSON.stringify(forecast(ally)).slice(0,700));
    const impossible=resolveMapAction(board(warded),{...command,statusOutcomes:{ally:'landed'}});
    assert.equal(impossible.used,false,id+' '+key+' must reject a forced landed result');
    assert.equal(resolveMapAction(board(warded),{...command,statusOutcomes:{ally:'resisted'}}).used,true);

  }
  let next=live;
  for(let end=1;end<=3;end++){
    next=finishFacing({...next,phase:'facing',activeKey:'ally',turnStartCt:100,statusTouched:[]},'east');
    for(const key of keys)assert.equal(next.units.find(x=>x.key==='ally').status['map-immunity:'+key]?.turns,end===3?undefined:3-end);
  }
  console.log(move.name+': 30 TP, correct legal area, no cleanse, individual prevention and three-turn expiry.');
}
