import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
const asModule=x=>import('data:text/javascript;base64,'+Buffer.from(x).toString('base64'));
const archive=JSON.parse(gunzipSync(await readFile('worker/api-data/abilities.json.gz')));
const extras=JSON.parse(await readFile('worker/damage-skill-conditions.json'));
const {default:worker}=await asModule(await readFile('dist/server/index.js'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=p=>worker.fetch(new Request('https://workshop.test'+p),{DB});
const {damageStateRules,evaluateDamageState,abilityStartingInputs,calculateWorkshopDamage,damageForecastAssumptions,compileTargetCountEffects,damageStateFields,evaluateTargetCountEffects,applyTargetCountStatusRates,targetCountResDownRules,forecastAttackStatuses}=await asModule(await (await get('/damage-calc.conditional-state-v3.js')).text());
const compile=id=>({element:0,conditional:true,damageState:damageStateRules(archive[id],extras)});
const ay=(id,state)=>evaluateDamageState(compile(id),state);
let targetPowerRows=0,otherTargetRows=0;
for(const record of Object.values(archive)){
  const rows=(record.data?.strength??[]).filter(x=>x.type===75);
  if(!rows.length)continue;
  const damageRows=rows.filter(x=>x.dst===0);
  targetPowerRows+=damageRows.length;otherTargetRows+=rows.length-damageRows.length;
  assert.equal(damageStateRules(record,extras).rules.filter(x=>x.key==='targets').length,damageRows.length,record.name);
}
assert.deepEqual([targetPowerRows,otherTargetRows],[44,5]);
const cases=[
 ['SK_FF7R_ZACK_EN_A_01',{debuffs:0},0],
 ['SK_FF7R_ZACK_EN_A_01B',{debuffs:7},70],
 ['SK_FF7R_P_RUDE_3',{debuffs:99},80],
 ['SK_LW_EC_VIK_A_01B_B',{hpMissing:50},50],
 ['SK_FF4_EC_CECL_A_01_B',{hpMissing:50},30],
 ['SK_LW_MONT_10_M_1',{'status:SKE_LW_MONT_10_M_1':'0:512:4'},100],
 ['SK_LW_MONT_10_M_1',{'status:SKE_LW_MONT_10_M_1':'none'},0],
 ['SK_FF15_PRMP_M_1',{'status:SKE_FF15_PRMP_M_1':'1:84:4'},60],
 ['SK_FF15_PRMP_M_1',{'status:SKE_FF15_PRMP_M_1':'0:84:4'},0],
 ['SK_LW_MONT_10_EN_A_01',{actions:99},30],
 ['SK_LW_ORDR_03_M_1',{actions:3},24],
 ['SK_LW_BEA_M_1',{hitsTaken:2},30],
 ['SK_LW_GRSR_04_S_3',{enemyHitsTaken:3},15],
 ['SK_LW_ELSR_02_EN_A_01',{actions:3},60],
 ['SK_LW_THLA_02_S_4',{actions:4},80],
 ['SK_LB_LW_RYER_01',{level:120},75],
 ['SK_LB_LW_RYER_01',{level:121},0],
 ['SK_FF14_EC_ESTN_C_02B',{distance:8},45],
 ['SK_LW_EC_EXIA_02_C_01B',{debuffs:4,hpMissing:25},65],
 ['SK_LB_LW_THLA_03',{debuffs:4},0]
];
for(const [id,state,bonus] of cases)assert.equal(ay(id,state).bonus,bonus,id);
for(const [id,expected] of [
  ['SK_FF15_NCTT_M_2',[50,25,0,0]],
  ['SK_FFT_GFGR_M_3',[25,50,75,75]],
  ['SK_LB_MN03_HKEY',[40,80,120,120]],
  ['SK_LW_EC_LAN_A_02_B',[25,50,75,100,125,125]],
]){
  for(const [i,bonus] of expected.entries()){
    const other=Object.fromEntries(compile(id).damageState.rules.filter(r=>r.op==='any').map(r=>[r.key,'none']));
    const actual=ay(id,{...other,targets:i+1});
    assert.deepEqual(actual,{bonus,missing:[],unresolved:[]},id+' @ '+(i+1));
  }
  assert.match(ay(id,{}).missing.join(),/hit list/);
  for(const targets of [0,1.5,-1,100])assert.match(ay(id,{targets}).missing.join(),/hit list/);
}
assert.deepEqual(ay('SK_LW_HLNA_03_M_1',{targets:1}),{bonus:0,missing:[],unresolved:[]},'chance destination must not affect damage');
const effects=JSON.parse(gunzipSync(await readFile('worker/api-data/effects.json.gz')));
const projected=(id,state)=>evaluateTargetCountEffects({targetCountEffects:compileTargetCountEffects(archive[id],effects)},state);
for(const [id,expected] of [
  ['SK_LB_LW_ALIA_01',[-46,-41,-35,-35]],
  ['SK_LB_LW_ALIA_01_B',[-46,-41,-35,-35]],
  ['SK_LB_LW_GRSR_04',[30,50,70,70]],
  ['SK_LW_SRKN_EN_A_01',[-50,-60,-70,-70]],
  ['SK_LW_HLNA_03_M_1',[65,45,25,25]],
]){
  assert.equal(projected(id,{}).length,1,id);
  assert.equal(projected(id,{}).at(0).value,null);
  for(const [i,value] of expected.entries())assert.equal(projected(id,{targets:i+1}).at(0).value,value,id);
}
const result=projected('SK_LB_LW_ALIA_01',{targets:1});
const rules=targetCountResDownRules(result);
assert.equal(rules[0].amount,46);
const base={base:1000,mode:'skip',modifier:200,element:50,elementDown:35,targetElement:'eth'};
assert.ok(calculateWorkshopDamage({...base,attackRules:rules}).total>calculateWorkshopDamage(base).total);
const sleep={id:'BUFF_LW_HLNA_03_M_1_2',key:'slp',rate:25,variableRate:true};
const unrelated={id:'other',key:'stop',rate:10};
const rates=applyTargetCountStatusRates([sleep,unrelated],projected('SK_LW_HLNA_03_M_1',{targets:1}));
assert.equal(rates[0].rate,65);assert.equal(rates[1],unrelated);
assert.equal(forecastAttackStatuses([rates[0]],120,{slp:20})[0].chance,54);
for(const [height,bonus] of [[0,-80],[5,-54],[15,0],[20,0]]){
  const a=ay('SK_LW_CAL_DARK_S_1',{height});assert.equal(a.bonus,bonus);assert.match(a.unresolved.join(),/extrapolated/);
}
const {attacker:helena}=await (await get('/party-formation?view=damage-inputs&mode=4&unit=UN_LW_P_HLNA_03')).json();
const rose=helena.moves.find(x=>x.id==='SK_LW_HLNA_03_M_1');
assert.ok(rose?.targetCountEffects?.length);
assert.equal(damageStateFields(rose).filter(x=>x.key==='targets').length,1);
for (const [count, power] of [[1,250],[2,225],[3,200]]) {
  const mock={element:0,mode:'skip',modifier:200};
  const base=calculateWorkshopDamage({...mock,base:1000});
  const modified=calculateWorkshopDamage({...mock,base:1000,modifier:mock.modifier+ay('SK_FF15_NCTT_M_2',{targets:count}).bonus});
  assert.ok(base.total>0);
  assert.equal(modified.total/base.total,power/200);
}
assert.match(ay('SK_FF15_GLDS_S_1',{distance:3}).unresolved.join(),/Unmapped damage rule/);
assert.match(ay('SK_FF7R_ZACK_EN_A_01',{}).missing.join(),/Enemy debuffs/);
assert.match(damageForecastAssumptions(compile('SK_FF7R_ZACK_EN_A_01')).join(),/Set conditional state/);
assert.deepEqual(damageForecastAssumptions(compile('SK_FF7R_ZACK_EN_A_01'),{damageState:ay('SK_FF7R_ZACK_EN_A_01',{debuffs:0})}),[]);
const screen=await (await get('/damage-calculator')).text();
assert.match(screen,/data-damage-state hidden/);
assert.match(screen,/damage-calc\.recent-builds-v1\.js/);
for(const [unit,name,state,min] of [
 ['UN_FF7R_P_ZACK','Embrace Your Dreams',{debuffs:7},70],
 ['UN_LW_P_YERM','Reaving Axe',{hpMissing:50},50],
 ['UN_LW_P_MONT_10','Realmscourge',{'status:SKE_LW_MONT_10_M_1':'0:95:4'},100],
 ['UN_FF15_P_NCTT','Sky Hammer',{targets:1},50],
 ['UN_FF15_P_PRMP','Piercer',{'status:SKE_FF15_PRMP_M_1':'1:85:4'},60]
]){
  const {attacker}=await (await get('/party-formation?view=damage-inputs&mode=4&unit='+unit)).json();
  const move=attacker.moves.find(m=>m.name===name&&m.damageState?.rules.length&&evaluateDamageState(m,state).bonus>=min);
  assert.ok(move,unit+' '+name);
  const input=abilityStartingInputs(attacker,move);
  assert.ok(calculateWorkshopDamage({...input,modifier:input.modifier+min}).total>=calculateWorkshopDamage(input).total);
}
console.log('Archive, public module, and real selectable target-count and prior conditional moves pass.');
