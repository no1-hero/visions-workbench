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
const {battleActionOptions,resolveMapAction,previewMapAction,prepareMapCast,resolvePendingMapCast}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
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
const cetia=await buff('UN_LW_P_STIA','SK_LW_STIA_M_3_B');
const afterHaste='map-granted-remove:after:haste', afterAp='map-granted-remove:after:ap-auto-restore';
for(const key of ['a1','a2']){
 assert.equal(getUnit(cetia,key).status[afterHaste].turns,4);
 assert.equal(getUnit(cetia,key).status[afterAp].turns,4);
}
assert.equal(getUnit(cetia,'a3').status[afterHaste],undefined);
assert.equal(getUnit(cetia,'b1').status[afterHaste],undefined);
const warded={...enemy,status:{haste:{turns:3},'map-ap-auto-restore':{turns:3,rate:10}}};
const hit=patch(getUnit(cetia,'a2'),warded,'hit');
assert.ok(hit.hp<warded.hp);
assert.ok(!hit.status?.haste);
assert.ok(!hit.status?.['map-ap-auto-restore']);
assert.deepEqual(patch(getUnit(cetia,'a2'),warded,'miss'),{});
const garrousa=await buff('UN_LW_P_GRZA','SK_LW_GRZA_M_2_B');
const key='map-on-hit-seal:courage';
assert.equal(getUnit(garrousa,'a1').status[key].turns,4);
assert.equal(getUnit(garrousa,'a2').status[key],undefined);
const attacker={...getUnit(garrousa,'a1'),report:ally.report};
assert.equal(patch(attacker,enemy,'hit').status['map-remove-seal:courage'].turns,3);
assert.deepEqual(patch(attacker,enemy,'miss'),{});
const mont=await buff('UN_LW_P_MONT_03','SK_LW_MONT_03_S_2');
const shielded={...enemy,hp:1,status:{courage:true}};
const leader={...getUnit(mont,'a1'),report:ally.report};
assert.equal(patch({...leader,status:{}},shielded,'hit').hp,1);
assert.equal(patch(leader,shielded,'hit').hp,0,'the before-damage grant removes Courage before this hit');
console.log('Verified mixed support grants: Cetia’s area removal, Garrousa’s caster-only seals and Mont’s before-damage Courage removal.');

const fry=await buff('UN_LW_P_FRVA','SK_LW_FRVA_M_3');
const sourceId='BUFF_LW_FRVA_M_3_T_3_EN', grantKey='map-granted-debuff:'+sourceId;
const giver=getUnit(fry,'a2');
assert.equal(giver.status[grantKey]?.turns,4);
assert.equal(getUnit(fry,'a1').status[grantKey]?.turns,4);
assert.equal(getUnit(fry,'a3').status[grantKey],undefined);
assert.equal(getUnit(fry,'b1').status[grantKey],undefined);
const physicalKey='map-stat:physical-dr-pen:down', magicKey='map-stat:magic-dr-pen:down';
const physical='physical-dr-pen', magical='magic-dr-pen';
const mage={...strike,id:'spell',name:'Spell',mode:'magical',baseStat:'mag',attackType:5};
const armed={...enemy,report:{...enemy.report,moves:[strike,mage],stats:{...enemy.report.stats,[physical]:50,[magical]:50}}};
const guarded={...giver,report:{...ally.report,stats:{...ally.report.stats,pdr:40,mdr:40}}};
assert.deepEqual(patch(guarded,armed,'miss'),{});
const {status,hp:afterHp}=patch(guarded,armed,'hit');
assert.ok(afterHp<armed.hp);
for(const key of [physicalKey,magicKey]){
  assert.equal(status[key].delta,-30);
  assert.equal(status[key].turns,3);
}
const weakened={...armed,hp:afterHp,status};
const hitDamage=(actor,moveId)=>{
  const result=resolveMapAction(stage([actor,guarded],actor.key),{moveId,targetKey:guarded.key,hitOutcome:'hit'});
  assert.ok(result.used,result.error);
  return result.outcomes[0].damage;
};
for(const id of ['strike','spell']){
  assert.equal(hitDamage(armed,id),80,'50 piercing halves 40 DR');
  assert.equal(hitDamage(weakened,id),68,'20 piercing leaves 32 DR');
}
let time=stage([weakened,guarded],weakened.key);
for(let i=0;i<3;i++)time=finishFacing({...time,phase:'facing',activeKey:weakened.key,statusTouched:[]},'east');
const expired=getUnit(time.units,weakened.key);
assert.equal(expired.status[physicalKey],undefined);
assert.equal(expired.status[magicKey],undefined);
for(const id of ['strike','spell'])assert.equal(hitDamage(expired,id),80);
console.log('Fryevia: four-turn attack grant, successful hit only, both -30 piercing debuffs lower subsequent damage and expire after three turns.');

