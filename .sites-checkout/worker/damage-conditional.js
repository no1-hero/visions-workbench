// Skill / SkillExc records, December 6 archive. dst=0 changes the current
// damage modifier. Healing, linked actions and effect strength are separate.
const conditionalEffectLabels={
  83:'AP Auto-Restore',84:'Poison',85:'Blind',86:'Sleep',87:'Silence',88:'Paralysis',89:'Confusion',
  90:'Charm',95:'Haste',96:'Slow',99:'Immobilize',100:'Disable',101:'Berserk',102:'Doom',
  104:'Reraise',106:'Shell',110:'Float',113:'Courage',501:'HP Absorption',512:'Follow-up',549:'Curse',
};
function describeDamageCondition({tar,type,calc}){
  if(![0,1].includes(tar))return null;
  const stat=({21:'ATK',22:'DEF',23:'MAG',24:'SPR',310:'Unit Attack Res',311:'Area Attack Res',321:'Slash Attack Res Piercing Rate',347:'Healing Power'})[type];
  const element=['Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'][type-42];
  const label=calc===4?conditionalEffectLabels[type]:calc===3&&element?element+' Res Down':
    stat&&[0,1].includes(calc)?stat+(calc===0?' Up':' Down'):null;
  return label?{id:[tar,type,calc].join(':'),label,side:tar===0?'caster':'enemy'}:null;
}
const hitListField={key:'targets',label:'Targets in the ability’s hit list',min:1,max:99,
  help:'Enter the hit-list count, not hits per target. Allies, obstacles, and boss parts are not verified.'};
