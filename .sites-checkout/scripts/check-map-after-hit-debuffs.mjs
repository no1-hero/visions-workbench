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
const {previewMapAction,resolveMapAction,effectiveReport}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',battle:'map',...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}

const archive=await member({unit:'UN_DQTC_P_PSAR',subjob:'JB_DQTC_PSAR'});
const falcon=archive.mapMoves.find(row=>row.name==='Falcon Slash');
assert.ok(falcon,'Falcon Slash from Psaro’s formation');
const accuracy=falcon.battle.postHitPowerDebuffs.find(row=>row.key==='hit');
assert.equal(accuracy.amount,-25);
assert.equal(accuracy.turns,3);
assert.equal(falcon.battle.effectsFullyModeled,true);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const stats={hp:10000,atk:500,mag:600,spd:100,dex:200,luk:200,hit:20,avd:0,brv:50,fai:50,dmax:9999};
const attacker={key:'a1',side:'a',x:1,y:1,hp:10000,maxHp:10000,ap:100,maxAp:100,tp:100,maxTp:100,facing:'south',
  report:{...archive,stats,element:8,offense:{},moves:[falcon]}};
const target={...attacker,key:'b1',side:'b',x:2,facing:'west',report:{stats,element:8,species:[1],basicStats:{atk:100,mag:100,spd:100,dex:100,luk:100},offense:{'Healing Power':20}}};
const battle=(a=attacker,b=target)=>({terrain,units:[a,b],activeKey:'a1',phase:'action',evocation:{a:0,b:0}});
const aim={moveId:falcon.id,targetKey:'b1',hitOutcome:'hit'};
const state=battle();
const expected=previewMapAction(state,aim).targets[0];
assert.ok(expected.damage>0);
const result=resolveMapAction(state,aim);
assert.ok(result.used,result.error);
assert.equal(result.outcomes.find(r=>r.key==='b1'&&r.hit)?.damage,expected.damage);
const patch=result.changes.find(r=>r.key==='b1').patch;
assert.equal(patch.status['map-stat:hit:down'].delta,-25);
assert.equal(effectiveReport({...target,...patch}).stats.hit,-5);
const miss=resolveMapAction(state,{...aim,hitOutcome:'miss'});
assert.ok(miss.used,miss.error);
assert.ok(!miss.changes.find(r=>r.key==='b1'));
const stronger=battle(attacker,{...target,status:{'map-stat:hit:down':{delta:-35,turns:1}}});
const rep=resolveMapAction(stronger,aim);
assert.ok(rep.used,rep.error);
assert.equal((rep.changes.find(r=>r.key==='b1').patch.status??stronger.units[1].status)['map-stat:hit:down'].delta,-35);

const ibara=await member({unit:'UN_LW_P_IBRA'});
const lightning=ibara.mapMoves.find(row=>row.name==='Malevolent Lightning');
assert.ok(lightning,'Ibara’s named Limit Break');
const debuffs=lightning.battle.postHitPowerDebuffs;
for(const [key,amount] of [['dex',-40],['luk',-40],['healing-power',-70]])
  assert.ok(debuffs.some(row=>row.key===key&&row.amount===amount&&row.turns===3),key);
for(const [key,amount,percent] of [['spd',-35,true],['element-chain-res',-50,false]])
  assert.ok(debuffs.some(row=>row.key===key&&row.amount===amount&&row.percent===percent&&row.turns===3),key);
assert.equal(debuffs.length,7,'only the seven archive-backed post-hit stat fields');
const ibaraActor={...attacker,report:{...attacker.report,moves:[lightning]}};
const lb=resolveMapAction(battle(ibaraActor),{...aim,moveId:lightning.id});
assert.ok(lb.used,lb.error);
const affected={...target,...lb.changes.find(row=>row.key==='b1').patch};
const effective=effectiveReport(affected);
assert.equal(effective.stats.dex,160);
assert.equal(effective.stats.luk,160);
assert.equal(effective.offense['Healing Power'],-50);
assert.equal(effective.stats.spd,65);
assert.equal(effective.offense['Elemental Chain Resistance'],-50);
assert.equal(lightning.battle.effectsFullyModeled,true);
const queen=await member({unit:'UN_PRS5_P_QUNT',subjob:'JB_PRS5_QUNT_M'});
const heal=queen.mapMoves.find(row=>row.name==='Mediarahan');
assert.ok(heal);
function healingPreview(status){
  const healer={...attacker,status,report:{...attacker.report,moves:[heal],
    offense:{'Healing Power':20}}};
  const ally={...attacker,key:'a2',x:2,hp:3000};
  const preview=previewMapAction({...battle(healer,target),units:[healer,ally]},
    {moveId:heal.id,targetKey:'a2'}).targets.find(row=>row.key==='a2');
  assert.ok(preview?.healed>0,preview?.forecastError);
  return preview.healed;
}
assert.equal(healingPreview(undefined),1512);
assert.equal(healingPreview({'map-stat:healing-power:down':affected.status['map-stat:healing-power:down']}),630);
console.log('After-hit stat debuffs: archived Accuracy, DEX, Luck and Healing Power; miss, stronger existing effect, same-hit forecast and exact archive fields checked.');