const zoma=await buff('UN_DQTC_P_ZOMA','SK_DQTC_ZOMA_M_2',true);
const braveGrant='map-granted-debuff:BUFF_DQTC_ZOMA_M_2_2_EN';
const attackerWithBraveGrant=getUnit(zoma,'a2');
assert.ok(attackerWithBraveGrant.maxHp>ally.maxHp&&attackerWithBraveGrant.hp===attackerWithBraveGrant.maxHp,'Zoma still applies the Max HP grant and matching heal');
assert.ok(getUnit(zoma,'a1').status.barrier,'Zoma still receives his own physical barrier');
assert.deepEqual(attackerWithBraveGrant.status[braveGrant]?.rows,[['brv','Bravery',-20,3]]);
assert.equal(getUnit(zoma,'a3').status[braveGrant],undefined);
assert.equal(getUnit(zoma,'b1').status[braveGrant],undefined);
assert.deepEqual(patch(attackerWithBraveGrant,enemy,'miss'),{});
const braveKey='map-stat:brv:down';
const braveHit=patch(attackerWithBraveGrant,enemy,'hit');
assert.equal(braveHit.hp,patch(ally,enemy,'hit').hp,'on-hit effect does not change the triggering damage');
assert.deepEqual([braveHit.status[braveKey]?.delta,braveHit.status[braveKey]?.turns],[-20,3]);
const hitBack=raider=>patch(raider,{...ally,status:{}},'hit').hp;
assert.ok(hitBack({...enemy,...braveHit})>hitBack(enemy),'Bravery Down reduces the enemy’s next physical damage');
let battle=stage([{...enemy,...braveHit},ally],enemy.key);
for(let i=0;i<3;i++)battle=finishFacing({...battle,phase:'facing',activeKey:enemy.key,statusTouched:[]},'east');
assert.equal(getUnit(battle.units,enemy.key).status[braveKey],undefined);
const dragon=await buff('UN_FF13_P_FANG','SK_LW_DGB_M_3_SUB',true,'JB_LW_DGB_THUN');
const pierceGrant='map-granted-debuff:BUFF_LW_DGB_M_3_2_T_EN';
assert.deepEqual(getUnit(dragon,'a2').status[pierceGrant]?.rows,[['api','Pierce Attack Res',-15,3]]);
const pierceKey='map-stat:api:down', pierceHit=patch(getUnit(dragon,'a2'),enemy,'hit');
assert.deepEqual([pierceHit.status[pierceKey]?.delta,pierceHit.status[pierceKey]?.turns],[-15,3]);
const pierceStrike={...strike,attackType:2};
const lancer={...ally,report:{...ally.report,moves:[pierceStrike]}};
assert.ok(patch(lancer,{...enemy,...pierceHit},'hit').hp<
  patch(lancer,{...enemy,hp:pierceHit.hp},'hit').hp,'Pierce Res Down affects the next pierce strike');