const effectTargetCurves={
  SK_LB_LW_ALIA_01:[7,'BUFF_LB_LW_ALIA_01','target',46,3,1,'Lightning Res',1,'eth'],
  SK_LB_LW_ALIA_01_B:[7,'BUFF_LB_LW_ALIA_01','target',46,3,1,'Lightning Res',1,'eth'],
  SK_LB_LW_GRSR_04:[7,'BUFF_LB_LW_GRSR_04_S','self',4,10,2,'Caster CT',10],
  SK_LW_SRKN_EN_A_01:[7,'BUFF_LW_SRKN_EN_A_01','target',347,1,2,'Healing Power',1],
  SK_LW_HLNA_03_M_1:[8,'BUFF_LW_HLNA_03_M_1_2','target',86,30,2,'Sleep base rate',1],
};
const targetCurve=(formula,breakpoint,rate)=>({formula,breakpoint,rate});
function boundedCurveDelta({formula,breakpoint,rate},raw,{min=1,max=99}={}){
  if(raw==null||raw===''||!Number.isInteger(Number(raw))||Number(raw)<min||Number(raw)>max)return null;
  const n=Math.min(Number(raw),breakpoint);
  return formula===0?Math.floor(n*rate/breakpoint):Math.floor((100-Math.floor(n*100/breakpoint))*rate/100);
}
// The archive's strength exception names the precise recipient and child.
export function compileDebuffCountEffects(record,effects,links={}){
  const out=[];
  for(const row of record.data?.strength??[]){
    if(row.type!==78||row.formula!==40||row.calc!==0||row.dst!==8||
      !Number.isInteger(row.val1)||row.val1<1||!Number.isInteger(row.rate1)||row.rate1<=0)continue;
    const id=links[row.exc], d=effects[id]?.data;
    if(!record.effectIds?.target?.includes(id)||!d||d.timing!==2||d.chktiming!==2||d.chktgt||
      d.conds?.length||d.tag1?.length||d.continues?.length||d.id1||d.type2||
      d.type1!==549||d.calc1!==30||!Number.isInteger(d.rate)||d.rate<1||
      d.rate+row.val1*row.rate1>100||!Number.isInteger(d.turn)||d.turn<1)continue;
    out.push({id,dst:8,label:'Curse base rate',scale:1,base:d.rate,timing:d.timing,turns:d.turn,
      input:'debuffs',conditionRef:row.exc,curve:targetCurve(40,row.val1,row.rate1)});
  }
  return out;
}
export function compileTargetCountEffects(record,effects){
  const spec=effectTargetCurves[record.id];
  if(!spec)return [];
  const [dst,id,side,type,calc,timing,label,scale,lane]=spec;
  const rows=(record.data?.strength??[]).filter(r=>r.type===75&&r.dst===dst&&r.calc===0&&[0,1].includes(r.formula)&&Number.isInteger(r.val1)&&r.val1>0&&Number.isFinite(r.rate1));
  const d=effects[id]?.data;
  if(rows.length!==1||!record.effectIds?.[side]?.includes(id)||!d||d.type1!==type||d.calc1!==calc||
     d.timing!==timing||d.conds?.length||d.tag1?.length||d.chktgt||d.id1||
     (dst===7&&d.rate!=null&&d.rate!==100))return [];
  const base=dst===8?d.rate:d.val11??d.val1;
  if(!Number.isFinite(base))return [];
  const {formula,val1,rate1}=rows[0];
  return [{id,dst,label,scale,lane,base,timing,turns:d.turn??null,curve:targetCurve(formula,val1,rate1)}];
}
export function evaluateTargetCountEffects(move,state={}){
  return (move?.targetCountEffects??[]).map(rule=>{
    const n=state[rule.input];
    const delta=rule.input==='debuffs'?
      (n!=null&&n!==''&&Number.isInteger(Number(n))&&Number(n)>=0?Math.min(rule.curve.breakpoint,Number(n))*rule.curve.rate:null):
      boundedCurveDelta(rule.curve,state.targets);
    return {...rule,delta,value:delta==null?null:(rule.base+delta)/rule.scale};
  });
}
export function damageStateFields(move){
  const rules=[...(move?.damageState?.rules??[])],effects=move?.targetCountEffects??[];
  if(effects.some(r=>!r.input)&&!rules.some(r=>r.key==='targets'))
    rules.push({...hitListField,minimum:hitListField.min});
  if(effects.some(r=>r.input==='debuffs')&&!rules.some(r=>r.key==='debuffs'))
    rules.push({key:'debuffs',label:'Debuffs on the affected unit',minimum:0,max:99});
  return rules;
}
export function applyTargetCountStatusRates(effects,results){
  return effects?.map(effect=>{
    const match=results.find(row=>row.dst===8&&row.id===effect.id);
    return match?.value!=null?{...effect,rate:match.value,variableRate:false}:effect;
  });
}
export function targetCountResDownRules(results){
  return results.filter(row=>row.lane&&row.timing===1&&row.value<0).map(row=>({
    effect:row.lane,operation:'reduce',amount:-row.value,timing:'before',source:'Hit-list count',
  }));
}
// Formula 51 also appears on distance-based moves. The confirmed Tempest
// fingerprint is a hit-list ramp; do not reinterpret every 76/51 row.
export function verifiedMapHitListRamp(record,row){
  return record.id==='SK_FF15_GLDS_S_1'&&row.type===76&&row.formula===51&&
    row.dst===0&&row.calc===0&&row.val1===2&&row.val2===3&&row.rate1===15&&
    !row.exc&&/more targets|number of targets/i.test(record.description??'');
}
export function damageStateRules(record,extras={},mapBattle=false){
  const data=record.data??{},description=record.description??'',rules=[],unresolved=[];
  const add=(key,label,max,op,value,other={})=>rules.push({key,label,max,op,value,...other});
  if(Number.isFinite(data.hp_bonus)&&data.hp_bonus>0)
    add('hpMissing','Caster HP missing (%)',100,'percent',data.hp_bonus);
  for(const r of data.strength??[]){
    const {type,formula,dst,calc,val1,val2,rate1}=r;
    if(type===104&&typeof r.exc==='string'){
      if(!record.workbenchLinkedAdditional?.length)unresolved.push('Linked additional action damage is not calculated');
      continue;
    }
    if(dst!==0)continue;
    const numeric=Number.isFinite(rate1)&&Number.isInteger(val1)&&val1>0&&calc===0;
    if(numeric&&type===78&&formula===40)add('debuffs','Enemy debuffs at damage time',val1,'per',rate1);
    else if(numeric&&type===100&&formula===40&&val1===1){
      const source=extras[r.exc];
      const options=Array.isArray(source)?source.map(describeDamageCondition):[];
      if(!options.length||options.some(x=>!x)){unresolved.push('Unmapped caster/enemy status condition');continue;}
      const key='status:'+r.exc;
      const side=options.every(o=>o.side===options[0].side)?options[0].side:null;
      add(key,side==='caster'?'Caster effect at damage time':side==='enemy'?'Enemy effect at damage time':'Active effect at damage time',1,'any',rate1,{options});
    }
    else if(numeric&&[1,50,51,71].includes(type)&&formula===0){
      const [key,label]=({1:['koAllies','KO’d allies'],50:['actions','Caster action count'],51:['hitsTaken','Times caster took damage'],71:['enemyHitsTaken','Times enemy took damage']})[type];
      add(key,label,val1,'ramp',rate1);
    }
    else if(mapBattle&&verifiedMapHitListRamp(record,r))
      add(hitListField.key,hitListField.label,val2,'beyond',rate1,{minimum:1,start:val1-1,help:hitListField.help});
    else if(numeric&&type===76&&formula===51&&Number.isInteger(val2)&&val2>=val1&&/panel|squares?|distance|farther|further/i.test(description)&&!/more targets|number of targets/i.test(description))
      add('distance','Distance to enemy (panels)',val2,'beyond',rate1,{start:val1});
    else if(numeric&&[72,73].includes(type)&&formula===22)
      add(type===72?'height':'level',type===72?'Enemy tile height':'Enemy level',type===72?99:999,'multiple',rate1,{divisor:val1});
    else if(numeric&&[121,122].includes(type)&&formula===5)
      add('actions','Caster action count',999,'multiple',rate1,{divisor:type===121?3:4});
    else if(numeric&&type===75&&[0,1].includes(formula))
      add(hitListField.key,hitListField.label,hitListField.max,'target-curve',rate1,{minimum:hitListField.min,curve:targetCurve(formula,val1,rate1),help:hitListField.help});
    else if(numeric&&type===72&&formula===1&&rate1<0&&/based on target.s height/i.test(description))
      add('height','Enemy tile height (estimated curve)',99,'target-curve',rate1,{
        minimum:0,curve:targetCurve(formula,val1,rate1),
        help:'Optional estimate: uses formula 1 with tile height instead of hit-list count. Not calibrated against in-game damage.',
        estimate:'Continuous height curve extrapolated from formula 1; not verified in game.',
      });
    else unresolved.push('Unmapped damage rule '+type+'/'+formula);
  }
  if(record.workbenchReactionBase){
    add('incomingHpDamage','HP damage received',21474836,'linked-input',0);
    add('reactionArtifactPower','Artifact '+record.workbenchReactionBase.stat+' (engine status)',21474836,'linked-input',0);
  }
  if(record.workbenchLinkedAdditional?.length){
    add('linkedBaseDamage','Parent total HP damage (all targets)',21474836,'linked-input',0);
    add('linkedComboRate','Additional hit combo rate (%)',100,'linked-input',0);
  }
  if(data.conditional||data.condition)unresolved.push('Additional archive condition is not mapped');
  if(/increases? (?:in )?(?:dmg|damage|potency|power)|deals (?:significantly )?(?:greater|extra|more) (?:dmg|damage)|the lower own HP, the higher/i.test(description)&&
    /\b(?:when|depending|based on|according to|affected by|the higher|against fewer|against more)\b/i.test(description)&&!rules.length&&!unresolved.length&&
    !/dmg (?:limit|taken)|damage (?:limit|taken)|critical (?:hit|damage)|dmg up for/i.test(description))
    unresolved.push('Conditional damage in the description has no mapped archive rule');
  return {rules,unresolved:[...new Set(unresolved)],...(record.workbenchLinkedAdditional?.length?{linkedAdditional:record.workbenchLinkedAdditional}:{}),...(record.workbenchReactionBase?{reactionBase:record.workbenchReactionBase}:{})};
}
// Native SkillDamageValue: truncate at each of the engine's two divisions.
// The caller must supply LogSkill.baseSkillDamage and comboRate, not final HP loss.
export function linkedSkillDamageValue(base,raw,combo){
  if(![base,raw,combo].every(Number.isSafeInteger)||base<0||base>21474836||combo<0||combo>100||raw< -100||raw>100)return null;
  return Math.trunc(Math.trunc(base*(100+raw)/100)*combo/100);
}
export function evaluateDamageState(move,state={}){
  if(!move?.damageState)return {bonus:0,missing:[],unresolved:move?.conditional?['Conditional damage bonuses are excluded.']:[]};
  const missing=[],unresolved=[...move.damageState.unresolved];
  let bonus=0;
  for(const r of move.damageState.rules){
    const input=state[r.key];
    if(r.op==='linked-input')continue;
    if(r.op==='unverified'){unresolved.push(r.reason);continue;}
    if(input==null||input===''){missing.push(r.label);continue;}
    if(r.op==='any'){
      if(input!=='none'&&!r.options.some(o=>o.id===input)){missing.push(r.label);continue;}
      if(input!=='none')bonus+=r.value;
      continue;
    }
    const raw=Number(input);
    if(!Number.isFinite(raw)||raw<0){missing.push(r.label);continue;}
    if(r.op==='target-curve'){
      const delta=boundedCurveDelta(r.curve,input,{min:r.minimum,max:r.max});
      if(delta==null){missing.push(r.label);continue;}
      bonus+=delta;
      if(r.estimate)unresolved.push(r.estimate);
      continue;
    }
    const n=Math.min(r.max,r.op==='percent'?raw:Math.floor(raw));
    if(r.op==='per')bonus+=n*r.value;
    else if(r.op==='ramp')bonus+=Math.trunc(n*r.value/r.max);
    else if(r.op==='percent')bonus+=Math.trunc(n*r.value/100);
    else if(r.op==='beyond')bonus+=Math.max(0,n-r.start)*r.value;
    else if(r.op==='multiple'&&n>=r.divisor&&n%r.divisor===0)bonus+=r.value;
  }
  const b=state.linkedBaseDamage,c=state.linkedComboRate;
  const linkedAdditional=(move.damageState.linkedAdditional||[]).map(row=>({...row,value:b==null||b===''||c==null||c===''?null:linkedSkillDamageValue(Number(b),row.maximum,Number(c))}));
  const reaction=move.damageState.reactionBase, dmg=state.incomingHpDamage,gear=state.reactionArtifactPower;
  const reactionPower=reaction&&dmg!=null&&dmg!==''&&gear!=null&&gear!==''&&[dmg,gear].every(v=>Number.isSafeInteger(Number(v))&&Number(v)>=0)&&Number.isSafeInteger(reaction.rate)?Number(dmg)+Math.trunc(Number(gear)*reaction.rate/100):null;
  return {bonus,missing:[...new Set(missing)],unresolved:[...new Set(unresolved)],linkedAdditional,reactionPower};
}

