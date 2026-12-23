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
const {resolveMapAction,previewMapAction,effectiveReport,battleActionOptions}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {finishFacing,createTurnState}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));



  const terrain=[{x:0,y:0,z:0},{x:1,y:0,z:0}];
  const strike={id:'hit',name:'Strike',mode:'physical',attackType:1,element:0,modifier:100,size:'unit',hits:1,baseStat:'atk',
    formulaKnown:true,weights:[0,0,0],battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:5},targeting:{range:{shape:1,radius:1,height:0}}};
  const breakCourage={...strike,id:'break',removals:[{effect:'courage',timing:'before',scope:'all'}]};
  const breakRevive={...strike,id:'breakrevive',removals:[{effect:'reraise',timing:'before',scope:'all'}]};
  const after={...strike,id:'after',removals:[{effect:'courage',timing:'after',scope:'all'}]};
  const multi={...strike,id:'multi',hits:2,hitRate:50};
  const buff={id:'curse-grant',name:'Curse of the Serpent',battle:{kind:'buff',targetSide:'self',cast:'instant',ap:0,tp:10,uses:3,effectsFullyModeled:true,
    effects:[{status:'reraise',rate:20,probability:100,oncePerBattle:true},{status:'stat',key:'aar',name:'Area Res',amount:40,percent:false,turns:3,minHpPercent:70,probability:100}]}};
  const attacker={key:'a1',side:'a',agi:70,move:3,jump:2,x:0,y:0,hp:100,maxHp:100,ap:20,tp:20,report:{stats:{hp:100,atk:100,brv:50},
    moves:[strike,breakCourage,breakRevive,multi,after]}};
  const defender={key:'b1',side:'b',agi:70,move:3,jump:2,x:1,y:0,hp:60,maxHp:101,ap:20,tp:20,report:{stats:{hp:101,def:0,uar:0,aar:0,asl:0},moves:[buff]}};
  const reraise={rate:20,source:'Curse of the Serpent',oncePerBattleKey:'curse-grant'};
  const scenarios=(extra={})=>({...createTurnState({terrain,units:[attacker,{...defender,...extra}]}),activeKey:'a1',phase:'action'});
  function hit(s,moveId='hit'){
    return resolveMapAction(s,{moveId,targetKey:'b1',hitOutcome:'hit'});
  }
  const withCourage=scenarios({status:{courage:{source:'Enfer Wall'}}});
  const forecast=previewMapAction(withCourage,{moveId:'hit',targetKey:'b1'}).targets[0];
  assert.deepEqual([forecast.endingHp,forecast.survival],[1,'courage']);
  const courage=hit(withCourage).changes.find(row=>row.key==='b1').patch;
  assert.deepEqual([courage.hp,courage.status.courage],[1,false]);
  assert.equal(hit(scenarios(courage)).changes.find(row=>row.key==='b1').patch.hp,0);
  assert.equal(hit(withCourage,'break').changes.find(row=>row.key==='b1').patch.hp,0);
  const multiImpact=hit(withCourage,'multi');
  assert.equal(multiImpact.used,true,multiImpact.error);
  const survivor=multiImpact.changes.find(row=>row.key==='b1').patch;
  assert.deepEqual([survivor.hp,survivor.status.courage,survivor.damageInstancesTaken],[1,false,1]);
  const shielded=scenarios({hp:60,status:{barrier:{scope:'physical',capacity:150}}});
  const first=hit(shielded).changes.find(row=>row.key==='b1').patch;
  assert.equal(first.hp,60);assert.equal(first.status.barrier.capacity,50);
  assert.equal(first.damageInstancesTaken,undefined);
  const second=hit(scenarios({...first,chains:{}})).changes.find(row=>row.key==='b1').patch;
  assert.equal(second.hp,10);assert.equal(second.status.barrier,null);assert.equal(second.damageInstancesTaken,1);
  const poison=finishFacing({...scenarios({status:{poison:{turns:3,potency:10}},hp:101}),phase:'facing',activeKey:'b1',turnStartCt:100},'east');
  assert.equal(poison.units[1].damageInstancesTaken,0);assert.ok(poison.units[1].hp<101);
  assert.equal(hit(withCourage,'after').used,false,'lethal on-hit removal order is not guessed');
  const withRevive=scenarios({status:{reraise}});
  const revived=hit(withRevive).changes.find(row=>row.key==='b1').patch;
  assert.deepEqual([revived.hp,revived.status.reraise,revived.survivalUses],[20,false,{'curse-grant':true}]);
  assert.equal(hit(withRevive,'breakrevive').changes.find(row=>row.key==='b1').patch.hp,0);
  const unknown=scenarios({status:{reraise:true}});
  assert.equal(hit(unknown).used,false,'no assumed revive HP');
  assert.equal(hit(scenarios({status:{reraise,courage:true}})).used,false,'no simultaneous ordering assumption');
  assert.equal(hit(scenarios({status:{reraise,courage:true}}),'break').changes.find(row=>row.key==='b1').patch.hp,20);
  const cast=s=>resolveMapAction(s,{moveId:'curse-grant',targetKey:'b1'});
  const ready=extra=>({...scenarios(extra),activeKey:'b1'});
  assert.equal(battleActionOptions(ready()).find(row=>row.id===buff.id).disabled,false);
  const applied=cast(ready()).changes.find(row=>row.key==='b1').patch;
  assert.equal(applied.status.reraise.rate,20);
  const blocked=cast(ready(revived)).changes.find(row=>row.key==='b1').patch;
  assert.equal(Boolean(blocked.status.reraise),false);
  for(const hp of [69,70,71]){
    const target={...defender,maxHp:100,hp,status:applied.status};
    assert.equal(effectiveReport(target).stats.aar,hp<70?0:40);
  }
  const withOrdinary={...applied.status,'map-stat:aar':{delta:25,turns:4},'map-stat:aar:down':{delta:-10,turns:4}};
  assert.equal(effectiveReport({...defender,maxHp:100,hp:69,status:withOrdinary}).stats.aar,15);
  assert.equal(effectiveReport({...defender,maxHp:100,hp:70,status:withOrdinary}).stats.aar,30);
  const target={...defender,ct:100,turns:0,maxHp:100,hp:70,status:applied.status};
  const ticked=finishFacing({...ready(),phase:'facing',units:[attacker,target],turnStartCt:100},'east').units[1];
  assert.equal(ticked.status['map-stat:aar:hp-70'].turns,2);
  assert.equal(ticked.status.reraise.rate,20);

console.log('Courage, Reraise, exact pre-damage removal, conservative ordering, and live 69/70/71% Area Res gating.');