console.log('Zoma and the Spinewyrm subjob: ally recipients, no application on a miss, calibrated follow-on damage and expiry.');

const shadowlynx=await buff('UN_LW_P_SDLX_02','SK_LW_EC_SDLX_02_C_01B',true);
const chainGrant='map-granted-debuff:BUFF_LW_SDLX_02_M_3_S_EN';
assert.deepEqual(getUnit(shadowlynx,'a1').status[chainGrant]?.rows,[['type-chain-res','Type Chain Res',-30,3]]);
assert.equal(getUnit(shadowlynx,'a2').status[chainGrant],undefined,'the type-chain grant is caster-only');
const preparedShadowlynx={...getUnit(shadowlynx,'a1'),report:ally.report};
const targetWithChain={...enemy,chains:{type:{key:'slash',hits:3},element:null},
 report:{...enemy.report,offense:{'Type Chain Resistance':50}}};
const chainHit=patch(preparedShadowlynx,targetWithChain,'hit');
assert.deepEqual([chainHit.status['map-stat:type-chain-res:down']?.delta,chainHit.status['map-stat:type-chain-res:down']?.turns],[-30,3]);
console.log('Shadowlynx the Crystalborn: caster-only chain resistance rider resolves after a landed hit.');

// The grant must affect the very first landed hit, not merely a later hit
// after the resistance status appears. A miss still applies the opening row.
const rikku=await buff('UN_FFX2_P_RIKK','SK_FFX2_EC_RIKK_C_02B',null);
const unitGrant='map-granted-debuff:BUFF_FFX2_RIKK_M_2_S_2_EN';
assert.deepEqual(getUnit(rikku,'a1').status[unitGrant]?.rows,[['uar','Unit Attack Res',-15,3,'before']]);
assert.equal(getUnit(rikku,'a2').status[unitGrant],undefined);
const protectedEnemy={...enemy,report:{...enemy.report,stats:{...enemy.report.stats,uar:40}}};
const rook={...getUnit(rikku,'a1'),report:ally.report};
const resultAt=(a,b,outcome='hit',moveId='strike')=>resolveMapAction(stage([a,b],a.key),{moveId,targetKey:b.key,hitOutcome:outcome});
const hpAfter=(a,b,outcome='hit')=>patch(a,b,outcome).hp;
const normal={...rook,status:{}};
const freshHp=hpAfter(rook,protectedEnemy);
assert.ok(freshHp<hpAfter(normal,protectedEnemy));
const existing=(amount)=>({...protectedEnemy,status:{'map-stat:uar:down':{delta:-amount,turns:2}}});
assert.equal(freshHp,hpAfter(normal,existing(15)));
assert.equal(freshHp,hpAfter(rook,existing(10)),'weaker active reduction is replaced, not added');
assert.equal(hpAfter(rook,existing(25)),hpAfter(normal,existing(25)),'stronger active reduction wins');
const firstPreview=previewMapAction(stage([rook,protectedEnemy],rook.key),{moveId:'strike',targetKey:protectedEnemy.key});
assert.equal(firstPreview.targets[0].damage,protectedEnemy.hp-freshHp,'preview and execution agree on first hit');
const missPatch=patch(rook,protectedEnemy,'miss');
assert.equal(missPatch.hp??protectedEnemy.hp,protectedEnemy.hp);
assert.deepEqual([missPatch.status['map-stat:uar:down'].delta,missPatch.status['map-stat:uar:down'].turns],[-15,3]);
const basicStrike={...strike,battle:{...strike.battle,normal:true,unlimited:true}};
const basic={...rook,report:{...rook.report,moves:[basicStrike]}};
assert.equal(hpAfter(basic,protectedEnemy),hpAfter(normal,protectedEnemy),'same phase gate as other before-damage grants');
assert.ok(resultAt(rook,protectedEnemy).used);
console.log('Rikku: before-damage Unit Attack Res affects the first hit and its preview, applies on miss, and uses the strongest reduction without stacking.');
const bloom=await buff('UN_LW_P_ELSR_02','SK_LW_ELSR_02_S_2',null);
const waterGrant='map-granted-debuff:BUFF_LW_ELSR_02_S_2_1_EN';
assert.deepEqual(getUnit(bloom,'a1').status[waterGrant]?.rows,[['ewa','Water Res',-15,3,'before']]);
const waterStrike={...strike,element:6};
const water={...getUnit(bloom,'a1'),report:{...ally.report,moves:[waterStrike]}};
const dry={...water,status:{}};
const waterRes={...enemy,report:{...enemy.report,stats:{...enemy.report.stats,ewa:40}}};
assert.ok(hpAfter(water,waterRes)<hpAfter(dry,waterRes));
assert.equal(hpAfter(water,waterRes),hpAfter(dry,{...waterRes,status:{'map-stat:ewa:down':{delta:-15,turns:3}}}));
const lightning={...water,report:{...water.report,moves:[{...strike,element:5}]}};
assert.equal(hpAfter(lightning,waterRes),hpAfter({...lightning,status:{}},waterRes),'water reduction must not be used for lightning damage');
console.log('Elsirelle the Blazing Bloom: opening Water Res applies to water damage only, on the triggering hit.');
const bonusHit={...strike,attackType:0,element:0,battle:{...strike.battle,ignoresChains:true,ignoresAttackTypeBonus:true}};
const proc={...rook,report:{...rook.report,moves:[bonusHit]}};
const bonusPatch=patch(proc,protectedEnemy,'hit');
assert.equal(bonusPatch.hp,hpAfter({...proc,status:{}},protectedEnemy));
assert.equal(bonusPatch.status?.['map-stat:uar:down'],undefined,'a separately compiled follow-up does not re-trigger ability-only resistance grants');
const native={...rook,report:{...rook.report,moves:[{...strike,down:{uarDown:20}}]}};
assert.equal(hpAfter(native,protectedEnemy),hpAfter({...native,status:{}},protectedEnemy),'the attack’s own stronger opening break wins');
const raegen=await buff('UN_LW_P_REGN','SK_LW_REGN_S_2_B',true);
const elementChainGrant='map-granted-debuff:BUFF_LW_REGN_S_2_B_S_3_EN1';
const typeChainGrant='map-granted-debuff:BUFF_LW_REGN_S_2_B_S_3_EN2';
const chainAttacker=getUnit(raegen,'a1');
assert.ok(chainAttacker.status.courage);
assert.deepEqual(chainAttacker.status[elementChainGrant]?.rows,[['element-chain-res','Elemental Chain Res',-25,3,'before']]);
assert.deepEqual(chainAttacker.status[typeChainGrant]?.rows,[['type-chain-res','Type Chain Res',-25,3,'before']]);
assert.equal(getUnit(raegen,'a2').status[typeChainGrant],undefined,'opening chain riders are caster-only');
const armedRaegen={...chainAttacker,report:{...ally.report,moves:[waterStrike]}};
const twoChains={...enemy,chains:{type:{key:'asl',hits:2},element:{key:'ewa',hits:2}},
 report:{...enemy.report,offense:{'Type Chain Resistance':40,'Elemental Chain Resistance':40}}};
const chainStatus={'map-stat:type-chain-res:down':{delta:-25,turns:3},'map-stat:element-chain-res:down':{delta:-25,turns:3}};
const toned={...armedRaegen,status:{}};
assert.ok(hpAfter(armedRaegen,twoChains)<hpAfter(toned,twoChains),'both chain resistance reductions apply before the first hit');
assert.equal(hpAfter(armedRaegen,twoChains),hpAfter(toned,{...twoChains,status:chainStatus}));
console.log('Raegen: Leave This to Me grants both caster-only chain resistance breaks; both affect the same hit.');