// Role is a presentation/default heuristic, not an attack formula.
// Classify from unequipped bases; never let gear or the selected move change it.
export function workshopPrimaryRole(raw,basic){
  const rawKnown=Number.isFinite(raw?.atk)&&Number.isFinite(raw?.mag);
  const base=rawKnown?raw:basic;
  if(!Number.isFinite(base?.atk)||!Number.isFinite(base?.mag))return null;
  const high=rawKnown?200:350;
  if(base.atk>=high&&base.mag>=high)return 'hybrid';
  return base.mag>base.atk?'magic':'physical';
}
export function showWorkshopPrimaryStat(key,role){
  return key!=='atk'&&key!=='mag'||!role||role==='hybrid'||key===(role==='magic'?'mag':'atk');
}

export const workshopLuckAccuracy=luck=>Number.isFinite(luck)&&luck>=0?.5*luck**.96:null;

export function workshopAccuracyTotal(dex,luck,accuracy=0){
  return [dex,luck,accuracy].every(Number.isFinite)&&dex>=0&&luck>=0?
    55*dex**.2+workshopLuckAccuracy(luck)+accuracy:null;
}
export function workshopAvoidanceTotal(agi,luck,evasion=0){
  return [agi,luck,evasion].every(Number.isFinite)&&agi>=0&&luck>=0?
    1.1*agi**.9+.5*luck**.96+evasion:null;
}
