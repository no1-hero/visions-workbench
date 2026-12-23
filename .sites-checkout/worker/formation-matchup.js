
// Measure the alpha bounds of the exact in-game file. CSS frames the original
// image; no substitute assets, stretching or separate artwork are generated.
const labArtFrameCache=new Map();
function fitLabArt(img){
  if(!img.naturalWidth||!img.naturalHeight)return;
  const source=img.currentSrc||img.src;
  let fit=labArtFrameCache.get(source);
  if(fit===undefined){
    fit=null;
    try{
      const sample=document.createElement('canvas'), factor=192/Math.max(img.naturalWidth,img.naturalHeight);
      const w=sample.width=Math.max(1,Math.round(img.naturalWidth*factor));
      const h=sample.height=Math.max(1,Math.round(img.naturalHeight*factor));
      const ctx=sample.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(img,0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h).data;
      let minX=w,minY=h,maxX=-1,maxY=-1;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        if(pixels[(y*w+x)*4+3]<38)continue;
        minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
      }
      if(maxX>=minX&&maxY>=minY){
        const extent=Math.max(maxX-minX+1,maxY-minY+1);
        const pct=88/extent;
        fit={width:w*pct,height:h*pct,left:50-(minX+maxX+1)*pct/2,top:95-(maxY+1)*pct,
          contentHeight:(maxY-minY+1)*pct};
      }
    }catch{/* Fall back to the original contained image. */}
    labArtFrameCache.set(source,fit);
  }
  if(fit){
    for(const k of ['width','height','left','top'])img.style[k]=fit[k]+'%';
    img.dataset.labArtFit='alpha';
    img.dataset.labArtContentHeight=fit.contentHeight.toFixed(1);
  }
}
// Diagnostic-only intervention: hold the exact incoming hit constant.
export function incomingSlashControl(rows){
  if(!Array.isArray(rows)||rows.length!==2||!rows.every(row=>row?.input&&
      row.input.targetType==='asl'&&Number.isFinite(row.input.typePen)&&row.input.typePen>0&&
      Number.isFinite(row.damage)&&Number.isFinite(row.hp)&&row.hp>0&&
      !row.assumptions?.length))return null;
  const [a,b]=rows;
  if(a.input.typePen!==b.input.typePen||a.move?.id!==b.move?.id)return null;
  const sides=rows.map(row=>{
    const control=calculateWorkshopDamage({...row.input,typePen:0}).total;
    return {damage:row.damage,control,hp:row.hp,def:row.input.def,slashRes:row.input.type,
      onHitLethal:row.damage>=row.hp,survival:row.survival||[]};
  });
  if(sides.some(side=>!Number.isFinite(side.control)))return null;
  return {pen:a.input.typePen,sides,
    change:sides[1].damage-sides[0].damage,controlChange:sides[1].control-sides[0].control};
}
export function openMatchupMove(finishers,followRefresh){
  return followRefresh?finishers.querySelector('details[data-lab-move][open]')?.dataset?.labMove:undefined;
}
import {CT_THRESHOLD,simulateTurns,ticksToTurn} from '/turn-calculator.js';
import {writeMatchupMapHandoff,writeMapTurnSources,writeMatchupScenario,readMatchupScenario,readMatchupScenarioStarts,normalizeMatchupScenario,readMatchupMapHandoff,mapPracticeSourceMatches,carryPracticeMapPlacements} from '/matchup-map-handoff.v1.js';
import {accuracyForGoal, forecastCriticalChance, abilityStartingInputs, battleFaith, damageForecastAssumptions, damageDefenseGaps, selectedResistanceKeys, unmatchedSpeciesBonuses, calculateWorkshopDamage, forecastTargetEffectInput, projectKitDefenses, maxChainLinks, damageStateFields, evaluateDamageState, evaluateTargetCountEffects, targetCountResDownRules, currentFormationStorageKey, currentFormationSearch, followFormationMember} from '/damage-calc.forecast-assumptions-v1.js';
export const formationTemplateKey='visions-workshop:formation-templates:v1';
// A practice starter uses one recorded job group; tracks are diversity
// hints only. It is not a synergy score or a tournament legality check.
export function buildPracticeStarter(units){
  const groups=new Map();
  const lane=unit=>/tank/i.test(unit.track)?'tank':/support/i.test(unit.track)?'support':/attack|missile|evasion/i.test(unit.track)?'offense':'unknown';
  for(const unit of units)for(const group of unit.groups??[]){
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(unit);
  }
  let best=null;
  for(const [group,rows] of groups){
    const selected=[],seen=new Set();
    for(const role of ['tank','support','offense']){
      const unit=rows.find(u=>lane(u)===role);
      if(unit){selected.push(unit);seen.add(unit.id);}
    }
    const diverse=selected.length;
    for(const unit of rows)if(selected.length<3&&!seen.has(unit.id)&&!selected.some(x=>x.mainJob===unit.mainJob)){
      selected.push(unit);seen.add(unit.id);
    }
    if(selected.length===3&&(!best||best.diverse<diverse))best={group,diverse,units:selected};
  }
  return best;
}
export function practiceFormationSearch(units,mode){
  const query=new URLSearchParams({'vision-mastery':'0'});
  const cap=mode==='1'?5:3;
  for(const [i,unit] of units.entries()){
    const slot=unit.practiceSlot??i+1;
    if(slot>=1&&slot<=cap)query.set((slot===1?'':'p'+slot+'-')+'unit',unit.id);
  }
  return '?'+query;
}
export function formationSnapshots(raw){
  try{
    const list=JSON.parse(raw||'[]');
    if(!Array.isArray(list))return [];
    return list.filter(row=>typeof row?.name==='string'&&row.name.trim()&&row.name.length<=48&&typeof row.search==='string'&&row.search.startsWith('?')&&row.search.length<=16000&&
      ['unit','p2-unit','p3-unit','p4-unit','p5-unit'].some(key=>new URLSearchParams(row.search).get(key)?.trim())).slice(0,24);
  }catch{return [];}
}
// Metrics never share a scale with unlike units. Use a common zero
// within a pair; a known cap (hit chance) remains fixed across swaps.
export function swapChartPair(a,b,ceiling=null){
  if(![a,b].every(x=>Number.isFinite(x)&&x>=0))return null;
  if(ceiling!==null&&(!Number.isFinite(ceiling)||ceiling<=0||a>ceiling||b>ceiling))return null;
  return {max:ceiling??Math.max(a,b,1),values:[a,b]};
}
const swapFields={gear1:'Equipment 1',gear2:'Equipment 2',gear3:'TMR',esper:'Esper',card1:'Vision Card 1',card2:'Vision Card 2'};
const supportSwapFields={support1:'Support 1',support2:'Support 2'};
const swapSupportIndex=field=>field==='support1'?0:field==='support2'?1:-1;
const canonicalValue=value=>Array.isArray(value)?value.map(canonicalValue):value&&typeof value==='object'?
  Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonicalValue(value[key])])):value;
const same=(a,b)=>JSON.stringify(canonicalValue(a))===JSON.stringify(canonicalValue(b));
const buildSettings=({members,inspect,equipmentSuggestions,...rest})=>rest;
const rawInspectKeys=new Set(['inspect','gear-upgrade','mode','style','view']);
const rawSettings=(search,slotKey,field)=>{
  const allowed=new Set([slotKey,slotKey+'-tier',...(field.startsWith('gear')?[slotKey+'-type',slotKey+'-observed']:[]),
    ...(field==='esper'?['-stage','-board','-resonance'].map(suffix=>slotKey+suffix):[])]);
  return [...new URLSearchParams(search)].filter(([key,value])=>value&&!rawInspectKeys.has(key)&&!allowed.has(key)).sort(([a],[b])=>a.localeCompare(b));
};
export function validateSingleLoadoutSwap(before,after,beforeSearch='',afterSearch=''){
  if(!Array.isArray(before?.members)||!Array.isArray(after?.members)||!same(buildSettings(before),buildSettings(after)))
    throw Error('The saved variant must use the same team and account settings.');
  const left=before.members.toSorted((a,b)=>a.slot-b.slot),right=after.members.toSorted((a,b)=>a.slot-b.slot);
  if(left.length!==right.length||left.some((row,i)=>row.slot!==right[i].slot))throw Error('Keep the same Formation slots.');
  const labels={...swapFields,...supportSwapFields};
  const fieldValue=(row,field)=>swapSupportIndex(field)>=0?(row.supports?.[swapSupportIndex(field)]??null):row.loadout?.[field];
  const differences=left.flatMap((row,i)=>Object.keys(labels).flatMap(field=>{
    const from=fieldValue(row,field),to=fieldValue(right[i],field);
    return from===to?[]:[{slot:row.slot,field,label:labels[field],from,to}];
  }));
  if(differences.length>1&&differences.some(row=>swapSupportIndex(row.field)>=0))
    throw Error('Keep the units and other loadout slots unchanged. Replace exactly one support or item.');
  if(differences.length!==1||!differences[0].from||!differences[0].to)
    throw Error('Replace exactly one equipped item, Esper, Vision Card or support ability. Additions, removals and multiple changes are not swaps.');
  const change=differences[0],slotKey=(change.slot===1?'':'p'+change.slot+'-')+change.field;
  const normalize=({loadout,tiers,equipmentTypes,observedEquipment,...row})=>{
    const omit=values=>Object.fromEntries(Object.entries(values||{}).filter(([key])=>row.slot!==change.slot||key!==change.field));
    if(row.slot===change.slot&&change.field==='esper')delete row.esper;
    if(row.slot===change.slot&&change.field==='card2')delete row.subRank;
    const index=swapSupportIndex(change.field);
    if(row.slot===change.slot&&index>=0)row.supports=(row.supports??[null,null]).map((id,i)=>i===index?null:id);
    return {...row,loadout:omit(loadout),tiers:omit(tiers),equipmentTypes:omit(equipmentTypes),observedEquipment:omit(observedEquipment)};
  };
  if(!same(left.map(normalize),right.map(normalize))||!same(rawSettings(beforeSearch,slotKey,change.field),rawSettings(afterSearch,slotKey,change.field)))
    throw Error('Keep the units, supports, Truststones and other loadout slots unchanged.');
  return change;
}
export function catalogSwapSearch(baselineSearch,slot,choice){
  if(!Number.isInteger(slot)||slot<1||slot>5||!Object.hasOwn(swapFields,choice?.field)||!choice.id)
    throw Error('Choose one catalog replacement in an occupied slot.');
  const key=(slot===1?'':'p'+slot+'-')+choice.field;
  const params=new URLSearchParams(baselineSearch);
  if(!params.get(key)?.trim())throw Error('A catalog swap must replace an equipped item.');
  params.set(key,choice.id);
  for(const suffix of ['-tier',...(choice.field.startsWith('gear')?['-type','-observed']:choice.field==='esper'?['-stage','-board']:[])])params.delete(key+suffix);
  if(choice.type)params.set(key+'-type',choice.id+':'+choice.type);
  return '?'+params;
}
export function swapUsesReservedGear(build,change){
  const group=change?.field.startsWith('gear')?['gear1','gear2','gear3']:
    change?.field.startsWith('card')?['card1','card2']:['esper'];
  return (build?.members??[]).some(member=>member.slot!==change.slot&&member.loadout?.unit&&
    group.some(field=>member.loadout[field]===change.to));
}
const swapMoveKey=move=>JSON.stringify([move.id,move.mode,move.source?.kind||'',move.source?.slot||'',move.source?.id||'']);
const fixedMove=(unit,key)=>unit.moves.find(move=>swapMoveKey(move)===key);
export function compareFixedLoadoutMoves(before,after,opponent,outKey,inKey,opts){
  const out0=fixedMove(before,outKey),out1=fixedMove(after,outKey),incoming=fixedMove(opponent,inKey);
  return {
    offense:out0&&out1?[matchupMove(before,opponent,out0,opts),matchupMove(after,opponent,out1,opts)]:null,
    defense:incoming?[matchupMove(opponent,before,incoming,opts),matchupMove(opponent,after,incoming,opts)]:null
  };
}
const comparisonDamageReady=row=>Number.isFinite(row?.damage)&&!row.assumptions?.length&&
  !row.damageState?.missing?.length&&!row.hitListEffects?.some(effect=>effect.value===null);
const comparisonDamage=row=>comparisonDamageReady(row)?row.damage:null;
// Apply the cutoff before display rounding; percent change needs a positive baseline.
export function swapReportBand(rows){
  const comparable=rows.filter(([,a,b])=>Number.isFinite(a)&&a>0&&Number.isFinite(b));
  for(const floor of [5,1]){
    const shown=comparable.filter(([,a,b])=>100*Math.abs(b-a)>=floor*a);
    if(shown.length)return {floor,shown};
  }
  return {floor:null,shown:[]};
}
const comparisonAssumption=note=>note.replace(/^Unknown defenses treated as 0:/,'Missing defense inputs:');
// Only report a threshold crossing, not a swap that merely improves a number.
export function fixedSwapThreshold(before,after,goal,minimumHit){
  if(!before||!after)return null;
  const hit=row=>Number.isFinite(row.hit?.value)?row.hit.value:null;
  const hp=row=>Number.isFinite(row.hp)&&row.hp>0?row.hp:null;
  if(goal==='hit'){
    const a=hit(before),b=hit(after);
    return a!==null&&b!==null&&a<minimumHit&&b>=minimumHit?{margin:b-minimumHit,headline:a+'% → '+b+'% hit'}:null;
  }
  const damageDelta=after.damage-before.damage;
  if(!comparisonDamageReady(before)||!comparisonDamageReady(after)||hp(before)===null||hp(after)===null||
    (before.survival??[]).length||(after.survival??[]).length)return null;
  if(goal==='survive'){
    const a=hp(before)-before.damage,b=hp(after)-after.damage;
    return a<=0&&b>0?{margin:b,headline:'Survives on '+b.toLocaleString()+' HP after the hit'}:null;
  }
  if(goal==='ko'){
    if(hit(before)===null||hit(after)===null||hit(after)<minimumHit||after.damage<hp(after))return null;
    return before.damage<hp(before)||hit(before)<minimumHit?
      {margin:after.damage-hp(after),headline:'KO on hit · '+hit(after)+'% hit'+(damageDelta?' · '+(damageDelta>0?'+':'')+damageDelta.toLocaleString()+' damage':'')}:null;
  }
  return null;
}

export function quickSwapKo(rows){
  if(rows?.length!==2||!rows.every(row=>comparisonDamageReady(row)&&Number.isFinite(row.hp)&&row.hp>0&&
    Number.isFinite(row.hit?.value)&&row.hit.value>0&&!row.unknownDefenseLanes?.length&&Array.isArray(row.survival))||rows[0].hp!==rows[1].hp)
    return {before:null,after:null,crossed:false};
  const outcomes=rows.map(row=>row.damage<row.hp?false:row.survival.length?null:true);
  return {before:outcomes[0],after:outcomes[1],crossed:outcomes.every(x=>x!==null)&&outcomes[0]!==outcomes[1]};
}
// A higher stat is not a recommendation. Hold attacks, target and settings constant.
export function matchupGearVerdict(offense,defense,tempo,minimumHit=100){
  if(![offense,defense].every(pair=>pair?.length===2&&pair.every(row=>comparisonDamageReady(row)&&
      Number.isFinite(row.hit?.value)&&Number.isFinite(row.hp)&&row.hp>0)))return null;
  const damage=(pair,i)=>pair[i].damage, hit=(pair,i)=>pair[i].hit.value, left=(pair,i)=>pair[i].hp-pair[i].damage;
  const beforeKo=damage(offense,0)>=offense[0].hp&&hit(offense,0)>=minimumHit&&!offense[0].survival?.length;
  const survives=i=>left(defense,i)>0||Boolean(defense[i].survival?.length);
  if((beforeKo&&(damage(offense,1)<offense[1].hp||hit(offense,1)<minimumHit||offense[1].survival?.length))||
      (survives(0)&&!survives(1))||(hit(offense,0)>=minimumHit&&hit(offense,1)<minimumHit)||
      (tempo?.[0].opens==='selected'&&tempo[1].opens!=='selected')||(tempo?.[0].laps&&!tempo[1].laps))
    return {win:null,rejected:true,loss:true};
  const crossed=[['survive',defense],['ko',offense],['hit',offense]].flatMap(([goal,pair],i)=>{
    const result=fixedSwapThreshold(pair[0],pair[1],goal,minimumHit);
    if(goal==='survive'&&(hit(defense,0)===0||hit(defense,1)===0))return [];
    return result?[{...result,goal,priority:4-i}]:[];
  });
  if(tempo?.[1].opens==='selected'&&tempo[0].opens!=='selected')
    crossed.push({headline:'Acts first in the two-unit CT forecast',priority:1,margin:tempo[1].agi-tempo[0].agi});
  else if(tempo?.[1].laps&&!tempo[0].laps)
    crossed.push({headline:'Two readiness turns before this opponent in the CT forecast',priority:1,margin:tempo[1].agi-tempo[0].agi});
  const downside=[
    ['Outgoing damage',damage(offense,0),damage(offense,1),1],['Outgoing hit chance',hit(offense,0),hit(offense,1),1,'%'],
    ['Incoming damage',damage(defense,0),damage(defense,1),-1],['HP after incoming hit',left(defense,0),left(defense,1),1],
    ['Enemy hit chance',hit(defense,0),hit(defense,1),-1,'%'],['AGI',tempo?.[0].agi,tempo?.[1].agi,1]
  ].filter(([,a,b,sign])=>Number.isFinite(a)&&Number.isFinite(b)&&(b-a)*sign<0);
  return {win:crossed[0]??null,downside,loss:downside.length>0};
}
const validBattleAgi=value=>Number.isFinite(value)&&value>=1&&value<=999;
function openingTempo(agi,opponentAgi,limit,startingCt=0){
  const combatants=[agi,opponentAgi].map((value,i)=>({agi:value,start:i?0:startingCt,spend:CT_THRESHOLD,status:'normal'}));
  const events=simulateTurns({combatants,limit:limit??2*ticksToTurn(Math.min(agi,opponentAgi))});
  const yours=events.filter(row=>row.unit===0),theirs=events.filter(row=>row.unit===1);
  const a=yours[0],b=theirs[0],second=yours[1];
  const exactTie=(left,right)=>left?.tick===right?.tick&&agi===opponentAgi&&Math.abs(left.ct-right.ct)<1e-9;
  return {agi,first:a?.tick,second:second?.tick,opposingFirst:b?.tick,opposingSecond:theirs[1]?.tick,
    firstCt:a?.ct,opposingFirstCt:b?.ct,
    opens:!a?'opponent':!b?'selected':exactTie(a,b)?'tie':events[0]?.unit===0?'selected':'opponent',
    laps:!!(second&&(!b||(!exactTie(second,b)&&events.indexOf(second)<events.indexOf(b))))};
}
export function fixedSwapTempo(before,after,opponent){
  const [a,b,c]=[before,after,opponent].map(unit=>unit?.stats?.spd);
  return [a,b,c].every(validBattleAgi)?[openingTempo(a,c),openingTempo(b,c)]:null;
}
export function minimumOpeningAgi(current,opponentAgi,goal,cap=999){
  if(!validBattleAgi(current)||!validBattleAgi(opponentAgi)||!Number.isInteger(cap)||cap<1||cap>999||
    !['before','lap'].includes(goal))return null;
  const actorWins=tempo=>goal==='lap'?tempo.laps:tempo.opens==='selected';
  const horizon=ticksToTurn(opponentAgi);
  for(let agi=current;agi<=cap;agi+=1){
    const tempo=openingTempo(agi,opponentAgi,horizon);
    if(actorWins(tempo))return {agi,delta:agi-current,tick:goal==='lap'?tempo.second:tempo.first,opponentTick:tempo.opposingFirst};
  }
  return null;
}
// Return the smallest whole AGI increase that changes this opening, not a
// synthetic faster build. Share the horizon with the opponent's first turn.
export function openingBreakpointStrip(actor,opponent,startingCt=0){
  const agi=actor?.stats?.spd,rival=opponent?.stats?.spd;
  if(actor?.approximateLoadout||opponent?.approximateLoadout||!validBattleAgi(agi)||!validBattleAgi(rival))return null;
  const base=openingTempo(agi,rival);
  const horizon=Math.max(base.first,base.opposingFirst);
  let next=null;
  for(let delta=1;delta+agi<=999;delta++){
    const candidate=openingTempo(agi+delta,rival,horizon);
    const outcomes=[];
    if(base.opens!=='selected'&&candidate.opens==='selected')outcomes.push('Acts first');
    if(!base.laps&&candidate.laps)outcomes.push('Two turns before opponent');
    if(candidate.first<base.first)outcomes.push('First turn one tick earlier or better');
    if(outcomes.length){next={delta,agi:candidate.agi,tick:candidate.first,ct:candidate.firstCt,outcomes};break;}
  }
  const whatIf=Number.isFinite(startingCt)&&startingCt>0&&startingCt<=CT_THRESHOLD?
    openingTempo(agi,rival,horizon,startingCt):null;
  return {base,next,whatIf,horizon};
}
// These are independent preconditions under the fixed Lab assumptions,
// not a claim that the game executes the three events as a combo.
export function simultaneousLabGoals(tempo,incoming,outgoing,minHit){
  const usable=row=>row&&Number.isFinite(row.damage)&&row.damage>=0&&!row.damageState?.missing?.length&&
    !row.hitListEffects?.some(effect=>effect.value===null)&&!row.assumptions?.length;
  const hp=usable(incoming)&&Number.isFinite(incoming.hp)&&incoming.hp>0&&!incoming.survival?.length?
    incoming.hp-incoming.damage:null;
  const hit=Number.isFinite(outgoing?.hit?.value)?outgoing.hit.value:null;
  const order=tempo?.opens==='selected'?true:tempo?.opens==='opponent'?false:null;
  const tests={order,survive:hp===null?null:hp>0,response:hit===null?null:hit<minHit?false:usable(outgoing)?true:null};
  const verdict=Object.values(tests).includes(false)?'fails':Object.values(tests).includes(null)?'unresolved':'passes';
  return {verdict,tests,hp,hit,response:usable(outgoing)?outgoing.damage:null};
}
const n=(v)=>Number.isFinite(v)?v:0;
const rowKit=(unit)=>Object.values(unit.kit?.defender??{}).flatMap(group=>group.flatMap(skill=>skill.rows));
// Match only structured archive evidence. A kit entry can become active, not
// a promise that its caster used it or that a removal lands.
const matchupDefenseFlags={targetCourage:['courage','Courage'],targetReraise:['reraise','Reraise'],targetProtect:['protect','Protect'],targetShell:['shell','Shell'],targetDispelGuard:['dispel','Dispel protection']};
const matchupRemovalNames={courage:'Remove Courage',reraise:'Remove Reraise',protect:'Remove Protect',shell:'Remove Shell',haste:'Remove Haste',dispel:'Dispel All Buffs',barrier:'Barrier Break','physical-boost':'Remove Physical Damage Boost','magic-boost':'Remove Magic Damage Boost'};
const kitSources=unit=>['defender','attacker'].flatMap(lane=>Object.values(unit.kit?.[lane]??{}).flatMap(group=>group.flatMap(skill=>skill.rows.map(row=>({...row,skill:skill.name,displayOnly:lane==='attacker'})))));
const kitThreat=row=>{
  const setup=row.setup;
  if(setup?.kind==='flag')return matchupDefenseFlags[setup.toggle]??null;
  if(setup?.kind==='barrier'&&(setup.physical>0||setup.magical>0))return ['barrier','Barrier'];
  // The archive's localized kit display also reports ordinary Haste;
  // no other ordinary buff is assumed dispellable by the generic move.
  if((row.scope==='Self'||row.scope==='Affected allies')&&/^(?:Bestows |Grants )?Haste(?:$|\s+[·—])/u.test(row.label||''))return ['haste','Haste'];
  return null;
};
export function exactOpponentAnswers(allies,opponents){
  const findings=[];
  const eachAnswer=(match,operation)=>allies.flatMap(ally=>(ally.moves??[]).flatMap(move=>(move[operation]??[]).flatMap(rule=>
    ['before','after'].includes(rule.timing)&&match(rule)?[{ally:ally.name,move:move.name,rule,seal:operation==='seals'}]:[])));
  for(const opponent of opponents){
    const sources=kitSources(opponent);
    const guarded=sources.some(row=>row.setup?.toggle==='targetDispelGuard');
    const seen=new Set();
    for(const row of sources){
      const threat=kitThreat(row);
      if(!threat||threat[0]==='dispel')continue;
      const [id,label]=threat;
      const identity=JSON.stringify([row.skill,row.label,id]);
      if(seen.has(identity))continue;seen.add(identity);
      const answers=eachAnswer(rule=>{
        if(rule.effect!==id&&!(id==='haste'&&rule.effect==='dispel'))return false;
        if(id==='barrier'&&rule.scope==='physical'&&!(row.setup.physical>0))return false;
        if(id==='barrier'&&rule.scope==='magical'&&!(row.setup.magical>0))return false;
        return true;
      },'removals').map(x=>({...x,guarded:guarded&&x.rule.effect==='dispel'}));
      findings.push({enemy:opponent.name,slot:opponent.slot,skill:row.skill,source:row.label||label,answers});
    }
    for(const move of opponent.moves??[])for(const rule of move.removals??[]){
      if(!matchupRemovalNames[rule.effect]||!['before','after'].includes(rule.timing))continue;
      const effect=rule.effect==='barrier'?'barrierBreak':rule.effect;
      const answers=eachAnswer(candidate=>candidate.effect===effect,'seals');
      if(answers.length)findings.push({enemy:opponent.name,slot:opponent.slot,skill:move.name,hostile:true,source:
        matchupRemovalNames[rule.effect]+(rule.conditional?' (conditional)':'')+' threatens your side',answers});
    }
  }
  for(const finding of findings)finding.answers=finding.answers.filter((row,i,all)=>
    all.findIndex(x=>x.ally===row.ally&&x.move===row.move&&x.seal===row.seal&&same(x.rule,row.rule))===i);
  return findings;
}
const field=(unit,key)=>unit.stats?.[key];
const unitKey=(side,u)=>side+':'+u.slot;
export function matchupMove(a,d,move,opts){
  if(!move.formulaKnown||!move.mode)return null;
  const report={...d.stats,pdr:d.stats.pdr??d.stats['physical-dr'],mdr:d.stats.mdr??d.stats['magic-dr']};
  const target={id:'formation:'+d.id,element:d.element,species:d.species,rawBaseStats:d.rawBaseStats,basicStats:d.basicStats,tiers:[report]};
  const base=abilityStartingInputs(a,move,target);
  if(![base.base,base.modifier].every(Number.isFinite))return null;
  const distance=Number.isInteger(opts.panelDistance)&&opts.panelDistance>=1&&opts.panelDistance<=40?opts.panelDistance:null;
  const defenses=opts.defenses?rowKit(d):[];
  const kit=projectKitDefenses(defenses,move.mode,distance,move.kitRemovals??[]);
  const physical=move.mode==='physical',magical=move.mode==='magical';
  const stat=key=>n(report[key])+n(kit.stats[key]);
  const b=opts.skipBarrier?null:kit.barrier;
  const conditionValues=opts.conditionValues??{};
  const damageState=evaluateDamageState(move,conditionValues);
  const hitListEffects=evaluateTargetCountEffects(move,conditionValues);
  const input={...base,modifier:base.modifier+damageState.bonus,
    def:stat(base.targetDef),type:stat(base.targetType),element:stat(base.targetElement),size:stat(base.targetSize),
    damageReduction:stat(magical?'mdr':'pdr'),
    physicalWideGuard:physical&&move.size==='area'?kit.wide:0,
    physicalDistanceGuard:physical?kit.proximity:0,
    magicWideGuard:magical&&move.size==='area'?kit.wide:0,
    magicDistanceGuard:magical?kit.proximity:0,
    typeLinks:opts.typeLinks||0,elementLinks:opts.elementLinks||0,
    ...kit.flags,targetBarrier:!!b,barrierRate:b?.value??0,barrierHits:b?.hits??0,barrierScope:b?.scope??'all',
    targetReraise:!opts.skipReraise&&kit.flags.targetReraise,targetCourage:!opts.skipCourage&&kit.flags.targetCourage,
    typeChainRes:n(d.offense?.['Type Chain Res']??d.offense?.['Type Chain Resistance']??d.stats?.['type-chain-res']),
    elementChainRes:n(d.offense?.['Elemental Chain Res']??d.offense?.['Elemental Chain Resistance']??d.stats?.['element-chain-res']),
    attackRules:[...(move.removals??[]),...(move.seals??[]),...(move.crushes??[]),...targetCountResDownRules(hitListEffects)]};
  input.targetEffects=forecastTargetEffectInput(input,move,input.attackRules);
  const result=calculateWorkshopDamage(input);
  const hit=accuracyForGoal({dex:field(a,'dex'),luck:field(a,'luk'),accuracy:field(a,'hit')??0,
    targetAgi:field(d,'spd'),targetLuck:field(d,'luk'),evasion:stat('avd'),facing:opts.facing,
    bonus:move.accuracyBonus??0,guaranteed:move.guaranteedHit,nullified:kit.flags.nullifyGuaranteed},opts.hit);
  const flags=input.targetEffects.resolution.beforeHit;
  const assumptions=damageForecastAssumptions(move,{faith:battleFaith(a,target,d.stats),shares:input.shares,
    attackerApproximate:a.approximateLoadout,targetApproximate:d.approximateLoadout,unknownProtection:input.targetEffects.unknownProtection,
    damageState,defenseGaps:damageDefenseGaps(report,input),speciesUnknown:unmatchedSpeciesBonuses(a,target)});
  if(distance===null&&defenses.some(row=>row.setup?.kind==='distance'&&row.setup.lane===move.mode&&
    !move.kitRemovals?.includes('distance:'+move.mode)))assumptions.push('Set panel distance to include distance-based DR.');
  if(hitListEffects.some(effect=>effect.value===null)&&!damageState.missing.some(label=>label.includes('hit list')))
    assumptions.push('Set the hit-list count for target-count effects.');
  const unknownDefenseLanes=Object.entries(selectedResistanceKeys(input)).filter(([,key])=>key&&!Number.isFinite(report[key])).map(([lane])=>lane);
  return {move,input,hit,assumptions,unknownDefenseLanes,damageState,hitListEffects,damage:result.total,cap:result.hits.some(x=>x.beforeCap>=input.damageCap&&input.damageCap>0),
    survival:[flags.courage?'Courage':null,flags.reraise?'Reraise':null].filter(Boolean),
    hp:Number.isFinite(d.stats?.hp)?d.stats.hp:null,conditional:Boolean(assumptions.length)};
}
export function minimumChainSetup(row,goal){
  if(row.damage>=goal)return null;
  const {input}=row;
  if(input.damageCap>0&&input.damageCap*input.hits<goal)return null;
  const limits=[input.typeChains?maxChainLinks:0,input.elementChains?maxChainLinks:0];
  if(calculateWorkshopDamage({...input,typeLinks:limits[0],elementLinks:limits[1]}).total<goal)return null;
  const starts=[input.typeChains?input.typeLinks:0,input.elementChains?input.elementLinks:0];
  for(let sum=starts[0]+starts[1]+1;sum<=limits[0]+limits[1];sum++){
    for(let t=Math.max(starts[0],sum-limits[1]);t<=Math.min(limits[0],sum-starts[1]);t++){
      const e=sum-t,damage=calculateWorkshopDamage({...input,typeLinks:t,elementLinks:e}).total;
      if(damage>=goal)return {type:t,element:e,damage};
    }
  }
  return null;
}
const emptyFinisherSetup=Object.freeze({typeLinks:0,elementLinks:0,skipBarrier:false,skipReraise:false,skipCourage:false});
const finisherChainFields=['typeLinks','elementLinks'];
const finisherDefenseFields=['skipBarrier','skipReraise','skipCourage'];
export function createFinisherSetups(){
  let scope=null;
  const targets=new Map(), conditions=new Map();
  return {
    usePair(pair,mode){
      const next=JSON.stringify([mode,...pair.map(row=>[row.name,row.search])]);
      if(next===scope)return false;
      scope=next;targets.clear();conditions.clear();return true;
    },
    read(key){return {...(targets.get(key)??emptyFinisherSetup)};},
    save(key,setup){
      if(scope===null||!/^[ab]:[1-5]$/.test(key))return false;
      if(!finisherChainFields.every(field=>Number.isInteger(setup[field])&&setup[field]>=0&&setup[field]<=maxChainLinks)||
        !finisherDefenseFields.every(field=>typeof setup[field]==='boolean'))return false;
      targets.set(key,{...setup});return true;
    },
    readConditions(targetKey,moveKey){
      return {...conditions.get(targetKey)?.get(moveKey)};
    },
    saveCondition(targetKey,moveKey,field,value){
      if(scope===null||!/^[ab]:[1-5]$/.test(targetKey)||typeof moveKey!=='string'||typeof field!=='string')return false;
      if(!conditions.has(targetKey))conditions.set(targetKey,new Map());
      const moves=conditions.get(targetKey);
      moves.set(moveKey,{...moves.get(moveKey),[field]:value});
      return true;
    },
    clear(key){targets.delete(key);conditions.delete(key);}
  };
}
export function expectedMatchupDamage(row){
  return Number.isFinite(row.hit?.value)?row.damage*row.hit.value/100:null;
}
export function compareMatchupMoves(a,b,opts={}){
  const chance=row=>Number.isFinite(row.hit?.value)?row.hit.value:-1;
  const expectation=row=>expectedMatchupDamage(row)??-1;
  const clears=row=>Number(chance(row)>=(opts.hit??100));
  const priority=opts.rank==='reliable'?clears(b)-clears(a)||(!clears(a)?chance(b)-chance(a):0):
    opts.rank==='expected'?expectation(b)-expectation(a):0;
  return priority||b.damage-a.damage||chance(b)-chance(a)||a.move.name.localeCompare(b.move.name);
}
// Max HP, user-entered damage, and hit requirements are independent checks.
export function matchupGoalState(row,opts){
  const chance=Number.isFinite(row.hit?.value)?row.hit.value:null;
  const hp=Number.isFinite(row.hp)&&row.hp>0?row.hp:null;
  const damage=comparisonDamage(row);
  const damageGap=damage===null?null:Math.max(0,Math.ceil(opts.damage-damage));
  const hpGap=hp===null||damage===null?null:Math.max(0,Math.ceil(hp-damage));
  const survival=row.survival??[];
  const possibleHit=chance!==null&&chance>0;
  return {chance,damageGap,hpGap,survival,possibleHit,
    meetsBoth:possibleHit&&damageGap===0&&chance>=opts.hit,
    koOnHit:possibleHit&&hpGap===0&&!survival.length,
    accuracyGap:chance!==null&&chance>=opts.hit?0:(row.hit?.extra??null)};
}
export function rankMatchupGoal(a,b,opts,kind='goal'){
  const aa=matchupGoalState(a,opts),bb=matchupGoalState(b,opts);
  const category=s=>kind==='threat'?
    (s.koOnHit?4:s.meetsBoth?3:s.possibleHit?2:s.chance===null?1:0):
    (s.meetsBoth?3:s.possibleHit?2:s.chance===null?1:0);
  return Number(comparisonDamageReady(b))-Number(comparisonDamageReady(a))||category(bb)-category(aa)||
    (kind==='threat'&&aa.koOnHit&&bb.koOnHit?bb.chance-aa.chance:0)||
    (kind==='goal'&&aa.meetsBoth&&bb.meetsBoth?Number(bb.koOnHit)-Number(aa.koOnHit):0)||
    (kind==='goal'&&!aa.meetsBoth&&!bb.meetsBoth?
      Number((bb.chance??-1)>=opts.hit)-Number((aa.chance??-1)>=opts.hit) ||
      ((aa.damageGap??Infinity)-(bb.damageGap??Infinity)) || ((aa.accuracyGap??Infinity)-(bb.accuracyGap??Infinity)):0)||
    Number(Boolean(a.assumptions?.length))-Number(Boolean(b.assumptions?.length))||
    (aa.damageGap===null&&bb.damageGap===null?(bb.chance??-1)-(aa.chance??-1)||a.move.name.localeCompare(b.move.name):compareMatchupMoves(a,b,{...opts,rank:'expected'}));
}
// Keep the native select as the only value source so existing load, saved
// targets and comparison logic use the same canonical IDs.
export function installMatchupCombatPicker(select){
  const container=select?.closest('[data-lab-combat-picker]');
  if(!container)return ()=>{};
  const host=container.querySelector('[data-lab-combat-choices]');
  const label=select.getAttribute('aria-label');
  const searchable=container.hasAttribute('data-lab-combat-search');
  const unitPicker=select.hasAttribute?.('data-lab-unit-picker');
  const create=(name,text)=>{const el=document.createElement(name);if(text!=null)el.textContent=text;return el;};
  const query=create('input'),rows=create('div'),note=create('p');
  query.type='search';query.autocomplete='off';query.placeholder=unitPicker?'Find a unit':'Find an attack';
  query.setAttribute('aria-label','Search '+label.toLowerCase());
  rows.className='lab-combat-options';rows.setAttribute('role','group');rows.setAttribute('aria-label',label);
  note.className='lab-combat-status';note.setAttribute('role','status');
  host.append(query,rows,note);select.hidden=true;host.hidden=false;
  let signatures='';
  function sync(){
    for(const button of rows.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.value===select.value));
  }
  function paint(){
    const all=[...select.options],valid=all.filter(o=>o.value&&!o.disabled);
    const next=JSON.stringify(valid.map(o=>[o.value,o.textContent,o.parentElement.label??'']));
    if(next!==signatures){query.value='';signatures=next;}
    query.hidden=!searchable||valid.length<=5||select.disabled;
    const needle=query.hidden?'':query.value.trim().toLocaleLowerCase();
    const matches=select.disabled?[]:valid.filter(o=>o.textContent.toLocaleLowerCase().includes(needle));
    rows.classList.toggle('lab-combat-options-scroll',!query.hidden);
    rows.replaceChildren();
    let group=null,groupLabel=null;
    for(const option of matches){
      const nextLabel=option.parentElement.tagName==='OPTGROUP'?option.parentElement.label:'';
      if(!group||groupLabel!==nextLabel){
        groupLabel=nextLabel;group=create('div');group.className='lab-choice-buttons';
        if(select.name==='target'&&/^[ab]:/.test(option.value))group.dataset.labFocusSide=option.value[0];
        if(groupLabel){
          group.setAttribute('role','group');group.setAttribute('aria-label',groupLabel);
          const heading=create('span',groupLabel);heading.className='lab-combat-group-name';group.append(heading);
        }
        rows.append(group);
      }
      const button=create('button',option.textContent);
      button.type='button';button.value=option.value;
      button.addEventListener('click',()=>{
        if(select.value===button.value)return;
        select.value=button.value;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      });
      group.append(button);
    }
    sync();
    note.hidden=matches.length>0;
    note.textContent=needle?(unitPicker?'No units match.':'No attacks match.'):all.find(o=>!o.value)?.textContent||'No choices available.';
  }
  query.addEventListener('input',paint);
  query.addEventListener('keydown',event=>{
    if(event.key==='Enter'){
      event.preventDefault();const buttons=rows.querySelectorAll('button');
      if(buttons.length===1){buttons[0].click();buttons[0].focus();}
    }else if(event.key==='ArrowDown'&&rows.querySelector('button')){
      event.preventDefault();rows.querySelector('button').focus();
    }
  });
  select.addEventListener('change',sync);
  paint();
  return paint;
}
const page=typeof document==='undefined'?null:document.querySelector('[data-formation-matchup]');
if(page)init(page);
export function readPinnedFormation(raw){
  if(typeof raw!=='string'||raw.length>20000)return null;
  try{
    const {v,mode,search,formation,archiveSha256}=JSON.parse(raw);
    if(v!==1||!['1','4'].includes(mode)||typeof search!=='string'||!search.startsWith('?')||search.length>16000)return null;
    const query=new URLSearchParams(search);
    if(query.getAll('mode').length!==1||query.get('mode')!==mode||
      !['unit','p2-unit','p3-unit',...(mode==='1'?['p4-unit','p5-unit']:[])].some(key=>query.get(key)?.trim()))return null;
    if(formation!==undefined&&(formation!=='/wbel/formation'||mode!=='4'))return null;
    if(archiveSha256!==undefined&&!/^[a-f0-9]{64}$/i.test(archiveSha256))return null;
    return {name:'Pinned Formation baseline',search,mode,pinned:true,...(formation?{formation}:{}),...(archiveSha256?{archiveSha256}:{})};
  }catch{return null;}
}
function init(form){
  if(location.hash.startsWith('#matchup=')){location.replace(location.pathname+'?view=single'+location.hash);return;}
  const el=s=>form.querySelector(s), field=k=>form.elements.namedItem(k);
  const combatPickers=new Map([...form.querySelectorAll('[data-lab-combat-picker] select')].map(control=>[control,installMatchupCombatPicker(control)]));
  const repaintCombatPicker=control=>combatPickers.get(control)?.();
  const agiPick=el('[data-lab-agi-unit]'),agiResults=el('[data-lab-agi-results]'),agiStart=el('[data-lab-agi-start]');
  const status=el('[data-lab-status]'),board=el('[data-lab-board]'),matchups=el('[data-lab-matchups]'),finishers=el('[data-lab-finishers]');
  const a=el('[data-lab-side=a]'),b=el('[data-lab-side=b]'),target=field('target');
  const format=new Intl.NumberFormat('en-US'),dom=(tag,value,cls)=>{const x=document.createElement(tag);if(value!=null)x.textContent=value;if(cls)x.className=cls;return x};
  const append=(p,...nodes)=>{p.append(...nodes);return p};
  const preferredKey='visions-workshop:formation-lab-pair:v1';
  const modeKey='visions-workshop:formation-lab-mode:v1';
  const mapButton=el('[data-lab-open-map]'),resetSetup=el('[data-lab-reset-setup]');
  const matrix=el('[data-lab-matrix]'),threats=el('[data-lab-threats]'),brief=el('[data-lab-focus-brief]');
  let pairRows=[],focusedSwapThreat=null;
  const setupTitle=el('[data-lab-setup-title]'), setups=createFinisherSetups();
  let saved=[],values=null,loadedPair=null,inflight,token=0;
  const quick=el('[data-lab-quick-opponent]'),opponentPick=el('[data-lab-opponent]'),clearOpponent=el('[data-lab-clear-opponent]');
  const practiceSides=el('[data-lab-practice-sides]'),practiceEdit=el('[data-lab-practice-edit]');
  const practiceList=el('[data-lab-practice-roster]'),practiceStatus=el('[data-lab-practice-status]');
  const practiceValue='practice-opponent';
  const practice=new Map();
  let editSide=null,rosterPending=null,practiceUnits=null,practiceAttempt=0;
  const liveValue='live',liveName='Follow Current Formation',baselineValue='formation-baseline';
  const origin=new URLSearchParams(location.search).get('from');
  const betaLocal=location.origin==='http://127.0.0.1:4200';
  const betaLaunch=betaLocal&&origin==='formation-beta';
  const scope=betaLaunch?'workshop:formation-beta:v1:value:':'';
  let betaAction=null;
  if(betaLaunch)try{const choice=JSON.parse(sessionStorage.getItem(scope+'beta:lab-action'));if(choice&&/^[A-Z0-9_]{3,100}$/.test(choice.id)&&/^[1-5]$/.test(choice.slot)&&typeof choice.name==='string')betaAction=choice;}catch{}
  const fromFormation=origin==='formation'||betaLaunch;
  const fromMap=origin==='map-scenario';
  const fromBenchmark=origin==='benchmark';
  const benchmarkKey='visions-workshop:lab-local-benchmark:v1';
  const benchmarkStatus=el('[data-lab-benchmark-status]');
  const benchmarkOpen=el('[data-lab-benchmark-open]');
  const benchmarkSave=el('[data-lab-benchmark-save]');
  const benchmarkFields=['hit','damage','facing','rank','defenses','panelDistance',...finisherChainFields,...finisherDefenseFields];
  function readBenchmark(){
    try{
      const raw=localStorage.getItem(benchmarkKey);
      if(!raw||raw.length>36000)return null;
      const value=JSON.parse(raw);
      return normalizeMatchupScenario(value?.scenario)&&typeof value?.revision==='string'&&
        /^[ab]:[1-5]$/.test(value.target)&&typeof value.move==='string'&&value.move.length<=400&&
        value.inputs&&typeof value.inputs==='object'?value:null;
    }catch{return null;}
  }
  let benchmark=readBenchmark();
  if(benchmarkOpen)benchmarkOpen.hidden=!benchmark;
  if(benchmark&&benchmarkSave)benchmarkSave.textContent='Replace saved benchmark';
  const exactMap=form.dataset.labExactMap;
  let scenario=null;
  if(fromMap)try{scenario=readMatchupScenario(sessionStorage,exactMap);}catch{}
  let returnRoster=null;
  if(fromMap&&scenario?.pair.some(row=>row.practice))try{
    const roster=readMatchupMapHandoff(sessionStorage);
    if(roster?.mode===scenario.mode&&scenario.pair.every((row,i)=>{
      const side=roster.sides[i?'b':'a'];
      return row.name===side?.name&&(!row.practice||mapPracticeSourceMatches(row,side,scenario.mode));
    }))returnRoster=roster;
  }catch{}
  const returnedPractice=new Map(returnRoster?scenario.pair.flatMap((row,i)=>row.practice?
    [[i?b:a,returnRoster.sides[i?'b':'a'].units.map(unit=>({...unit,practiceSlot:unit.slot}))]]:[]):[]);
  let benchmarkToRestore=null;
  if(fromBenchmark){
    if(benchmark?.revision!==form.dataset.labRevision){
      benchmarkStatus.textContent='Benchmark unavailable: evidence revision changed or the record is missing.';
    }else if(benchmark.scenario.map!==exactMap){
      benchmarkStatus.textContent='Benchmark unavailable: exact map variant missing.';
    }else{
      scenario=benchmark.scenario;benchmarkToRestore=benchmark;
    }
  }
  benchmarkOpen?.addEventListener('click',()=>{
    const found=readBenchmark();
    if(!found){benchmarkStatus.textContent='Benchmark unavailable in this browser.';return;}
    location.assign('/matchup-lab?'+new URLSearchParams({map:found.scenario.map,from:'benchmark'}));
  });
  benchmarkSave?.addEventListener('click',()=>{
    const chosen=[...finishers.querySelectorAll('details[data-lab-move][open]')];
    if(!loadedPair||loadedPair.pair.some(row=>row.practice)||!exactMap||chosen.length!==1||!form.checkValidity()){
      benchmarkStatus.textContent='Choose an exact map and open exactly one supported attack before saving a benchmark.';return;
    }
    const snapshot=normalizeMatchupScenario({v:1,map:exactMap,mode:loadedPair.mode,pair:loadedPair.pair});
    if(!snapshot)return;
    const inputs=Object.fromEntries(benchmarkFields.map(key=>[key,field(key).type==='checkbox'?field(key).checked:field(key).value]));
    const move=chosen[0].dataset.labMove;
    const saved={scenario:snapshot,revision:form.dataset.labRevision,target:target.value,move,inputs,
      conditions:setups.readConditions(target.value,move)};
    try{
      localStorage.setItem(benchmarkKey,JSON.stringify(saved));
      benchmarkOpen.hidden=false;
      benchmarkSave.textContent='Replace saved benchmark';
      benchmarkStatus.textContent='Benchmark saved in this browser. Formation saves are unchanged.';
    }catch{benchmarkStatus.textContent='This browser could not save the benchmark.';}
  });
  const scenarioValue='exact-scenario';
  const snapshotFor=select=>scenario?{...scenario.pair[select===a?0:1],mode:scenario.mode,pinned:true}:null;
  let baseline=null;
  if(fromFormation)try{baseline=readPinnedFormation(sessionStorage.getItem(scope+'visions-workshop:formation-lab-baseline:v1'));}catch{}
  const pairPick=select=>select.value===practiceValue?(practice.get(select)?.some((unit,i)=>(unit.practiceSlot??i+1)<=(field('mode').value==='1'?5:3))?{
    name:returnedPractice.has(select)?scenario.pair[select===a?0:1].name:select===a?'Practice formation A':'Practice formation B',
    search:practiceFormationSearch(practice.get(select),field('mode').value),practice:true
  }:null):select.value===scenarioValue?snapshotFor(select):select.value===liveValue?{live:true}:select===a&&select.value===baselineValue?baseline:saved[Number(select.value)-1];
  const pinKey=row=>row?.live?{live:true}:row?.pinned?{pinned:true}:row?.name??'';
  const baselineNotice=el('[data-lab-pinned-notice]');
  if(fromMap&&baselineNotice){
    baselineNotice.hidden=false;
    let starts=null;
    try{starts=readMatchupScenarioStarts(sessionStorage,exactMap);}catch{}
    baselineNotice.textContent=!scenario?'The exact scenario is missing or no longer matches this map variant. Select both formations again.':
      !starts?'Exact Map Browser formations restored. No verified starting tiles were transferred.':
      'Exact Map Browser formations restored. Starting tiles: '+starts.count+'/'+starts.expected+
      (starts.placements.length?'. '+starts.placements.map(({name,key,row,column,z})=>
        name+' ('+key.toUpperCase()+'): row '+row+', col '+column+', height '+z).join('; '):'')+
      '. '+(starts.count<starts.expected?'Incomplete placement. ':'')+'Placement is reference only; Lab does not use terrain or route length for forecasts.';
  }
  if(fromFormation&&baselineNotice){
    baselineNotice.hidden=false;
    baselineNotice.textContent=baseline?'Formation A is a pinned snapshot from this tab. Your saved formations are unchanged.':'No pinned Formation in this tab. Pin a build in Formation or choose a saved formation here.';
  }
  let lastRequest='',opponentPartial=false;
  const enemyWarning=el('[data-lab-enemy-warning]'),enemyMessage=el('[data-lab-enemy-message]'),enemyCTA=el('[data-lab-load-enemy]');
  const answersSection=el('[data-lab-opponent-answers]'),answersResults=el('[data-lab-opponent-answer-results]');
  const warnEnemy=(message=null,side=b,label='Load enemy formation')=>{
    if(!enemyWarning)return;
    enemyWarning.hidden=message===null;
    if(message===null)return;
    enemyMessage.textContent=message;
    enemyCTA.textContent=label;
    enemyCTA.onclick=()=>pickerFor(side).querySelector('[data-lab-open-saves]').click();
  };
  const trainingAnswers=el('[data-training-answers]');
  for(const button of page.querySelectorAll('[data-training-jump]')){
    button.addEventListener('click',()=>{
      const anchor=document.getElementById(button.dataset.trainingJump);
      if(!anchor||anchor.closest('[hidden]'))return;
      if(anchor.tagName==='SUMMARY')anchor.parentElement.open=true;
      anchor.focus({preventScroll:true});anchor.scrollIntoView({block:'start'});
    });
  }
  const missingEnemy='No enemy formation loaded. Load Formation B to see threats and answers for that team.';
  const freshness=el('[data-lab-freshness]'),freshnessMessage=el('[data-lab-freshness-message]');
  const recalculate=el('[data-lab-recalculate]');
  let refreshPair=null;
  const pinnedComparison=()=>Boolean(loadedPair?.pair.some(row=>row.pinned)&&!loadedPair?.pair.some(row=>row.live||row.practice));
  const driftFields={unit:'Unit',job:'Job',subjob:'Subjob',support1:'Support 1',support2:'Support 2',reaction:'Reaction',gear1:'Equipment 1',gear2:'Equipment 2',gear3:'TMR',esper:'Esper',card1:'Main Vision Card',card2:'Sub Vision Card'};
  const driftKeys=key=>{
    const [,n,field]=/^(?:p([2-5])-)?(.+)$/.exec(key)||[];
    if(!field)return null;
    const base=field.split('-')[0];
    return driftFields[base]?'Unit '+(n||1)+' '+driftFields[base]:null;
  };
  function checkPinnedFreshness(){
    refreshPair=null;
    if(!freshness)return;
    freshness.hidden=true;
    if(!pinnedComparison())return;
    const current=getSaved(),changes=[];
    let incomplete=false;
    const next=loadedPair.pair.map((row,i)=>{
      if(row.pinned||row.live)return row;
      const same=current.filter(candidate=>candidate.name===row.name);
      if(same.length!==1){incomplete=true;return row;}
      const [fresh]=same, before=new URLSearchParams(row.search),after=new URLSearchParams(fresh.search);
      for(const key of new Set([...before.keys(),...after.keys()])){
        if(['style','view','inspect','mode'].includes(key)||loadedPair.mode==='4'&&/^p[45]-/.test(key))continue;
        if(JSON.stringify(before.getAll(key))===JSON.stringify(after.getAll(key)))continue;
        changes.push((i===0?'A':'B')+' '+(driftKeys(key)||'Formation settings'));
      }
      return fresh;
    });
    if(incomplete){
      freshness.hidden=false;freshnessMessage.textContent='A saved source was removed or is ambiguous. Last measured result retained. Select its replacement explicitly.';
      recalculate.hidden=true;if(answersSection)answersSection.hidden=true;clearGearMatch();return;
    }
    if(!changes.length){paintOpponentAnswers();void paintGearMatch();return;}
    refreshPair=next;freshness.hidden=false;recalculate.hidden=false;if(answersSection)answersSection.hidden=true;clearGearMatch();
    freshnessMessage.textContent='Pinned report is stale: '+[...new Set(changes)].sort().join(', ')+'. Last measured result retained.';
  }
  recalculate?.addEventListener('click',()=>{
    checkPinnedFreshness();
    if(refreshPair)void load(true,refreshPair);
  });
  const savedChoices=new Map();
  const dialog=el('[data-lab-save-dialog]'),saveQuery=el('[data-lab-save-search]');
  const resultList=el('[data-lab-save-results]'),choiceCount=el('[data-lab-save-count]');
  let activeSaveInput=null;
  const pickerFor=input=>input.closest('[data-lab-saved-picker]');
  const pickerLabel=picker=>picker.firstElementChild.textContent;
  function repaintSaved(input){
    const picker=pickerFor(input),trigger=picker.querySelector('[data-lab-open-saves]');
    const selected=savedChoices.get(input)?.find(row=>row.value===input.value);
    const label=pairPick(input)?.practice?pairPick(input).name:input.value===liveValue?'Following Current Formation':selected?.name||picker.dataset.labEmptyLabel;
    input.dataset.choiceLabel=selected?.name||'';
    trigger.textContent=label;
    trigger.setAttribute('aria-label',pickerLabel(picker)+': '+label);
  }
  function setSavedChoices(input,rows,keep=''){
    savedChoices.set(input,rows);
    input.value=rows.some(row=>row.value===keep)?keep:'';
    repaintSaved(input);
    if(dialog.open&&activeSaveInput===input)paintSavedResults();
  }
  function changeChoice(input,next){
    if(input.value===next)return;
    practice.delete(input);
    input.value=next;repaintSaved(input);
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function paintSavedResults(){
    const input=activeSaveInput;if(!input)return;
    const needle=saveQuery.value.trim().toLocaleLowerCase();
    const rows=(savedChoices.get(input)||[]).filter(row=>row.name.toLocaleLowerCase().includes(needle));
    resultList.replaceChildren(...rows.map(row=>{
      const button=dom('button',row.name);button.type='button';
      button.dataset.labSavedValue=row.value;
      button.setAttribute('aria-pressed',String(input.value===row.value));
      return append(dom('li'),button);
    }));
    choiceCount.textContent=rows.length?rows.length+' saved '+(rows.length===1?'formation':'formations'):needle?'No saved formations match that search.':'No saved formations available.';
    const follow=el('[data-lab-follow-button]');
    follow.hidden=!pickerFor(input).hasAttribute('data-lab-follow');
    follow.setAttribute('aria-pressed',String(input.value===liveValue));
    el('[data-lab-save-clear]').disabled=!input.value;
  }
  form.addEventListener('click',event=>{
    const pressed=event.target.closest('[data-lab-value]');
    if(pressed){
      const group=pressed.closest('[data-lab-choice-group]'),input=group.querySelector('input');
      if(input.value===pressed.dataset.labValue)return;
      input.value=pressed.dataset.labValue;input.dataset.choiceLabel=pressed.textContent;
      for(const button of group.querySelectorAll('[data-lab-value]'))button.setAttribute('aria-pressed',String(button===pressed));
      input.dispatchEvent(new Event('change',{bubbles:true}));
      return;
    }
    const follow=event.target.closest('[data-lab-follow-button]');
    if(follow&&activeSaveInput&&!follow.hidden){const input=activeSaveInput;dialog.close();changeChoice(input,liveValue);return;}
    const trigger=event.target.closest('[data-lab-open-saves]');
    if(trigger){
      const picker=pickerFor(trigger);activeSaveInput=picker.querySelector('input');saveQuery.value='';
      el('#lab-save-dialog-title').textContent=pickerLabel(picker);paintSavedResults();
      dialog.showModal();saveQuery.focus();return;
    }
    const savedButton=event.target.closest('[data-lab-saved-value]'),clear=event.target.closest('[data-lab-save-clear]');
    if((savedButton||clear)&&activeSaveInput){
      const input=activeSaveInput;dialog.close();
      changeChoice(input,savedButton?.dataset.labSavedValue||'');
    }else if(event.target.closest('[data-lab-save-close]'))dialog.close();
  });
  saveQuery.addEventListener('input',paintSavedResults);
  saveQuery.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&resultList.children.length===1){
      event.preventDefault();resultList.querySelector('button').click();
    }else if(event.key==='ArrowDown'&&resultList.children.length){
      event.preventDefault();resultList.querySelector('button').focus();
    }
  });
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    if(activeSaveInput)pickerFor(activeSaveInput).querySelector('[data-lab-open-saves]').focus();
    activeSaveInput=null;
  });
  const checked=k=>field(k).checked;
  const value=k=>Math.min(Number(field(k).max),Math.max(Number(field(k).min),Number(field(k).value)||0));
  function options(extra=false){
    return {hit:value('hit'),damage:value('damage'),facing:field('facing').value,rank:field('rank').value,defenses:checked('defenses'),panelDistance:field('panelDistance').valueAsNumber,
      ...(extra?{typeLinks:value('typeLinks'),elementLinks:value('elementLinks'),skipBarrier:checked('skipBarrier'),skipReraise:checked('skipReraise'),skipCourage:checked('skipCourage')}:{})};
  }
  function showTargetSetup(){
    const key=target.value,[side,slot]=key.split(':');
    const unit=values?.[side]?.find(unit=>String(unit.slot)===slot);
    setupTitle.textContent=unit?'KO check vs. '+unit.name:'KO check';
    const settings=setups.read(key);
    for(const name of finisherChainFields)field(name).value=String(settings[name]);
    for(const name of finisherDefenseFields)field(name).checked=settings[name];
    paintSetupSummary(settings);fillAgiCheck();
  }
  let agiPair='';
  function paintAgiCheck(){
    const [side,slot]=target.value.split(':');
    const opposition=values?.[side]?.find(unit=>String(unit.slot)===slot);
    const unit=values?.[side==='a'?'b':'a']?.find(row=>String(row.slot)===agiPick.value);
    const pair=target.value+':'+(unit?.id??'')+':'+agiPick.value+':'+(opposition?.id??'');
    if(pair!==agiPair){agiStart.value='0';agiPair=pair;}
    const input=agiStart.valueAsNumber;
    const timing=openingBreakpointStrip(unit,opposition,input);
    if(!timing){agiResults.textContent='Exact build AGI is unavailable for this pair.';return;}
    const {base,next,whatIf,horizon}=timing;
    const outcome=report=>{
      if(report.opens==='tie')return 'Opening tie: same tick, CT and AGI.';
      const name=report.opens==='selected'?unit.name:opposition.name;
      if(report.first!==report.opposingFirst)return name+' acts first.';
      return name+' acts first on the same tick ('+
        (Math.abs(report.firstCt-report.opposingFirstCt)>1e-9?'higher CT':'higher AGI at equal CT')+').';
    };
    const stripe=dom('div',null,'lab-opening-strip');
    const axis=dom('div',null,'lab-opening-axis');
    axis.setAttribute('aria-hidden','true');
    axis.append(append(dom('span',null,'lab-opening-axis-scale'),dom('span','Tick 0'),dom('span','Tick '+format.format(horizon))));
    const lane=(u,tick,ct,kind)=>{
      const row=dom('div',null,'lab-opening-lane');
      const track=dom('div',null,'lab-opening-track');
      track.setAttribute('aria-hidden','true');
      const marker=dom('span',null,'lab-opening-marker lab-opening-'+kind);
      marker.style.insetInlineStart=(100*tick/horizon)+'%';
      track.append(marker);
      row.append(dom('span',u.name+' · '+format.format(u.stats.spd)+' AGI'),track,
        dom('strong','Tick '+format.format(tick)+' · '+format.format(ct)+' CT'));
      return row;
    };
    stripe.append(axis,lane(unit,base.first,base.firstCt,'actor'),lane(opposition,base.opposingFirst,base.opposingFirstCt,'opponent'));
    if(next)stripe.append(lane({name:unit.name+' (breakpoint)',stats:{spd:next.agi}},next.tick,next.ct,'breakpoint'));
    if(whatIf)stripe.append(lane({name:unit.name+' (starting CT)',stats:unit.stats},whatIf.first,whatIf.firstCt,'alternate'));
    const explanation=next?'+'+format.format(next.delta)+' AGI → '+format.format(next.agi)+' AGI at tick '+format.format(next.tick)+
      ' · '+next.outcomes.join(' · '):'No higher opening breakpoint through 999 AGI.';
    agiResults.replaceChildren(dom('p',outcome(base),'lab-opening-verdict'),stripe,dom('p','Modeled opening readiness from standing AGI, not an observed or AI-selected first move.','formation-matchup-note'),
      append(dom('p'),dom('strong','Next AGI breakpoint: '),dom('span',explanation)),
      ...(whatIf?[dom('p','What if '+unit.name+' starts with '+format.format(input)+' CT? '+outcome(whatIf),'formation-matchup-note')]:[]));
  }
  agiStart.addEventListener('input',paintAgiCheck);
  function fillAgiCheck(){
    const side=target.value.split(':')[0],old=agiPick.value;
    const picks=(values?.[side==='a'?'b':'a']??[]).map(unit=>new Option(unit.name+' · slot '+unit.slot,String(unit.slot)));
    agiPick.replaceChildren(...picks);
    if(picks.some(row=>row.value===old))agiPick.value=old;
    repaintCombatPicker(agiPick);
    paintAgiCheck();
  }
  agiPick.addEventListener('change',paintAgiCheck);
  function paintSetupSummary(settings){
    const tags=[settings.typeLinks&&settings.typeLinks+' type',settings.elementLinks&&settings.elementLinks+' element',settings.skipBarrier&&'barrier broken',settings.skipReraise&&'Reraise removed',settings.skipCourage&&'Courage removed'].filter(Boolean);
    el('[data-lab-setup-summary]').textContent='Starting chains and defenses · '+(tags.join(', ')||'unchanged');
  }
  function rememberTargetSetup(){
    if(!finisherChainFields.every(name=>field(name).validity.valid))return;
    setups.save(target.value,Object.fromEntries([
      ...finisherChainFields.map(name=>[name,value(name)]),
      ...finisherDefenseFields.map(name=>[name,checked(name)])
    ]));
  }
  function getSaved(){
    try{return formationSnapshots(localStorage.getItem(formationTemplateKey));}catch{return [];}
  }
  function fill(launchBaseline=false){
    const last=[a,b].map(x=>pinKey(pairPick(x)));
    try{if(!fromMap&&!fromBenchmark&&!last[0]&&!last[1]){const p=JSON.parse(sessionStorage.getItem(preferredKey)||'[]');if(Array.isArray(p))for(let i=0;i<2;i++)last[i]=p[i]||'';}}catch{}
    saved=getSaved();
    const choices=saved.map((row,index)=>({name:row.name,value:String(index+1)}));
    for(const [i,input] of [a,b].entries()){
      const idx=saved.findIndex(row=>row.name===last[i]);
      const baselineChoices=i===0&&baseline?[{name:baseline.name,value:baselineValue},...choices]:choices;
      const sideChoices=scenario?[{name:scenario.pair[i].name+' (map snapshot)',value:scenarioValue},...baselineChoices]:baselineChoices;
      if(practice.has(input)&&input.value===practiceValue){
        setSavedChoices(input,sideChoices);
        input.value=practiceValue;repaintSaved(input);
        continue;
      }
      if(scenario&&(launchBaseline||input.value===scenarioValue)){
        setSavedChoices(input,sideChoices,scenarioValue);
        continue;
      }
      if(i===0&&baseline&&(launchBaseline||last[i]?.pinned)){
        setSavedChoices(input,sideChoices,baselineValue);
      }else if(last[i]?.live){
        setSavedChoices(input,sideChoices);
        input.value=liveValue;repaintSaved(input);
      }else setSavedChoices(input,sideChoices,idx<0?'':String(idx+1));
    }
  }
  function name(unit){
    const label=dom('span',unit.name);if(!unit.portrait)return label;
    const img=dom('img');img.src=unit.portrait;img.alt='';img.width=36;img.height=36;
    return append(dom('span',null,'formation-matchup-name'),img,label);
  }
  function stats(unit){
    return ['hp','hit','avd','spd'].flatMap((k,i)=>Number.isFinite(unit.stats[k])?[format.format(unit.stats[k])+' '+['HP','Accuracy','Evasion','AGI'][i]]:[]).join(' · ');
  }
  function hitLabel(hit){
    if(!hit)return 'Hit chance unavailable';
    if(hit.kind==='guaranteed')return 'Guaranteed Hit';
    return '≈'+hit.value+'% hit · '+(hit.extra===null?'goal unavailable':hit.extra?'+'+format.format(hit.extra)+' Accuracy needed':'Accuracy goal met');
  }
  function strongest(list,opts){return list.toSorted((p,q)=>Number(comparisonDamageReady(q))-Number(comparisonDamageReady(p))||compareMatchupMoves(p,q,opts))[0];}
  const conditionMoveKey=(unit,move)=>JSON.stringify([unit.slot,unit.id,swapMoveKey(move)]);
  const listMoves=(unit,opponent,opts,focus='')=>unit.moves.map(move=>matchupMove(unit,opponent,move,focus?
    {...opts,conditionValues:setups.readConditions(focus,conditionMoveKey(unit,move))}:opts)).filter(Boolean);
  const trainingDamageLabel=row=>!Number.isFinite(row?.damage)?'Unavailable':(comparisonDamageReady(row)?'':'Est. ')+format.format(row.damage);
  function metrics(row){
    const ready=comparisonDamageReady(row), expected=Number.isFinite(row.damage)?expectedMatchupDamage(row):null;
    const entries=[['Damage on hit',trainingDamageLabel(row)],['Hit chance',row.hit?.kind==='guaranteed'?'Guaranteed':Number.isFinite(row.hit?.value)?'≈'+row.hit.value+'%':'—'],
      ['Hit-adjusted damage (no Crit)',expected===null?'—':(ready?'':'Est. ')+format.format(Math.round(expected))]];
    return append(dom('dl',null,'formation-matchup-metrics'),...entries.map(([label,val])=>append(dom('div'),dom('dt',label),dom('dd',val))));
  }
  function threatSurvival(row){
    if(!Number.isFinite(row.hp)||row.hp<=0||!comparisonDamageReady(row))
      return dom('p','First-hit survival unknown: target max HP or damage is unavailable.');
    const left=Math.max(0,row.hp-row.damage);
    const text=left?format.format(left)+' HP remaining on hit':row.survival.length?
      'Reaches max HP; '+row.survival.join(' / ')+' may prevent KO':'Reaches max HP on hit; KO not guaranteed';
    const bar=dom('progress');bar.max=row.hp;bar.value=left;bar.setAttribute('aria-label','Projected HP remaining before survival effects');
    return append(dom('div',null,'lab-hit-survival'),dom('strong',row.move.name+': '+text),bar,
      dom('small',format.format(row.damage)+' damage / '+format.format(row.hp)+' max HP. '+(row.conditional?'Conditional forecast; see assumptions.':'Modeled first hit, not a battle result.')));
  }
  function hitTimingReport(row){
    const list=[];
    if(row.input?.targetEffects?.resolution?.applied?.some(step=>step.effect==='barrier'))list.push('Barrier: defender; applies to this hit.');
    for(const status of row.survival)list.push(status+': defender; present at this hit in the setup.');
    if(row.input?.targetEffects?.protectionRate>0)
      list.push((row.input.targetEffects.damageClass==='physical'?'Protect':'Shell')+': defender; included on this hit.');
    return append(dom('details',null,'formation-matchup-note'),dom('summary','Buff timing at this hit'),
      ...(list.length?[append(dom('ul'),...list.map(line=>dom('li',line)))]:[]),
      dom('p',(list.length?'':'No tracked defensive buff shown at this hit. ')+'Grant timing and expiry are not tracked here.'));
  }
  function signals(row,opts){
    const items=[];
    const ready=comparisonDamageReady(row);
    if(!ready)items.push([Number.isFinite(row.damage)?'Estimate: see assumptions':'Damage unavailable','caution']);
    if(ready&&row.cap)items.push(['Capped hit','']);
    if(ready&&row.hp!==null&&row.damage>=row.hp)items.push([row.survival.length?'Max HP reached · '+row.survival.join(' / ')+' may prevent KO':'Reaches max HP on hit',row.survival.length?'caution':'met']);
    else if(row.survival.length)items.push([row.survival.join(' / ')+' active','caution']);
    if(ready&&row.damage>=opts.damage)items.push(['Damage goal met','met']);
    if(!Number.isFinite(row.hit?.value))items.push(['Hit chance unavailable','caution']);
    else if(row.hit.value<opts.hit)items.push([row.hit.extra===null?'Hit goal unavailable':row.hit.extra?'+'+format.format(row.hit.extra)+' Accuracy needed':'Below hit goal','caution']);
    else items.push(['Hit goal met','met']);
    return append(dom('div',null,'formation-matchup-signals'),...items.map(([label,tone])=>dom('span',label,tone)));
  }
  const pairName=key=>loadedPair?.pair[key==='a'?0:1].name??'Formation '+key.toUpperCase();
  const sideName=key=>{
    const letter=key.toUpperCase(), label=pairName(key);
    return label==='Formation '+letter?label:letter+' \u00b7 '+label;
  };
  const matchupDirection=(from,to)=>sideName(from)+' \u2192 '+sideName(to);
  function focusDefender(side,unit){
    target.value=unitKey(side,unit);repaintCombatPicker(target);showTargetSetup();renderFinishers();void paintGearMatch();
    setupTitle.focus({preventScroll:true});setupTitle.closest('section').scrollIntoView({block:'start'});
  }
  const sideShort=key=>key==='a'?'P1':'P2';
  const sideOwnership=key=>key==='a'?'Your team':'Opponent';
  const sideBadge=(key,role)=>append(dom('span',null,'lab-side-badge lab-side-'+key),
    dom('strong',sideShort(key)+' \u00b7 '+sideOwnership(key)),...(role?[dom('span',role,'lab-forecast-role')]:[]));
  const flowLabel=(from,to)=>sideShort(from)+' attacks \u2192 '+sideShort(to)+' defends';
  function briefCard(title,row,opts,{from,to}={}){
    const card=append(dom('article',null,'lab-decision'),dom('h3',title));
    if(!row)return append(card,dom('p','No modeled damage for this comparison.'));
    const g=matchupGoalState(row,opts);
    const fighter=(key,role,unit,move)=>append(dom('div',null,'lab-duel-fighter'+(key?' lab-duel-'+key:'')),
      ...(key?[sideBadge(key,role)]:[]),name(unit),...(move?[dom('strong',move,'lab-training-move')]:[]));
    const attacker=fighter(from,'Attacker',row.attacker,row.move.name);
    const defender=fighter(to,'Defender',row.defender);
    const reversed=from==='b'&&to==='a';
    const arrow=dom('span',reversed?'\u2190':'\u2192','lab-training-versus');arrow.setAttribute('aria-hidden','true');
    const lineup=append(dom('div',null,'lab-training-duel'),reversed?defender:attacker,arrow,reversed?attacker:defender);
    card.append(lineup);
    const ready=comparisonDamageReady(row), hp=Number.isFinite(row.hp)&&row.hp>0?row.hp:null;
    function gauge(label,value,max,display,kind){
      const line=append(dom('div',null,'lab-training-gauge '+kind),dom('dt',label));
      const readout=append(dom('dd'),dom('strong',display,'lab-gauge-value'));
      if(kind==='damage'&&Number.isFinite(value)&&Number.isFinite(max)&&max>0){
        const bar=dom('meter');bar.min=0;bar.max=max;bar.value=Math.min(max,Math.max(0,value));
        bar.setAttribute('aria-label',label+': '+display);readout.append(bar);
      }
      line.append(readout);return line;
    }
    card.append(append(dom('dl',null,'lab-training-gauges'),
      gauge('Damage on hit',ready?row.damage:null,hp,trainingDamageLabel(row)+(hp===null?' / max HP unknown':' / '+format.format(hp)+' HP'),'damage'),
      gauge('Hit chance',g.chance,100,g.chance===null?'Unknown':row.hit?.kind==='guaranteed'?'Guaranteed Hit':'Approx. '+g.chance+'%','chance')));
    const blockers=[];
    if(g.hpGap>0)blockers.push(format.format(g.hpGap)+' HP short of a one-hit KO');
    if(g.damageGap)blockers.push('Training target: '+format.format(g.damageGap)+' short of '+format.format(opts.damage));
    if(g.accuracyGap>0)blockers.push('+'+format.format(g.accuracyGap)+' Accuracy for '+opts.hit+'% hit');
    else if(g.chance===null)blockers.push('Cannot check '+opts.hit+'% hit goal');
    else if(g.chance<opts.hit)blockers.push('Below '+opts.hit+'% hit goal');
    if(g.meetsBoth)blockers.push('Meets both set goals in the model');
    if(g.koOnHit)blockers.push('Reaches target max HP on hit');
    else if(g.hpGap===0&&g.survival.length)blockers.push(g.survival.join(' / ')+' may prevent a KO');
    else if(g.hpGap===null)blockers.push(comparisonDamageReady(row)?'Target max HP unknown':'Damage goal and HP margin not verified');
    if(g.chance===0)blockers.push('No hit at current Accuracy');
    if(row.assumptions?.length)blockers.push(...row.assumptions.map(comparisonAssumption));
    card.append(append(dom('ul'),...blockers.map(text=>dom('li',text))));
    return card;
  }
  function paintThreatTable(opts){
    const mount=el('[data-lab-threat-matrix]');
    const details=append(dom('section',null,'lab-threat-inspector'),dom('h3','Selected fixed attack'));
    details.tabIndex=-1;
    details.hidden=true;
    const tables=pairRows.map(({from,to,direction})=>{
      const caption=dom('caption',matchupDirection(from,to)+' - Damage on hit and signed margin vs. target HP');
      const th=(label,scope)=>{const node=dom('th',label);node.scope=scope;return node;};
      const table=append(dom('table',null,'lab-threat-table'),caption,
        append(dom('thead'),append(dom('tr'),th('Attacker / defender','col'),
          ...values[to].map(unit=>th(unit.name+' / slot '+unit.slot,'col')))));
      const open=(row,control)=>{
        mount.querySelectorAll('[aria-pressed="true"]').forEach(btn=>btn.setAttribute('aria-pressed','false'));
        control.setAttribute('aria-pressed','true');details.hidden=false;
        const note=briefCard(row.attacker.name+' vs. '+row.defender.name,row,opts,{from,to});
        const keys=[['DEF / SPR','def','defPen'],['Attack-type Res','type','typePen'],
          ['Element Res','element','elementPen'],['Unit / Area Res','size','sizePen'],
          ['Typed damage reduction','damageReduction','damageReductionPen']];
        const lanes=append(dom('dl',null,'formation-matchup-metrics'),...keys.flatMap(([label,stat,pen])=>{
          const defense=row.input[stat],piercing=row.input[pen];
          if(row.unknownDefenseLanes?.includes(stat==='damageReduction'?'damage':stat))return [append(dom('div'),dom('dt',label),dom('dd','Not verified'))];
          if(!Number.isFinite(defense))return [];
          return [append(dom('div'),dom('dt',label),dom('dd',format.format(defense)+' defense'+(Number.isFinite(piercing)?' / '+format.format(piercing)+'% piercing':'')))];
        }));
        details.replaceChildren(dom('h3','Selected fixed attack'),note,metrics(row),threatSurvival(row),hitTimingReport(row),
          dom('p','Forecast inputs before hit-time changes. No damage reduction is inferred for omitted effects.'),lanes);
        const effects=row.input.targetEffects;
        const resolution=effects?.resolution;
        const barrier=resolution?.applied?.find(detail=>detail.effect==='barrier');
        if(barrier&&Number.isFinite(barrier.reduction)&&Number.isFinite(barrier.hits)){
          const scope={all:'all damage',physical:'physical damage',magical:'magic damage'}[barrier.scope];
          if(scope)details.append(dom('p','Modeled barrier: '+format.format(barrier.reduction)+'% reduction for '+barrier.hits+' '+(barrier.hits===1?'hit':'hits')+' ('+scope+').'));
        }else if(resolution?.beforeHit?.barrier){
          const ready=resolution.beforeHit.barrier;
          if(ready.scope!=='all'&&effects.damageClass&&ready.scope!==effects.damageClass)
            details.append(dom('p','The active barrier does not apply to this damage type.'));
        }
        const protectName=effects?.damageClass==='physical'?'Protect':effects?.damageClass==='magical'?'Shell':null;
        if(protectName&&effects.protectionRate>0)
          details.append(dom('p',protectName+' in this forecast: '+format.format(effects.protectionRate)+'% reduction.'));
        if(protectName&&effects.unknownProtection)
          details.append(dom('p',protectName+' is active; its rate is unverified.'));
        if(row.assumptions.length)details.append(dom('p','Missing inputs or assumptions: '+row.assumptions.map(comparisonAssumption).join(' ')));
        details.focus();
      };
      table.append(append(dom('tbody'),...values[from].map(attacker=>{
        const tr=append(dom('tr'),th(attacker.name+' / slot '+attacker.slot,'row'));
        for(const defender of values[to]){
          const matchup=direction.find(pair=>pair.attacker===attacker&&pair.defender===defender);
          const row=matchup?.rows.toSorted((p,q)=>rankMatchupGoal(p,q,opts,'threat'))[0];
          if(!row){tr.append(dom('td','Unknown / no modeled move'));continue;}
          const damage=comparisonDamage(row);
          const gap=damage!==null&&Number.isFinite(row.hp)?damage-row.hp:null;
          const margin=gap===null?'HP unknown':(gap>=0?'+':'')+format.format(gap)+' vs. HP';
          const title=row.move.name+': '+trainingDamageLabel(row)+' on hit; '+(damage===null?'HP margin unverified':margin);
          const control=dom('button',title);control.type='button';
          control.setAttribute('aria-label',attacker.name+' vs. '+defender.name+', '+title);
          control.setAttribute('aria-pressed','false');
          control.classList.add(gap===null?'lab-threat-unknown':gap>=0?'lab-threat-hp-reached':'lab-threat-hp-short');
          control.addEventListener('click',()=>open(row,control));
          tr.append(append(dom('td'),control));
        }
        return tr;
      })));
      const region=append(dom('div',null,'lab-threat-table-scroll'),table);
      region.setAttribute('role','region');region.setAttribute('aria-label',matchupDirection(from,to)+' threat matrix');
      region.tabIndex=0;
      return region;
    });
    const disclosure=append(dom('details',null,'formation-matchup-controls'),dom('summary','Threat x defender matrix'),
      dom('p','Values are forecasts for the current global setup. Reaching max HP is not a promised KO; use a cell to inspect hit chance and survival assumptions.'),...tables,details);
    disclosure.open=Boolean(mount.querySelector('details')?.open);
    mount.replaceChildren(disclosure);
  }
  function allPairs(opts){
    pairRows=[];threats.replaceChildren();
    for(const [from,to] of [['a','b'],['b','a']]){
      const direction=[];
      for(const attacker of values[from])for(const defender of values[to]){
        const rows=listMoves(attacker,defender,opts).map(row=>({...row,attacker,defender}));
        direction.push({attacker,defender,rows});
      }
      pairRows.push({from,to,direction});
      const top=direction.flatMap(x=>x.rows).sort((p,q)=>rankMatchupGoal(p,q,opts,'threat'))[0];
      const card=briefCard(flowLabel(from,to),top,opts,{from,to});
      if(top){
        const control=dom('button','Inspect '+top.defender.name+' (side '+to.toUpperCase()+')');control.type='button';
        control.addEventListener('click',()=>focusDefender(to,top.defender));card.append(control);
      }
      threats.append(card);
    }
    paintThreatTable(opts);
    if(matrix.open)paintMatrix(opts);else matchups.replaceChildren();
  }
  function paintMatrix(opts){
    matchups.replaceChildren();
    for(const {from,to,direction} of pairRows){
      const group=append(dom('section'),dom('h3',matchupDirection(from,to)));
      for(const attacker of values[from]){
        const card=append(dom('article',null,'formation-matchup-unit'),append(dom('h4'),name(attacker)));
        for(const {defender,rows} of direction.filter(pair=>pair.attacker===attacker)){
          const best=strongest(rows,opts);
          const controls=dom('button','Inspect side '+to.toUpperCase(),'formation-matchup-compare');controls.type='button';
          controls.setAttribute('aria-label','Inspect side '+to.toUpperCase()+': '+defender.name);
          controls.addEventListener('click',()=>focusDefender(to,defender));
          const row=append(dom('div',null,'formation-matchup-line'),append(dom('div',null,'formation-matchup-linehead'),name(defender),controls));
          if(best){row.append(dom('strong',best.move.name,'formation-matchup-move'),metrics(best),signals(best,opts));
            if(!comparisonDamageReady(best)&&best.assumptions?.length)row.append(dom('p',best.assumptions.join(' '),'formation-matchup-note'));}
          else row.append(dom('p','No modeled damaging action'));
          card.append(row);
        }
        group.append(card);
      }
      matchups.append(group);
    }
  }
  matrix.addEventListener('toggle',()=>{if(matrix.open&&values&&pairRows.length)paintMatrix(options());});
  function paintFocus(rows,opts,from,to){
    const sorted=rows.filter(row=>comparisonDamageReady(row)&&Number.isFinite(row.hit?.value)&&row.hit.value>0).toSorted((a,b)=>rankMatchupGoal(a,b,opts));
    const first=sorted[0];
    const next=first&&!matchupGoalState(first,opts).meetsBoth?
      sorted.find(row=>row!==first&&matchupGoalState(row,opts).possibleHit&&row.damage>=opts.damage):null;
    if(!first&&rows.length){
      brief.replaceChildren(append(dom('article',null,'lab-decision'),dom('h3','No reliable recommendation'),
        dom('p','See the full comparison for actions with unknown hit chance, unresolved conditions, or no chance to hit.')));
      return;
    }
    const hpRows=sorted.filter(row=>Number.isFinite(row.hp)&&row.hp>0);
    const anyReachesHp=hpRows.some(row=>row.damage>=row.hp);
    const closest=!anyReachesHp?hpRows.toSorted((a,b)=>(a.hp-a.damage)-(b.hp-b.damage))[0]:null;
    brief.replaceChildren(briefCard(closest?'Closest to a KO':first&&matchupGoalState(first,opts).meetsBoth?'Meets both training goals':'Best modeled option',closest??first,opts,{from,to}));
    if(closest&&first!==closest)brief.append(briefCard('Top by your training targets',first,opts,{from,to}));
    if(next)brief.append(briefCard('Damage meets goal, Accuracy still needed',next,opts,{from,to}));
  }
  function attackRowMeta(move){
    const labels=[];
    if(move.mode)labels.push(({physical:'Physical',magical:'Magical',mixed:'Mixed',skip:'Special'})[move.mode]??move.mode);
    if(move.size)labels.push(move.size==='area'?'Area':'Single target');
    if(Number.isInteger(move.hits)&&move.hits>1)labels.push(move.hits+' hits');
    const range=(move.targeting??move.comparisonTargeting)?.range;
    if(Number.isFinite(range?.radius)&&range.radius>0)labels.push((range.minimum>0&&range.minimum!==range.radius?range.minimum+'–':'')+range.radius+' panels');
    if(Number.isFinite(range?.height)&&range.height>0)labels.push('Height '+range.height);
    if(move.isLimitBreak)labels.push('Limit Burst');
    for(const tag of move.cardTags??[])if(['ap','tp','hp','uses','cast','timing','movement','scaling'].includes(tag.style))labels.push(tag.label);
    return dom('small',[...new Set(labels.filter(Boolean))].join(' · '),'lab-attack-meta');
  }
  function attackRowEffects(move){
    const groups=(move.cardEffects??[]).filter(e=>!/^Removes? (?:Reraise|Courage|Haste|Protect|Shell|all buffs)\b/i.test(e.facetLabel??e.label??'')).map(e=>e.facetLabel??e.label??e.name).filter(Boolean);
    const timings={before:'pre-hit',after:'post-hit'};
    for(const r of [...(move.removals??[]),...(move.seals??[])]){
      const title=({barrier:'Barrier',protect:'Protect',shell:'Shell',reraise:'Reraise',courage:'Courage',haste:'Haste',dispel:'all buffs'})[r.effect];
      if(!title)continue;
      const verb=r.operation==='seal'?'Seal':r.effect==='barrier'?'Break':'Remove';
      groups.push(verb+' '+(r.effect==='barrier'&&['physical','magical'].includes(r.scope)?r.scope+' barrier':title)+(timings[r.timing]?' ('+timings[r.timing]+')':'')+(r.conditional?' · conditional':''));
    }
    return groups.length?dom('small',[...new Set(groups)].join(' · '),'lab-attack-effects'):null;
  }
  function attackRowHeading(move){
    const root=append(dom('span',null,'lab-attack-name'),dom('strong',move.name),attackRowMeta(move));
    const effects=attackRowEffects(move);
    if(effects)root.append(effects);
    return root;
  }
  function renderOpeners(units,defender,opts){
    const parent=el('[data-lab-openers]');
    const removals=new Map([['barrier','Barrier Break'],['reraise','Remove Reraise'],['courage','Remove Courage'],['dispel','Dispel All Buffs']]);
    const rows=[];
    for(const unit of units)for(const move of unit.moves){
      const effects=[...new Set((move.removals??[]).filter(r=>r.operation!=='seal'&&removals.has(r.effect)).map(r=>removals.get(r.effect)+(r.conditional?' (conditional)':'')))];
      if(!effects.length)continue;
      const chance=matchupMove(unit,defender,move,opts)?.hit;
      rows.push(append(dom('li'),dom('strong',unit.name+' · '+move.name),dom('span',effects.join(' · ')+(chance?' · '+hitLabel(chance):'')),attackRowMeta(move)));
    }
    if(rows.length)parent.replaceChildren(append(dom('details'),dom('summary','Setup attacks found in this formation'),append(dom('ul'),...rows),dom('p','These are candidates, not a simulated sequence. Check scope, hit requirements and timing before marking a defense removed. Follow-ups are not applied automatically.')));
    else parent.replaceChildren();
  }
  function renderFinishers(){
    if(!values||!form.checkValidity())return;
    const [to,slot]=target.value.split(':'),from=to==='a'?'b':'a';
    const defender=values[to]?.find(u=>String(u.slot)===slot);
    if(!defender)return;
    const opts=options(true),focus=target.value;finishers.replaceChildren();
    paintSetupSummary(opts);
    const targetStats=stats(defender);
    if(targetStats)finishers.append(dom('p',defender.name+' · '+targetStats,'formation-matchup-note'));
    renderOpeners(values[from],defender,opts);
    const reports=values[from].map(attacker=>{
      const rows=listMoves(attacker,defender,opts,focus).map(row=>({...row,attacker,defender}));
      const modeled=new Set(rows.map(row=>row.move));
      const unavailable=attacker.moves.filter(move=>!modeled.has(move));
      return [attacker,rows,unavailable];
    });
    const focusedRows=reports.flatMap(([,rows])=>rows);
    paintFocus(focusedRows,opts,from,to);
    for(const [attacker,rows,unavailable] of reports){
      rows.sort((a,b)=>compareMatchupMoves(a,b,opts));
      const count=rows.length+unavailable.length;
      const box=append(dom('section',null,'formation-matchup-unit'),append(dom('h3',null,'lab-attack-unit-title'),name(attacker),dom('small',count+' '+(count===1?'attack':'attacks'))));
      if(!count){box.append(dom('p','No equipped attacks found.'));finishers.append(box);continue;}
      for(const initial of rows){
        const moveKey=conditionMoveKey(attacker,initial.move);
        const summary=append(dom('summary'),dom('strong',initial.move.name));
        const changes=dom('div',null,'formation-matchup-forecast-details');
        const line=append(dom('details',null,'formation-matchup-attack'),summary);
        line.dataset.labMove=moveKey;
        const rules=[...new Map(damageStateFields(initial.move).filter(r=>r.op!=='unverified').map(r=>[r.key,r])).values()];
        const current=()=>setups.readConditions(focus,moveKey);
        let row=initial;
        function paintForecast(){
          summary.replaceChildren(attackRowHeading(row.move),metrics(row),signals(row,opts));
          const primary=!comparisonDamageReady(row)?'Engine estimate: '+trainingDamageLabel(row)+' on hit. No verified HP or KO conclusion.':row.hp!==null&&row.damage>=row.hp
            ? row.survival.length?'At least max HP on hit, but '+row.survival.join(' and ')+' may prevent the KO.':'Reaches projected max HP on hit. Positioning, reactions, and unmodeled effects can change the outcome.'
            : row.hp!==null?format.format(row.hp-row.damage)+' projected HP remains before survival effects.':'Target max HP unavailable.';
          changes.replaceChildren(dom('p',primary),dom('p',hitLabel(row.hit)),hitTimingReport(row));
          if(!comparisonDamageReady(row)&&row.assumptions?.length)changes.append(append(dom('ul',null,'lab-training-assumptions'),...row.assumptions.map(note=>dom('li',note))));
          if(rules.length){
            const picked=Object.values(current()).some(v=>v!=='');
            changes.append(dom('p',picked?'Conditional skill power: '+(row.damageState.bonus>=0?'+':'')+row.damageState.bonus+' points.':
              'Conditions unset. This forecast excludes their bonuses.'));
            for(const effect of row.hitListEffects){
              if(effect.value===null)continue;
              const resist=targetCountResDownRules([effect]).length>0;
              changes.append(dom('p',effect.label+': '+effect.value+(effect.dst===8?'%':'')+(resist?' (applied before damage).':' (reference only).')));
            }
          }
          if(row.assumptions.length)changes.append(dom('p','Forecast assumptions: '+row.assumptions.join(' '),'formation-matchup-note'));
          if(!line.open||!comparisonDamageReady(row)||row.damage>=opts.damage)return;
          const route=minimumChainSetup(row,opts.damage);
          changes.append(dom('p',route?'One modeled route: start this attack at '+route.type+' type / '+route.element+' element chains for '+format.format(route.damage)+' damage on hit. This is a required setup, not a claim the team can reach it before the target acts.':
            'The goal is out of reach for this attack with the current defenses and chain limits. Try a different finisher or change the setup.'));
        }
        if(rules.length){
          const controls=append(dom('fieldset'),dom('legend','Ability conditions'));
          const layout=dom('div',null,'formation-matchup-goals');
          for(const rule of rules){
            const label=append(dom('label'),dom('span',rule.label)),control=dom(rule.options?'select':'input');
            if(rule.options){
              control.append(new Option('Not set',''),new Option('None of these','none'));
              for(const item of rule.options)control.append(new Option(
                (rule.options.every(other=>other.side===item.side)?'':item.side==='caster'?'Caster: ':'Enemy: ')+item.label,item.id));
            }else{
              control.type='number';control.min=String(rule.minimum??0);control.max=String(rule.max);
              control.step=rule.op==='percent'?'any':'1';control.inputMode=rule.op==='percent'?'decimal':'numeric';
              control.placeholder='Not set';
            }
            control.value=current()[rule.key]??'';
            control.addEventListener('change',event=>{
              event.stopPropagation();
              if(!control.checkValidity())control.value='';
              setups.saveCondition(focus,moveKey,rule.key,control.value);
              row=matchupMove(attacker,defender,initial.move,{...opts,conditionValues:current()});
              const idx=focusedRows.findIndex(r=>r.attacker===attacker&&conditionMoveKey(attacker,r.move)===moveKey);
              if(idx>=0)focusedRows[idx]={...row,attacker,defender};
              paintForecast();paintFocus(focusedRows,opts);
            });
            label.append(control);
            if(rule.help)label.append(dom('small',rule.help));
            layout.append(label);
          }
          controls.append(layout);line.append(controls);
        }
        line.append(changes);
        if(betaLocal){
          const attackSide=values.a.includes(attacker)?'a':'b',defendSide=target.value.split(':')[0];
          if(attackSide!==defendSide){
            const defend=dom('button','Find ways to survive this hit','button client-enamel');
            const offense=dom('button','Find ways to secure this KO','button client-enamel');
            for(const [btn,defensive] of [[defend,true],[offense,false]]){
              btn.type='button';
              btn.onclick=()=>{
                if(!loadedPair||!comparisonDamageReady(row)){btn.textContent='Attack inputs need verification';return;}
                swap.side.value=defensive?defendSide:attackSide;
                repaintCombatPicker(swap.side);fillSwap();
                swap['search-slot'].value=String((defensive?defender:attacker).slot);
                swap['search-target'].value=String((defensive?attacker:defender).slot);
                swap['search-goal'].value=defensive?'survive':'ko';
                for(const name of ['search-slot','search-target','search-goal'])repaintCombatPicker(swap[name]);
                fillSearchMoves();
                const key=swapMoveKey(initial.move);
                if(![...swap['search-move'].options].some(o=>o.value===key)){swap['search-status'].textContent='This exact attack is not available for a verified swap search.';return;}
                swap['search-move'].value=key;
                focusedSwapThreat={pair:loadedPair,side:swap.side.value,slot:swap['search-slot'].value,target:swap['search-target'].value,key,conditions:{...current()}};
                if(defensive)swap['search-incoming'].value='';
                swap['search-source'].value='catalog';repaintCombatPicker(swap['search-source']);updateSwapPool();
                repaintCombatPicker(swap['search-move']);repaintCombatPicker(swap['search-incoming']);clearSearch();
                for(let parent=swap['search-load'];parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
                swap['search-load'].scrollIntoView({block:'center'});swap['search-load'].focus({preventScroll:true});if(!swap['search-load'].disabled)swap['search-load'].click();
              };
            }
            line.append(append(dom('div',null,'lab-choice-chips'),defend,offense));
          }
        }
        paintForecast();
        line.addEventListener('toggle',()=>{if(line.open)paintForecast();});
        box.append(line);
      }
      for(const move of unavailable){
        const line=append(dom('details',null,'formation-matchup-attack'),
          append(dom('summary'),attackRowHeading(move),dom('span','Damage not modeled','formation-matchup-note'),
            dom('span','No confirmed hit or KO conclusion','formation-matchup-note')),
          append(dom('div',null,'formation-matchup-forecast-details'),dom('p','The attack is equipped, but this matchup forecast cannot verify its formula.')));
        line.dataset.labMove=conditionMoveKey(attacker,move);
        box.append(line);
      }
      finishers.append(box);
    }
  }
  const swap=Object.fromEntries(['side','variant','load','status','picks','target','offense','defense','report','verdict','search-slot','search-target','search-goal','search-move','search-incoming','search-load','search-status','search-result','search-source','search-query','search-page','search-reserve','search-field'].map(key=>[key,el('[data-lab-swap-'+key+']')]));
  let swapRun=null, swapReady=null, searchRun=null, searchCandidates=null, sweepRun=null, sweepRows=null;
  const sweep={picks:[...form.querySelectorAll('[data-lab-sweep-slot]')],run:el('[data-lab-sweep-run]'),
    status:el('[data-lab-sweep-status]'),results:el('[data-lab-sweep-results]')};
  const swapLocks=()=>[...document.querySelectorAll('[data-lab-swap-lock]:checked')].map(input=>input.value);
  const catalogPool=()=>swap['search-source'].value==='catalog';
  const updateSwapPool=()=>{
    el('[data-lab-swap-catalog-controls]').hidden=!catalogPool();
    el('[data-lab-swap-catalog-note]').hidden=!catalogPool();
    clearSearch();
  };
  const swapRequest=(savedBuild,view,mode,signal,extra={})=>{
    const params=new URLSearchParams(savedBuild.search);
    params.delete('style');params.set('view',view);params.set('mode',mode);
    for(const [key,value] of Object.entries(extra))params.set(key,String(value));
    return fetch((savedBuild.formation==='/wbel/formation'?savedBuild.formation:'/party-formation')+'?'+params,{signal}).then(async response=>{
      const data=await response.json();
      if(!response.ok)throw Error(data.details?.[0]||data.error||'The Formation could not be validated.');
      return data;
    });
  };
  const quickSwapUi=Object.fromEntries(['versus','direction','result','status','open','undo','dialog','close','slots','query','search','dialog-status','candidates','reverse','pages','prev','next'].map(key=>[key,el('[data-lab-quick-'+key+']')]));
  const quickPanel=el('[data-lab-quick]');
  let quickDirection='a',quickAttacker=null,quickDefender=null,quickSlot=null,quickPending=null,quickPage=1,quickTotal=1;
  const quickOther=()=>quickDirection==='a'?'b':'a';
  const stopQuickFetch=()=>{quickPending?.abort();quickPending=null;};
  const quickRoster=(side,selected,role,choose)=>{
    const box=append(dom('div',null,'lab-quick-side lab-quick-side-'+side),sideBadge(side,role));
    const options=dom('div',null,'lab-quick-units');
    for(const unit of values?.[side]??[]){
      const pick=dom('button');pick.type='button';pick.append(name(unit));
      pick.setAttribute('aria-pressed',String(unit.slot===selected?.slot));
      pick.setAttribute('aria-label',sideShort(side)+' '+role+': '+unit.name+', slot '+unit.slot);
      pick.dataset.quickSide=side;pick.dataset.quickSlot=String(unit.slot);
      pick.onclick=()=>{choose(unit);resetSwap();quickSwapUi.status.textContent='';paintQuickRoster();quickSwapUi.versus.querySelector('[data-quick-side="'+side+'"][data-quick-slot="'+unit.slot+'"]').focus();};
      options.append(pick);
    }
    box.append(options);return box;
  };
  function paintQuickRoster(){
    quickPanel.hidden=board.hidden||!loadedPair||!values;
    if(quickPanel.hidden)return;
    const a=values[quickDirection],b=values[quickOther()];
    quickAttacker=a.find(u=>u.slot===quickAttacker?.slot)??a[0];
    quickDefender=b.find(u=>u.slot===quickDefender?.slot)??b[0];
    const one=quickRoster(quickDirection,quickAttacker,'Attacker',u=>{quickAttacker=u;});
    const two=quickRoster(quickOther(),quickDefender,'Defender',u=>{quickDefender=u;});
    quickSwapUi.versus.replaceChildren(...(quickDirection==='a'?[one,two]:[two,one]));
    quickSwapUi.direction.textContent=flowLabel(quickDirection,quickOther());
    quickSwapUi.open.disabled=Boolean(!quickAttacker||!quickDefender||quickAttacker.approximateLoadout||quickDefender.approximateLoadout||
      loadedPair.pair[quickDirection==='a'?0:1].formation==='/wbel/formation');
    if(quickSwapUi.open.disabled)quickSwapUi.status.textContent='Quick equipment preview needs exact standard Formation loadouts. WBEL eligibility is not inferred.';
  }
  new MutationObserver(()=>{if(board.hidden){stopQuickFetch();if(quickSwapUi.dialog.open)quickSwapUi.dialog.close();}paintQuickRoster();}).observe(board,{attributes:true,attributeFilter:['hidden']});
  quickSwapUi.reverse.onclick=()=>{
    if(!loadedPair)return;
    [quickAttacker,quickDefender]=[quickDefender,quickAttacker];quickDirection=quickOther();
    stopQuickFetch();resetSwap();quickSwapUi.status.textContent='';paintQuickRoster();
  };
  function quickItem(row,label){
    const box=dom('span',null,'lab-quick-item');
    if(typeof row.art==='string'&&row.art.startsWith('/art/')){
      const img=dom('img');img.alt='';img.src=row.art;img.width=42;img.height=42;img.loading='lazy';
      img.onerror=()=>img.remove();box.append(img);
    }
    box.append(append(dom('span'),dom('small',label),dom('strong',row.name),...(row.profile?[dom('small',row.profile)]:[])));
    return box;
  }
  function paintQuickResult(rows,state){
    if(!state.quick)return;
    const {item,slot}=state.quick, [a,b]=rows??[];
    const defender=state.opponents.find(unit=>String(unit.slot)===swap.target.value);
    const critChance=unit=>unit.approximateLoadout||defender?.approximateLoadout?null:forecastCriticalChance({
      dex:unit.stats?.dex,crit:unit.stats?.crt,targetLuck:defender?.stats?.luk,critEvasion:defender?.stats?.crta})?.value;
    const card=dom('div',null,'lab-quick-answer');
    const verdict=quickSwapKo(rows);
    const metrics=dom('dl',null,'lab-quick-metrics');
    const formatPair=(left,right,fmt)=>Number.isFinite(left)&&Number.isFinite(right)?fmt(left)+' \u2192 '+fmt(right):'Not verified';
    for(const [label,value] of [
      ['Damage on hit',formatPair(comparisonDamage(a),comparisonDamage(b),x=>format.format(x))],
      ['Hit chance',formatPair(a?.hit?.value,b?.hit?.value,x=>format.format(x)+'%')],
      ['Base crit if hit (est.)',formatPair(critChance(state.before),critChance(state.after),x=>format.format(Math.round(x*10)/10)+'%')]
    ])metrics.append(append(dom('div'),dom('dt',label),dom('dd',value)));
    const summary=verdict.after===null?'KO not verified':verdict.crossed?
      (verdict.after?'Swap reaches a KO on hit':'Swap loses the KO on hit'):
      (verdict.after?'Both loadouts reach a KO on hit':'Neither loadout reaches a KO on hit');
    const message=dom('strong',summary,'lab-quick-ko');
    message.dataset.ko=verdict.after===null?'unknown':verdict.after?'yes':'no';
    const hints=verdict.after===null?'Missing inputs, hit chance, or survival effects can prevent a reliable KO conclusion.':
      verdict.crossed?'Shown even when the damage change is under 5%. A KO on hit is not a guaranteed hit.':'Same opponent, attack and battle settings.';
    card.append(append(dom('div',null,'lab-quick-replacement'),quickItem(slot,'Current'),dom('span','\u2192','lab-quick-arrow'),quickItem(item,'Preview')),
      dom('p',a?.move?.name?'Fixed attack: '+a.move.name+' · '+flowLabel(quickDirection,quickOther()):'No shared supported attack.','formation-matchup-note'),metrics,message,dom('p',hints,'formation-matchup-note'));
    quickSwapUi.result.replaceChildren(card);quickSwapUi.undo.hidden=false;
    quickSwapUi.open.textContent='Choose another swap';
  }
  quickSwapUi.undo.onclick=()=>{
    stopQuickFetch();resetSwap();quickSwapUi.status.textContent='Preview cleared. Saved teams are unchanged.';quickSwapUi.open.focus();
  };
  quickSwapUi.close.onclick=()=>quickSwapUi.dialog.close();
  quickSwapUi.dialog.addEventListener('close',()=>{stopQuickFetch();if(!quickPanel.hidden)quickSwapUi.open.focus();});
  quickSwapUi.open.onclick=async()=>{
    if(!loadedPair||quickSwapUi.open.disabled)return;
    const pair=loadedPair,side=quickDirection,member=quickAttacker;
    const base=pair.pair[side==='a'?0:1];
    if(base.pinned&&guided&&staleReason()){quickSwapUi.status.textContent=staleReason();return;}
    stopQuickFetch();const run=new AbortController();quickPending=run;
    quickSlot=null;quickSwapUi.query.value='';quickSwapUi.query.disabled=quickSwapUi.search.disabled=true;
    quickSwapUi.slots.replaceChildren();quickSwapUi.candidates.replaceChildren();quickSwapUi.pages.hidden=true;
    quickSwapUi['dialog-status'].textContent='Checking equipped items…';quickSwapUi.dialog.showModal();quickSwapUi.close.focus();
    try{
      const data=await swapRequest(base,'damage-inputs',pair.mode,run.signal,{'lab-loadout':'1'});
      if(quickPending!==run||loadedPair!==pair||!quickSwapUi.dialog.open)return;
      const unit=data.attackers?.find(row=>row.id===member.id&&row.slot===member.slot);
      const slots=unit?.labEquipment?.filter(row=>!swapLocks().includes(row.field))??[];
      for(const row of slots){
        const button=dom('button');button.type='button';button.setAttribute('aria-pressed','false');button.setAttribute('aria-label',swapFields[row.field]+': '+row.name);
        button.append(quickItem(row,swapFields[row.field]));
        button.onclick=()=>{quickSlot=row;for(const b of quickSwapUi.slots.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button));quickSwapUi.query.disabled=quickSwapUi.search.disabled=false;quickPage=1;findQuickCandidates();};
        quickSwapUi.slots.append(button);
      }
      quickSwapUi['dialog-status'].textContent=slots.length?'Choose an equipped slot to replace.':'No unlocked equipment on this unit. Equip an item in Formation or choose another unit.';
    }catch(error){if(quickPending===run&&error.name!=='AbortError')quickSwapUi['dialog-status'].textContent=error.message;}
  };
  async function findQuickCandidates(){
    if(!quickSlot||!loadedPair||!quickSwapUi.dialog.open)return;
    const side=quickDirection,pair=loadedPair,base=pair.pair[side==='a'?0:1],member=quickAttacker,opponent=quickDefender,slot=quickSlot;
    stopQuickFetch();const run=new AbortController();quickPending=run;
    quickSwapUi.candidates.replaceChildren();quickSwapUi.pages.hidden=true;quickSwapUi['dialog-status'].textContent='Finding eligible replacements…';
    try{
      const pool=await swapRequest(base,'trial-candidates',pair.mode,run.signal,
        {inspect:member.slot,'trial-field':slot.field,'locked-slots':swapLocks().join(','),'reserve-teammates':'1','lab-loadout':'1',q:quickSwapUi.query.value,page:quickPage});
      if(quickPending!==run||loadedPair!==pair||!quickSwapUi.dialog.open)return;
      for(const item of pool.items.filter(c=>c.field===slot.field&&c.from===slot.id&&c.id!==c.from)){
        const choose=dom('button');choose.type='button';choose.append(quickItem(item,'Preview'));
        choose.onclick=()=>{
          if(loadedPair!==pair||quickDirection!==side||swapLocks().includes(slot.field))return;
          const problem=base.pinned&&guided&&staleReason();if(problem){quickSwapUi['dialog-status'].textContent=problem;return;}
          if(swap.side.value!==side){
            swap.side.value=side;
            for(const button of swap.side.closest('[data-lab-choice-group]').querySelectorAll('button[data-lab-value]'))
              button.setAttribute('aria-pressed',String(button.dataset.labValue===side));
            fillSwap();
          }
          let search;try{search=catalogSwapSearch(base.search,member.slot,item);}catch(error){quickSwapUi['dialog-status'].textContent=error.message;return;}
          quickSwapUi.dialog.close();quickSwapUi.status.textContent='Comparing the fixed attack…';
          void checkOne({name:item.name,search},{item,slot,opponent:opponent.slot});
        };
        quickSwapUi.candidates.append(choose);
      }
      quickPage=pool.page;quickTotal=pool.pages;quickSwapUi.pages.hidden=quickTotal<=1;
      quickSwapUi.prev.disabled=quickPage<=1;quickSwapUi.next.disabled=quickPage>=quickTotal;
      quickSwapUi['dialog-status'].textContent=quickSwapUi.candidates.childElementCount?pool.total+' candidate options · page '+quickPage+' of '+quickTotal+'. Choose one to compare.':'No eligible replacement matches this search.';
    }catch(error){if(quickPending===run&&error.name!=='AbortError')quickSwapUi['dialog-status'].textContent=error.message;}
  }
  quickSwapUi.search.onclick=()=>{quickPage=1;void findQuickCandidates();};
  quickSwapUi.query.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();quickSwapUi.search.click();}};
  quickSwapUi.prev.onclick=()=>{if(quickPage>1){quickPage--;void findQuickCandidates();}};
  quickSwapUi.next.onclick=()=>{if(quickPage<quickTotal){quickPage++;void findQuickCandidates();}};
  // Use the existing one-slot validator and fixed attack pickers. Nothing is adopted.
  const guideKey='visions-workshop:guided-pin:v1';
  let receipt=null;
  try{receipt=JSON.parse(sessionStorage.getItem(scope+guideKey));}catch{}
  const guided=fromFormation&&baseline;
  const guidedPath=baseline?.formation??'/party-formation';
  const guidedStorageKey=scope+(baseline?.formation==='/wbel/formation'?'visions-workshop:wbel-last-party:v1':currentFormationStorageKey);
  const staleReason=()=>{
    try{
      if(!receipt||receipt.search!==baseline?.search||receipt.mode!==baseline.mode||
        sessionStorage.getItem(scope+guideKey)!==JSON.stringify(receipt)||
        (receipt.formation??'/party-formation')!==guidedPath||localStorage.getItem(guidedStorageKey)!==receipt.draft)
        return 'Formation changed. Return to Formation and pin the current draft again.';
      const foe=loadedPair?.pair[1];
      if(foe?.live&&currentFormationSearch(localStorage)!==foe.search)return 'Opponent changed. Reload the matchup before comparing.';
      if(foe&&!foe.live){
        const found=getSaved().filter(x=>x.name===foe.name);
        if(found.length!==1||found[0].search!==foe.search)return 'Opponent changed. Reload the matchup before comparing.';
      }
    }catch{return 'Storage unavailable. Reopen Formation to verify the draft.';}
    return '';
  };
  const refresh=dom('button','Refresh from current draft','button client-enamel'),keep=dom('button','Keep frozen result','button client-enamel');
  refresh.type=keep.type='button';refresh.dataset.guideRefresh='';keep.dataset.guideKeep='';
  const pinActions=dom('div');pinActions.hidden=true;
  const pinState=dom('p');pinState.setAttribute('role','status');pinActions.append(pinState,keep,refresh);
  const revealPinActions=(message)=>{
    pinActions.hidden=!message.startsWith('Formation changed.');
    if(!pinActions.hidden)pinState.textContent='The old result stays visible, but it cannot replace the current draft.';
  };
  const panel=swap.load.closest('details');
  const guide=dom('div'),outcome=dom('input'),pin=dom('button','Pin outcome'),
    evidence=dom('p'),send=dom('button','Preview in Formation'),jump=dom('button','Compare one swap');
  const button=(b,id)=>{b.type='button';b.dataset.guide=id;return b;};
  button(pin,'pin');button(send,'return');button(jump,'jump');
  outcome.type='hidden';outcome.value='damage';outcome.dataset.guide='goal';
  const goals=dom('div');goals.setAttribute('role','group');goals.setAttribute('aria-label','Outcome');
  goals.style.cssText='display:flex;flex-wrap:wrap;gap:6px;align-items:center;flex-basis:100%';
  const buttons=[['damage','More damage on hit'],['hit','Higher hit chance'],['defense','Less damage taken'],['opens','Act first (CT)'],['survive','Survive selected hit']]
    .map(([value,name])=>{
      const choice=dom('button',name,'button client-enamel');choice.type='button';choice.dataset.guideGoal=value;
      choice.setAttribute('aria-pressed',String(outcome.value===value));
      choice.addEventListener('click',()=>{
        if(outcome.value===value)return;
        outcome.value=value;
        for(const option of buttons)option.setAttribute('aria-pressed',String(option===choice));
        invalidate('Outcome changed. Pin again.');
      });
      return choice;
    });
  goals.append(dom('strong','Outcome'),...buttons);
  evidence.setAttribute('role','status');evidence.dataset.guide='evidence';
  send.disabled=true;
  guide.style.cssText='min-width:0;overflow-wrap:anywhere;padding:12px 0;display:flex;flex-wrap:wrap;align-items:center;gap:10px';
  evidence.style.cssText='flex-basis:100%;margin:0;line-height:1.5';
  for(const b of [send,pin,jump])b.className='button client-enamel';
  guide.append(goals,outcome,pin,send,evidence);
  let proof=null;
  const invalidate=(message='')=>{proof=null;send.disabled=true;evidence.textContent=message;if(message)revealPinActions(message);};
  const signature=()=>JSON.stringify([loadedPair,swap.side.value,swap.variant.value,swap.target.value,
    swap.offense.value,swap.defense.value,outcome.value,options(),swapLocks()]);
  let paintPinnedGear=()=>{};
  if(guided){
    baselineNotice.textContent='Pinned A · '+(baseline.mode==='4'?'Guild War / Arena':'Quest')+
      ' · '+[...new URLSearchParams(baseline.search).keys()].filter(k=>/^(p[2-5]-)?unit$/.test(k)).length+
      ' units. Choose B, then check one replacement. No verified map or starting tiles. Set distance manually. Active buffs and chain setup do not transfer.'+
      (baseline.formation?' WBEL practice only: event cap, drafted core and used flex picks are not checked here.':'');
    const settings=new URLSearchParams(baseline.search);
    const modifiers=[...settings].filter(([key])=>/^(statue-|account-|vision-mastery|elder-awoken)/.test(key))
      .map(([key,value])=>key.replaceAll('-',' ')+' '+value);
    if(modifiers.length)baselineNotice.append(dom('span',' · '+modifiers.join(' · ')));
    if(baseline.archiveSha256){
      const revision=dom('code',baseline.archiveSha256.slice(0,12));revision.title=baseline.archiveSha256;
      baselineNotice.append(dom('span',' · Archive '),revision);
    }
    if(betaAction)baselineNotice.append(dom('span',' · Requested action: '+betaAction.name.slice(0,120)+'. Load an opponent to inspect it.'));
    baselineNotice.after(jump,pinActions);
    keep.addEventListener('click',()=>{
      pinState.textContent='Frozen result kept for reference. Refresh before previewing any swap.';
      keep.disabled=true;
    });
    refresh.addEventListener('click',async()=>{
      refresh.disabled=true;
      try{
        const draft=localStorage.getItem(guidedStorageKey);
        if(!draft?.startsWith('?')||draft.length>16000)throw Error('The current draft is empty or unavailable.');
        const url=new URL(guidedPath,location.origin);url.search=draft;url.searchParams.set('view','lab-pin');
        const response=await fetch(url,{cache:'no-store'});
        const next=await response.json();
        if(!response.ok||!readPinnedFormation(JSON.stringify(next)))throw Error(next?.error||'Could not verify the current draft.');
        if(localStorage.getItem(guidedStorageKey)!==draft)throw Error('Formation changed again. Refresh to verify it.');
        sessionStorage.setItem(scope+guideKey,JSON.stringify({draft,search:next.search,mode:next.mode,formation:guidedPath}));
        sessionStorage.setItem(scope+'visions-workshop:formation-lab-baseline:v1',JSON.stringify(next));
        location.reload();
      }catch(error){pinState.textContent=error.message||'Could not refresh from Formation.';refresh.disabled=false;}
    });
    jump.addEventListener('click',()=>{
      if(!loadedPair||!loadedPair.pair[0].pinned){status.textContent='Keep pinned A and choose an opponent for B first.';status.tabIndex=-1;status.focus();return;}
      for(let p=panel;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
      panel.querySelector('summary').focus();panel.scrollIntoView({block:'start'});
    });
    const tools=dom('section',null,'lab-guided-equipment'),heading=dom('h3','Choose an equipped item');
    tools.id='lab-guided-equipment-control';heading.id='lab-guided-equipment-title';tools.tabIndex=-1;
    tools.setAttribute('aria-labelledby',heading.id);tools.hidden=true;
    const slotCards=dom('div',null,'lab-guided-slots'),filter=dom('input'),find=button(dom('button','Find replacements'),'find'),
      check=button(dom('button','Check item'),'check'),choices=dom('div',null,'lab-guided-replacements'),preview=dom('div',null,'lab-guided-swap-preview');
    slotCards.setAttribute('role','group');slotCards.setAttribute('aria-label','Equipped gear by unit');
    choices.setAttribute('role','group');choices.setAttribute('aria-label','Eligible replacements');choices.hidden=true;
    filter.type='search';filter.maxLength=100;filter.placeholder='Search equipment';filter.dataset.guide='query';
    const filters=append(dom('div',null,'lab-guided-filter'),append(dom('label','Replacement name'),filter),find);
    find.className=check.className='button client-enamel';find.disabled=check.disabled=true;preview.hidden=true;
    tools.append(heading,slotCards,filters,choices,preview,check);swap.status.before(tools);
    const shortcut=panel.querySelector('[data-training-jump="lab-training-swap-find"]');
    const slotNames={gear1:'Gear 1',gear2:'Gear 2',gear3:'TMR'};
    const itemContent=(row,label)=>{
      const box=dom('span',null,'lab-guided-item');
      if(row.art){const img=dom('img');img.src=row.art;img.alt='';img.width=48;img.height=48;img.loading='lazy';box.append(img);}
      const info=dom('span',null,'lab-guided-item-label');
      if(label)info.append(dom('small',label));
      info.append(dom('strong',row.name));
      if(row.profile)info.append(dom('small',row.profile));
      box.append(info);return box;
    };
    let selected=null,replacement=null,gearSeq=0,gearKey='';
    const clear=()=>{gearSeq++;replacement=null;choices.replaceChildren();choices.hidden=true;preview.replaceChildren();preview.hidden=true;check.disabled=true;resetSwap();};
    const select=(row,control)=>{
      if(selected?.unit.slot===row.unit.slot&&selected.field===row.field)return;
      selected=row;clear();
      for(const choice of slotCards.querySelectorAll('button'))choice.setAttribute('aria-pressed',String(choice===control));
      find.disabled=false;swap.status.textContent='Find a replacement for '+row.name+'.';
    };
    paintPinnedGear=()=>{
      const available=loadedPair?.pair[0].pinned?values.a:[],key=JSON.stringify(available.map(unit=>[unit.id,unit.slot,unit.labEquipment]));
      if(key===gearKey)return;
      gearKey=key;selected=null;clear();find.disabled=true;slotCards.replaceChildren();
      const members=available.filter(unit=>unit.labEquipment?.length);
      tools.hidden=!members.length;
      if(shortcut)shortcut.dataset.trainingJump=members.length?tools.id:'lab-training-swap-find';
      if(!members.length)return;
      panel.querySelector('p').textContent='Choose a saved variant or inspect equipped gear on your pinned team. Nothing is equipped by checking a swap.';
      for(const unit of members){
        const column=append(dom('section',null,'lab-guided-unit'),append(dom('h4'),name(unit)));
        for(const item of unit.labEquipment){
          const row={...item,unit};const control=button(dom('button'),'slot');control.dataset.slot=unit.slot+':'+row.field;
          control.setAttribute('aria-pressed','false');control.setAttribute('aria-label',unit.name+' '+slotNames[row.field]+': '+row.name);
          control.append(itemContent(row,slotNames[row.field]));control.onclick=()=>select(row,control);
          column.append(control);
        }
        slotCards.append(column);
      }
    };
    filter.oninput=clear;
    filter.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(!find.disabled)find.click();}};
    find.onclick=async()=>{
      clear();const run=gearSeq,row=selected;
      if(!row||!loadedPair?.pair[0].pinned||swap.side.value!=='a')return void(swap.status.textContent='Keep the pinned team on side A.');
      swap.status.textContent='Looking up eligible replacements for '+row.name+'.';
      try{
        const result=await swapRequest(baseline,'trial-candidates',baseline.mode,undefined,
          {inspect:row.unit.slot,'trial-field':row.field,q:filter.value,'reserve-teammates':'1','lab-loadout':'1'});
        if(run!==gearSeq)return;
        const items=result.items.filter(x=>x.field===row.field&&x.from===row.id&&x.id!==x.from);
        for(const item of items){
          const control=button(dom('button'),'choice');control.setAttribute('aria-pressed','false');
          control.append(itemContent(item));control.onclick=()=>{
            replacement=item;resetSwap();check.disabled=false;
            for(const choice of choices.querySelectorAll('button'))choice.setAttribute('aria-pressed',String(choice===control));
            const arrow=dom('span','\u2192','lab-guided-arrow');arrow.setAttribute('aria-hidden','true');
            preview.replaceChildren(itemContent(row,'Equipped'),arrow,itemContent(item,'Candidate'));
            preview.hidden=false;
          };
          choices.append(control);
        }
        choices.hidden=!items.length;
        swap.status.textContent=items.length?'Pick one replacement. '+(result.total>items.length?'Showing '+items.length+' of '+result.total+' matches. Narrow your search if needed.':''):'No legal replacement found. Formation unchanged.';
      }catch(error){if(run===gearSeq)swap.status.textContent=error.message;}
    };
    check.onclick=()=>{
      if(!selected||!replacement||!loadedPair?.pair[0].pinned||swap.side.value!=='a')return;
      checkOne({name:replacement.name,search:catalogSwapSearch(baseline.search,selected.unit.slot,replacement)});
    };
    swap.report.before(guide);
    const guard=()=>{const problem=staleReason();if(problem)invalidate(problem);};
    window.addEventListener('storage',guard);
    window.addEventListener('pageshow',guard);
    form.addEventListener('input',e=>{if(proof&&e.target!==send)invalidate('Settings changed. Pin again.');});
    form.addEventListener('change',()=>{if(proof&&signature()!==proof.key)invalidate('Settings changed. Pin again.');});
    pin.addEventListener('click',()=>{
      invalidate();
      const {before,after,opponents,baseline:source,candidate,change,from,to}=swapReady||{};
      const opponent=opponents?.find(x=>String(x.slot)===swap.target.value);
      if(!source?.pinned||source.search!==baseline.search||swap.side.value!=='a'||!opponent||!form.checkValidity())
        return invalidate('Use pinned A and check one replacement against B.');
      const problem=staleReason();
      if(problem)return invalidate(problem);
      if(swapLocks().includes(change.field))return invalidate('Unlock this slot before testing it.');
      const inputs=options();
      const rows=compareFixedLoadoutMoves(before,after,opponent,swap.offense.value,swap.defense.value,inputs);
      const metrics=[
        ['damage','Damage on hit',rows.offense?.map(comparisonDamage),1],
        ['hit','Hit %',rows.offense?.map(x=>x?.hit?.value),1],
        ['defense','Damage taken',rows.defense?.map(comparisonDamage),-1],
        ...[['hp','HP'],['spd','AGI'],['hit','Accuracy'],['avd','Evasion'],['def','DEF'],['spr','SPR']]
          .map(([key,title])=>['stat-'+key,title,[before.stats[key],after.stats[key]],1])
      ].filter(([,label,pair])=>pair?.length===2&&pair.every(Number.isFinite));
      const chosen=metrics.find(([id])=>id===outcome.value);
      if(opponent.approximateLoadout)
        return invalidate('The opponent loadout could not be verified.');
      const tempo=outcome.value==='opens'?fixedSwapTempo(before,after,opponent):null;
      const incoming=rows.defense;
      const safeIncoming=outcome.value==='survive'&&incoming?.length===2&&incoming.every(row=>comparisonDamageReady(row)&&
        Number.isFinite(row.hp)&&row.hp>0&&!row.survival?.length);
      if(!chosen&&!tempo&&!safeIncoming){
        const relevant=outcome.value==='damage'?rows.offense:['defense','survive'].includes(outcome.value)?incoming:null;
        const gaps=[...new Set((relevant??[]).flatMap(row=>row?.assumptions??[]))];
        const label={damage:'Damage on hit',defense:'Damage taken',survive:'Survival',hit:'Hit chance',opens:'Opening order'}[outcome.value];
        const detail=gaps[0]?comparisonAssumption(gaps[0]):(outcome.value==='survive'?'A required hit, HP value, or survival effect is unresolved.':'The required inputs could not be verified for both builds.');
        return invalidate(label+' not verified. '+detail);
      }
      const delta=([,,[x,y],direction])=>(y-x)*direction;
      const display=([,title,[x,y]])=>title+' '+format.format(x)+' → '+format.format(y);
      const cost=metrics.filter(m=>m!==chosen&&delta(m)<0).map(display);
      const rawGain=metrics.filter(m=>m[0].startsWith('stat-')&&delta(m)>0).map(display);
      const unknownDamage=[['Damage on hit',rows.offense],['Damage taken',rows.defense]]
        .filter(([,pair])=>pair?.length!==2||!pair.every(comparisonDamageReady)).map(([label])=>label);
      const move=fixedMove(before,swap.offense.value),reply=fixedMove(opponent,swap.defense.value);
      let summary='', improved=false;
      if(chosen){
        improved=delta(chosen)>0;
        const gain=improved?' (gain '+format.format(delta(chosen))+(chosen[0]==='hit'?' pp':'')+')':'';
        summary=display(chosen)+gain+'.';
      }else if(tempo){
        const pace=row=>(row.opens==='selected'?'acts first':row.opens==='tie'?'tied':opponent.name+' acts first')+
          ' (readiness tick '+format.format(row.first)+')';
        improved=tempo[0].opens!=='selected'&&tempo[1].opens==='selected';
        summary='Two-unit CT opening: '+pace(tempo[0])+' → '+pace(tempo[1])+'. No action choice inferred.';
      }else{
        const hp=row=>row.hp-row.damage, words=row=>hp(row)>0?format.format(hp(row))+' HP left':'KO on hit';
        improved=Boolean(fixedSwapThreshold(incoming[0],incoming[1],'survive',0));
        summary='Survival on the selected hit: '+words(incoming[0])+' → '+words(incoming[1])+'.';
      }
      const d=inputs.panelDistance;
      const distance=Number.isInteger(d)&&d>=1&&d<=40?'Manual distance: '+d+(d===1?' panel. ':' panels. '):'Distance not set. ';
      evidence.textContent=before.name+' · '+change.label+' · '+from+' → '+to+'. '+(move?.name??'Outgoing attack not selected')+' vs '+opponent.name+
        ' · selected opponent attack: '+(reply?.name??'not selected')+'. '+distance+summary+' '+(cost.length?'Downside: '+cost.join(', ')+'.':'No loss in checked metrics. Other effects untested.');
      if(unknownDamage.length)evidence.textContent+=' Not compared: '+unknownDamage.join(', ')+'.';
      if(!improved){
        if(rawGain.length)evidence.textContent+=' Raw gain: '+rawGain.join(', ')+'.';
        evidence.textContent+=' No gain for this outcome. Formation unchanged.';return;
      }
      proof={key:signature(),candidate,source,state:swapReady,summary:evidence.textContent};send.disabled=false;
    });
    send.addEventListener('click',()=>{
      const problem=staleReason();
      if(problem||!proof||proof.state!==swapReady||proof.key!==signature())
        return invalidate(problem||'Settings changed. Pin again.');
      openSwapPreview(proof.candidate,proof.source,loadedPair.mode,proof.summary);
    });
  }
  function resetSwap(){
    invalidate();
    clearSweep();
    swapRun?.abort();swapRun=null;swapReady=null;swap.picks.hidden=true;swap.report.replaceChildren();swap.verdict.replaceChildren();
    swap.status.textContent='';
    quickSwapUi.result.replaceChildren();quickSwapUi.undo.hidden=true;quickSwapUi.open.textContent='Choose equipment swap';
    swap.load.disabled=!loadedPair||!swap.variant.value;
  }
  function fillSwap(){
    const old=swap.variant.dataset.choiceLabel;
    const baseline=loadedPair?.pair[swap.side.value==='a'?0:1];
    const choices=saved.flatMap((row,i)=>row.name!==baseline?.name?[{name:row.name,value:String(i+1)}]:[]);
    setSavedChoices(swap.variant,choices,choices.find(choice=>choice.name===old)?.value);
    resetSwap();fillSearch();fillSweep();
  }
  function paintSwap(){
    if(!swapReady)return;
    const {before,after,opponents,change,from,to}=swapReady,opponent=opponents.find(unit=>String(unit.slot)===swap.target.value);
    if(!opponent)return;
    const {offense,defense}=compareFixedLoadoutMoves(before,after,opponent,swap.offense.value,swap.defense.value,options());
    const fromSide=swap.side.value,toSide=fromSide==='a'?'b':'a';
    const [outBase,outChange]=offense??[], [inBase,inChange]=defense??[];
    const compareMetric=(id,pair,get,needsDamage=true)=>[id,...(pair?.length===2&&(!needsDamage||pair.every(comparisonDamageReady))?pair.map(get):[null,null])];
    const band=swapReportBand([
      compareMetric('out-damage',offense,row=>row.damage),
      compareMetric('in-damage',defense,row=>row.damage),
      compareMetric('hp',defense,row=>row.hp,false),
      compareMetric('out-hit',offense,row=>row.hit?.value,false),
      compareMetric('in-hit',defense,row=>row.hit?.value,false),
      ...[[offense,'out'],[defense,'in']].flatMap(([pair,key])=>pair?.some(row=>row?.hit?.value!==100)
        ?[compareMetric(key+'-expected',pair,expectedMatchupDamage)]:[])
    ]);
    const highlighted=new Set(band.shown.map(([id])=>id));
    const print=n=>n==null?'Not verified':format.format(n);
    const percent=n=>n==null?'Not verified':format.format(n)+'%';
    const box=(label,rows,key,attackerSide,defenderSide)=>{
      const section=append(dom('section',null,'lab-swap-result'),dom('h3',label),
        append(dom('div',null,'lab-forecast-flow'),sideBadge(attackerSide,'Attacker'),dom('span','\u2192'),sideBadge(defenderSide,'Defender')));
      if(!rows?.every(Boolean)||!rows){section.append(dom('p','No shared supported forecast for this direction.'));return section;}
      const [base,variant]=rows;
      const table=dom('table');
      table.append(append(dom('thead'),append(dom('tr'),...['Metric','Baseline','Variant','Change'].map(value=>{
        const th=dom('th',value);th.scope='col';return th;
      }))));
      const entries=[['Damage on hit',comparisonDamage(base),comparisonDamage(variant),print,''],
        ['Hit chance',base.hit?.value,variant.hit?.value,percent,' pp'],
        ['Hit-adjusted damage (no Crit)',comparisonDamageReady(base)?expectedMatchupDamage(base):null,comparisonDamageReady(variant)?expectedMatchupDamage(variant):null,print,''],
        ...(label.startsWith('Incoming')?[['Target max HP',base.hp,variant.hp,print,'']]:[])];
      const chart=dom('figure',null,'workshop-paired-chart');
      chart.append(dom('figcaption','Baseline vs. variant'));
      const bars=dom('ul',null,'workshop-chart-rows');
      for(const [i,[name,a,b,fmt,suffix]] of entries.entries()){
        // Keep exact values in the table; avoid plotting a duplicate or a flat line.
        if(!highlighted.has(key+['-damage','-hit','-expected','-hp'][i]))continue;
        const pair=swapChartPair(a,b,suffix===' pp'?100:null);
        if(!pair)continue;
        const group=append(dom('li',null,'workshop-chart-category'),dom('h4',name));
        for(const [i,value] of pair.values.entries()){
          const line=dom('div',null,'workshop-chart-series');
          line.dataset.chartSeries=i?'current':'baseline';
          const meter=dom('meter');
          meter.min=0;meter.max=pair.max;meter.value=value;meter.setAttribute('aria-hidden','true');
          line.append(dom('span',i?'Variant':'Baseline'),meter,dom('strong',fmt(value)));
          group.append(line);
        }
        bars.append(group);
      }
      if(bars.childElementCount){chart.append(bars);section.append(chart);}
      table.append(append(dom('tbody'),...entries.map(([name,a,b,fmt,suffix])=>{
        const diff=Number.isFinite(a)&&Number.isFinite(b)?b-a:null;
        const th=dom('th',name);th.scope='row';
        return append(dom('tr'),th,dom('td',fmt(a)),dom('td',fmt(b)),dom('td',diff==null?'—':(diff>0?'+':'')+format.format(diff)+suffix));
      })));
      section.append(append(dom('details'),dom('summary','Exact '+(key==='out'?'outgoing':'incoming')+' values'),table));
      if(label.startsWith('Incoming')&&rows.every(comparisonDamageReady)){
        const control=incomingSlashControl(rows);
        if(control){
          const [left,right]=control.sides;
          const why=append(dom('details'),dom('summary','Check incoming Slash penetration'));
          why.append(dom('p','Same incoming action and settings. The control sets incoming Slash penetration to zero; it does not change the attacker, the move, or either loadout.'));
          const controls=dom('table');
          controls.append(dom('caption','Modeled damage on hit'));
          controls.append(append(dom('thead'),append(dom('tr'),...['Incoming Slash penetration','Baseline','Variant','Change'].map(text=>{
            const th=dom('th',text);th.scope='col';return th;
          }))));
          const sign=n=>(n>0?'+':'')+format.format(n);
          const controlRows=[
            [format.format(control.pen)+' at baseline',left.damage,right.damage,sign(control.change)],
            ['0 (control)',left.control,right.control,sign(control.controlChange)],
          ];
          controls.append(append(dom('tbody'),...controlRows.map(([name,a,b,delta])=>{
            const th=dom('th',name);th.scope='row';
            return append(dom('tr'),th,dom('td',print(a)),dom('td',print(b)),dom('td',delta));
          })));
          why.append(controls,dom('p','Inputs on this hit: DEF '+print(left.def)+' → '+print(right.def)+'; Slash Res '+print(left.slashRes)+' → '+print(right.slashRes)+'.'));
          if(control.change!==0&&Math.sign(control.change)===Math.sign(control.controlChange))
            why.append(dom('p','The swap changes damage in the same direction even without incoming Slash penetration. Do not attribute the whole change to this layer.'));
          else if(control.change!==control.controlChange)
            why.append(dom('p','The swap result is sensitive to the penetration input. This alone does not identify a specific passive or bonus as the cause.'));
          else why.append(dom('p','No change in the swap result after removing incoming Slash penetration.'));
          const life=left.survival.length||right.survival.length?'Survival effects are present; this first-hit comparison does not establish a KO.':
            left.onHitLethal===right.onHitLethal?'No first-hit KO breakpoint changed. This does not establish an extra turn.':
            'A modeled first-hit HP breakpoint changed. This does not establish an extra turn.';
          why.append(dom('p',life,'formation-matchup-note'));
          section.append(why);
        }
      }
      const notes=[...new Set([...base.assumptions,...variant.assumptions])];
      if(notes.length)section.append(dom('p',notes.map(comparisonAssumption).join(' · '),'formation-matchup-note'));
      if(base.survival.length||variant.survival.length)section.append(dom('p','Survival effects on the target: '+(base.survival.join(', ')||'None modeled')+' → '+(variant.survival.join(', ')||'None modeled')+'.','formation-matchup-note'));
      return section;
    };
    const tempo=fixedSwapTempo(before,after,opponent);
    const tempoCard=dom('section',null,'lab-swap-result lab-swap-tempo');
    if(tempo){
      const [base,variant]=tempo, tick=n=>n==null?'—':'tick '+format.format(n);
      const shift=variant.first-base.first, second=variant.second-base.second;
      const opening=variant.opens==='tie'?'Opening is tied':variant.opens==='selected'?before.name+' opens first':opponent.name+' opens first';
      tempoCard.append(dom('h3','Opening pace · '+base.agi+' → '+variant.agi+' AGI'),
        dom('p',opening+' · '+(shift?Math.abs(shift)+' '+(Math.abs(shift)===1?'tick':'ticks')+' '+(shift<0?'earlier':'later')+' to first turn':'same first-turn tick')+
          ' · '+(second?Math.abs(second)+' '+(Math.abs(second)===1?'tick':'ticks')+' '+(second<0?'earlier':'later')+' to second turn':'same second-turn tick')+(variant.laps?' · Two turns before their first':'')));
      const openingAttack=(rows,attacker,choice)=>{
        const selected=fixedMove(attacker,choice);
        if(!selected)return 'not selected';
        const modeled=rows?.length===2&&rows.every(row=>row?.move?.name&&!row.assumptions?.length);
        return selected.name+(modeled?'':' (result not verified)');
      };
      const openingActions=dom('p','Selected attacks: '+before.name+': '+openingAttack(offense,before,swap.offense.value)+'; '+
        opponent.name+': '+openingAttack(defense,opponent,swap.defense.value)+'. Readiness is modeled; executing these attacks is not confirmed.','formation-matchup-note');
      openingActions.dataset.labOpeningActions='';
      tempoCard.append(openingActions);
      tempoCard.append(append(dom('details'),dom('summary','Timing detail'),dom('p',
        before.name+': '+tick(base.first)+' / '+tick(base.second)+' → '+tick(variant.first)+' / '+tick(variant.second)+
        ' · '+opponent.name+': '+tick(variant.opposingFirst)+' / '+tick(variant.opposingSecond)+'.'),
        dom('p','Two-unit CT projection from 0 CT. Both spend 100 CT each turn; no status, casts, AP, buffs, positioning or other units modeled.','formation-matchup-note')));
      const goalLine=(goal,label)=>{
        const threshold=minimumOpeningAgi(variant.agi,opponent.stats.spd,goal);
        return dom('p',label+' · '+(threshold?threshold.delta?'+'+format.format(threshold.delta)+' AGI → '+format.format(threshold.agi)+
          ' total ('+tick(threshold.tick)+')':'Already met at '+format.format(variant.agi)+' AGI':'Not reachable by raising AGI to 999.'));
      };
      tempoCard.append(goalLine('before','Act before '+opponent.name),goalLine('lap','Act twice before '+opponent.name));
    }
    let art={};
    try{art=JSON.parse(page.dataset.trainingFullArt||'{}');}catch{}
    function fighter(unit,side,role){
      const caption=append(dom('figcaption'),sideBadge(side,role),dom('strong',unit.name,'lab-head-name'));
      const card=append(dom('figure',null,'lab-training-fighter lab-head-'+side),caption);
      const frame=dom('div',null,'lab-head-art');
      const id=String(unit.id||'').toLowerCase().replaceAll('_','-');
      const asset=Object.hasOwn(art,id)?art[id]:null;
      const fallback=()=>{
        if(typeof unit.portrait==='string'&&unit.portrait){
          const img=dom('img');img.src=unit.portrait;img.alt='';img.className='lab-head-portrait';frame.replaceChildren(img);
          img.addEventListener('error',()=>frame.replaceChildren(dom('span','Art unavailable')),{once:true});
        }else frame.replaceChildren(dom('span','Art unavailable'));
      };
      if(typeof asset==='string'&&/^unit-full-[a-z0-9-]+[.](?:avif|webp|png)$/.test(asset)){
        const img=dom('img');img.className='lab-training-full-art';img.alt='';
        img.addEventListener('load',()=>fitLabArt(img),{once:true});
        img.addEventListener('error',fallback,{once:true});img.src='/art/'+asset;frame.append(img);
      }else fallback();
      const metrics=dom('dl',null,'lab-head-stats');
      for(const [label,value] of [['Max HP',unit.stats?.hp],['AGI',unit.stats?.spd]]){
        const display=Number.isFinite(value)&&value>0?format.format(value):'—';
        metrics.append(append(dom('div'),dom('dt',label),dom('dd',display)));
      }
      card.append(frame,metrics);
      return card;
    }
    const signed=n=>(n>0?'+':n<0?'-':'')+format.format(Math.abs(n));
    const relative=new Intl.NumberFormat(undefined,{maximumFractionDigits:2,minimumFractionDigits:1});
    const hpMargin=comparisonDamageReady(outChange)&&Number.isFinite(outChange?.hp)?outChange.hp-outChange.damage:null;
    const unchangedOpening=tempo&&tempo[0].opens===tempo[1].opens&&tempo[0].first===tempo[1].first&&tempo[0].opposingFirst===tempo[1].opposingFirst;
    const facts=dom('div',null,'lab-training-swap-facts');
    facts.dataset.swapCutoff=band.floor??'none';
    const labels={'out-damage':'damage dealt','in-damage':'damage taken',hp:'max HP','out-hit':'your hit chance','in-hit':'opposing hit chance',
      'out-expected':'hit-adjusted damage dealt','in-expected':'hit-adjusted damage taken'};
    if(band.floor===1){
      const gains=band.shown.some(([id,a,b])=>id.startsWith('in-')?b<a:b>a);
      facts.append(dom('span',gains?'Lower-than-average upgrade (1% to under 5%)':'Small change (1% to under 5%); no upgrade','lab-swap-low'));
    }
    if(!band.floor)facts.append(dom('span','No verified change of at least 1%'));
    for(const [id,a,b] of band.shown){
      const sign=b>a?'+':'-';
      const magnitude=Math.abs((b-a)/a)*100;
      const percent=band.floor===1&&magnitude>=4.995?(sign==='+'?'Gain just under 5%:':'Drop just under 5%:'):sign+relative.format(magnitude)+'%';
      const label=labels[id].replace('your hit chance',sideShort(fromSide)+' hit chance').replace('opposing hit chance',sideShort(toSide)+' hit chance');
      const units=id.endsWith('-hit')?' pp':'';
      facts.append(dom('span',percent+' '+label+' ('+signed(b-a)+units+')'));
    }
    if(!offense?.every(comparisonDamageReady))facts.append(dom('span','Outgoing damage change not verified'));
    if(hpMargin!==null&&hpMargin>0)facts.append(dom('span',format.format(hpMargin)+' HP short of a one-hit KO'));
    else if(hpMargin!==null)facts.append(dom('span',outChange.survival?.length?'Reaches max HP; survival effects remain':'Reaches max HP on hit'));
    if(tempo&&!unchangedOpening)facts.append(dom('span','First-turn timing changes'));
    // A target line answers a different question from the detailed paired bars:
    // does either real on-hit number reach the same opponent's Max HP?
    // Omit it when damage is unknown, the denominator changes, or the agreed
    // headline cutoff suppresses outgoing damage.
    let hpBullet=null;
    if(band.shown.some(([id])=>id==='out-damage')&&offense?.length===2&&offense.every(comparisonDamageReady)){
      const [a,b]=offense;
      if(Number.isFinite(a.hp)&&a.hp>0&&a.hp===b.hp&&[a.damage,b.damage].every(n=>Number.isFinite(n)&&n>=0)){
        const max=Math.max(a.hp,a.damage,b.damage), hpAt=a.hp/max*100;
        hpBullet=append(dom('section',null,'lab-hp-bullet'),
          dom('h4','Damage on hit vs. target Max HP'));
        for(const [label,row,css] of [['Baseline',a,''],['With swap',b,'is-swap']]){
          const fill=dom('i'),mark=dom('b'),track=append(dom('span',null,'lab-hp-bullet-track'),fill,mark);
          fill.style.width=(row.damage/max*100)+'%';mark.style.left=hpAt+'%';track.setAttribute('aria-hidden','true');
          hpBullet.append(append(dom('div',null,'lab-hp-bullet-row '+css),
            append(dom('span'),dom('span',label),dom('strong',format.format(row.damage)+' damage')),track));
        }
        hpBullet.append(dom('p','Marker: '+format.format(a.hp)+' target Max HP. On a hit; survival effects and turn order can still change the outcome.'));
      }
    }
    const selectedFighter=fighter(before,fromSide,'Testing swap'),opposingFighter=fighter(opponent,toSide,'Comparison unit');
    const p1=fromSide==='a'?selectedFighter:opposingFighter,p2=fromSide==='a'?opposingFighter:selectedFighter;
    const summary=append(dom('section',null,'lab-training-swap-visual'),p1,
      append(dom('div',null,'lab-training-swap-delta'),dom('small',change.label),
        dom('h3',from+' \u2192 '+to),dom('p',flowLabel(fromSide,toSide)+'. '+(outChange?.move?.name?'Selected attack: '+outChange.move.name+'. ':'')+'Same battle settings. Cards show baseline loadouts.'),facts,...(hpBullet?[hpBullet]:[])),p2);
    for(const [control,label,side,role] of [
      [swap.target,'Opposing unit',toSide,''],[swap.offense,'Outgoing attack',fromSide,'Attacker'],[swap.defense,'Incoming attack',toSide,'Attacker']
    ]){
      const heading=control.closest('[data-lab-combat-picker]').firstElementChild;
      heading.replaceChildren(dom('strong',label),sideBadge(side,role));
      control.setAttribute('aria-label',label+' ('+sideShort(side)+')');
    }
    paintQuickResult(offense,swapReady);
    swap.verdict.replaceChildren(summary);
    swap.report.replaceChildren(...(tempo?[tempoCard]:[]),box('Outgoing \u00b7 '+before.name+' \u2192 '+opponent.name,offense,'out',fromSide,toSide),
      box('Incoming \u00b7 '+opponent.name+' \u2192 '+before.name,defense,'in',toSide,fromSide));
  }
  function fillSwapMoves(){
    const state=swapReady;
    if(!state)return;
    const opponent=state.opponents.find(unit=>String(unit.slot)===swap.target.value);
    const opts=options(),fillMoves=(select,moves,fallback)=>{
      const old=select.value;
      select.replaceChildren(...(moves.length?moves.map(move=>new Option(move.name,swapMoveKey(move))):[new Option(fallback,'')]));
      if([...select.options].some(row=>row.value===old))select.value=old;
      select.disabled=!moves.length;
      repaintCombatPicker(select);
    };
    fillMoves(swap.offense,state.before.moves.filter(move=>{
      const other=fixedMove(state.after,swapMoveKey(move));
      return other&&matchupMove(state.before,opponent,move,opts)&&matchupMove(state.after,opponent,other,opts);
    }),'No shared attacks');
    fillMoves(swap.defense,opponent.moves.filter(move=>matchupMove(opponent,state.before,move,opts)&&matchupMove(opponent,state.after,move,opts)),'No supported attacks');
    paintSwap();clearSweep();
  }
  swap.side.addEventListener('change',fillSwap);
  swap.variant.addEventListener('change',resetSwap);
  swap.target.addEventListener('change',fillSwapMoves);
  for(const select of [swap.offense,swap.defense])select.addEventListener('change',()=>{paintSwap();clearSweep();});
  swap.load.addEventListener('click',()=>checkOne());
  async function checkOne(item,quickChoice=null){
    if(!loadedPair||!values)return;
    const side=swap.side.value,baseline=loadedPair.pair[side==='a'?0:1];
    let candidate=item??saved[Number(swap.variant.value)-1];
    if(!candidate||baseline===candidate)return;
    resetSwap();
    if(quickChoice)quickSwapUi.status.textContent="Comparing the fixed attack...";
    const run=new AbortController();swapRun=run;swap.load.disabled=true;
    const {signal}=run,{mode}=loadedPair;
    try{
      swap.status.textContent='Checking equipped slots and selected loadouts…';
      const [left,right]=await Promise.all([baseline,candidate].map(row=>swapRequest(row,'party-export',mode,signal)));
      if(baseline.archiveSha256&&left.archiveSha256!==baseline.archiveSha256)throw Error('Archive data changed. Refresh from Formation to verify this swap.');
      const change=validateSingleLoadoutSwap(left,right,baseline.search,candidate.search);
      if((quickChoice||guided&&baseline.pinned)&&(swapUsesReservedGear(left,change)||swapLocks().includes(change.field)))
        throw Error('Reserved or locked slot. Formation unchanged.');
      if(guided&&baseline.pinned){
        // A saved variant can have a different inspector or UI settings.
        // Return only the replacement field and its own equipment profile.
        if(!/^(gear[123]|support[12])$/.test(change.field))
          throw Error('Choose one equipment or support slot for this preview.');
        const params=new URLSearchParams(baseline.search),other=new URLSearchParams(candidate.search);
        const key=(change.slot===1?'':'p'+change.slot+'-')+change.field;
        for(const suffix of ['', '-tier','-type','-observed']){
          const id=key+suffix;
          if(other.getAll(id).length>1)throw Error('Duplicate item settings.');
          params.delete(id);
          if(other.has(id))params.set(id,other.get(id));
        }
        params.set(key,change.to);
        candidate={...candidate,search:'?'+params,formation:baseline.formation};
        if(baseline.formation)await swapRequest(candidate,'lab-pin',mode,signal);
        const clean=await swapRequest(candidate,'party-export',mode,signal);
        const verified=validateSingleLoadoutSwap(left,clean,baseline.search,candidate.search);
        if(!same(verified,change))throw Error('The selected slot could not be verified.');
      }
      const validation={inspect:change.slot,'trial-field':change.field};
      const [baseCheck,variantCheck,report]=await Promise.all([
        swapRequest(baseline,'catalog-trial',mode,signal,validation),
        swapRequest(candidate,'catalog-trial',mode,signal,validation),
        swapRequest(candidate,'damage-inputs',mode,signal)
      ]);
      if(swapRun!==run)return;
      const problem=[...baseCheck.errors,...variantCheck.errors][0];if(problem)throw Error(problem);
      const before=values[side].find(unit=>unit.slot===change.slot),after=report.attackers?.find(unit=>unit.slot===change.slot);
      const from=baseCheck.slots.find(unit=>unit.number===change.slot)?.items[change.field];
      const to=variantCheck.slots.find(unit=>unit.number===change.slot)?.items[change.field];
      if(!before||!after||before.id!==after.id||!from||!to||before.approximateLoadout||after.approximateLoadout)
        throw Error('The replacement slot could not be resolved by Formation Builder.');
      const opponents=values[side==='a'?'b':'a'];
      swapReady={before,after,opponents,baseline,candidate,change,from,to,quick:quickChoice};
      swap.target.replaceChildren(...opponents.map(unit=>new Option(unit.name+' · slot '+unit.slot,String(unit.slot))));
      if(quickChoice&&opponents.some(unit=>unit.slot===quickChoice.opponent))swap.target.value=String(quickChoice.opponent);
      repaintCombatPicker(swap.target);
      swap.status.textContent='Validated '+before.name+' · '+change.label+': '+from+' → '+to+'.';
      if(quickChoice)quickSwapUi.status.textContent='Read-only preview. Saved teams are unchanged.';
      swap.picks.hidden=false;fillSwapMoves();
      if(quickChoice&&!quickSwapUi.result.childElementCount)paintQuickResult(null,swapReady);
    }catch(error){
      if(swapRun===run&&error.name!=='AbortError'){swap.status.textContent=error.message;if(quickChoice)quickSwapUi.status.textContent=error.message;}
    }finally{if(swapRun===run){swapRun=null;swap.load.disabled=false;}}
  }
  const swapPreviewKey='visions-workshop:lab-swap-undo:v1';
  function openSwapPreview(candidate,baseline,mode,summary){
    const problem=guided&&baseline.pinned&&staleReason();
    if(problem){invalidate(problem);swap['search-status'].textContent=problem;return;}
    const path=summary&&baseline.formation==='/wbel/formation'?baseline.formation:'/party-formation';
    const destination=new URL(path,location.origin);
    destination.search=candidate.search;
    destination.searchParams.set('mode',mode);
    destination.searchParams.set('lab-preview','variant');
    const previous=new URL(path,location.origin);
    previous.search=baseline.search;
    previous.searchParams.set('mode',mode);
    previous.searchParams.set('lab-preview','baseline');
    try{
      const key='visions-workshop:guided-result:v1';
      if(summary)sessionStorage.setItem(key,JSON.stringify({path:destination.pathname+destination.search,summary}));
      else sessionStorage.removeItem(key);
      sessionStorage.setItem(swapPreviewKey,JSON.stringify({path:destination.pathname,variant:destination.search,baseline:previous.search}));
    }catch{
      if(summary)invalidate('Cannot open the preview without tab storage.');
      swap['search-status'].textContent='Browser storage unavailable. The draft was not opened.';return;
    }
    location.assign(destination);
  }
  function clearSearch(){
    searchRun?.abort();searchRun=null;searchCandidates=null;
    swap['search-status'].textContent='';swap['search-result'].replaceChildren();
    swap['search-load'].disabled=!loadedPair||!swap['search-move'].value||
      (['sequence','survive'].includes(swap['search-goal'].value)&&((!swap['search-incoming'].value&&(swap['search-goal'].value==='sequence'||!betaLocal))||
        (swap['search-goal'].value==='survive'&&swap['search-incoming'].value===swap['search-move'].value)))||(!catalogPool()&&saved.length<2)||swapLocks().length===Object.keys(swapFields).length;
  }
  function fillSearchMoves(){
    const side=swap.side.value,defense=swap['search-goal'].value==='survive';
    const unit=values?.[side]?.find(row=>String(row.slot)===swap['search-slot'].value);
    const opponent=values?.[side==='a'?'b':'a']?.find(row=>String(row.slot)===swap['search-target'].value);
    const source=defense?opponent:unit,opts=options(),old=swap['search-move'].value;
    const choices=unit&&opponent?source.moves.filter(move=>matchupMove(source,defense?unit:opponent,move,opts))
      .map(move=>new Option(move.name,swapMoveKey(move))):[];
    swap['search-move'].replaceChildren(...(choices.length?choices:[new Option('No modeled attack','')]));
    if(choices.some(choice=>choice.value===old))swap['search-move'].value=old;
    repaintCombatPicker(swap['search-move']);
    const incoming=swap['search-incoming'],oldIncoming=incoming.value;
    incoming.closest('[data-lab-combat-picker]').hidden=!['sequence','survive'].includes(swap['search-goal'].value);
    const incomingChoices=unit&&opponent?opponent.moves.filter(move=>matchupMove(opponent,unit,move,opts))
      .map(move=>new Option(move.name,swapMoveKey(move))):[];
    if(betaLocal&&defense&&incomingChoices.length)incomingChoices.unshift(new Option('No second attack (optional)',''));
    incoming.replaceChildren(...(incomingChoices.length?incomingChoices:[new Option('No modeled attack','')]));
    if(incomingChoices.some(choice=>choice.value===oldIncoming))incoming.value=oldIncoming;
    repaintCombatPicker(incoming);
    clearSearch();
  }
  function fillSearch(){
    const side=swap.side.value;
    for(const [s,rows] of [[swap['search-slot'],values?.[side]],[swap['search-target'],values?.[side==='a'?'b':'a']]]){
      const old=s.value;
      s.replaceChildren(...(rows??[]).map(unit=>new Option(unit.name+' · slot '+unit.slot,String(unit.slot))));
      if([...s.options].some(row=>row.value===old))s.value=old;
      repaintCombatPicker(s);
    }
    fillSearchMoves();
  }
  function paintSearch(){
    if(!searchCandidates)return;
    const {before,opponent,goal,move,incoming,rows,rejected,failed,catalog,baseline,mode,conditions}=searchCandidates,opts=conditions?{...options(),conditionValues:conditions}:options(),defense=goal==='survive';
    if(goal==='sequence'){
      paintSequenceSearch(before,opponent,move,incoming,rows,{rejected,failed,catalog},opts);
      return;
    }
    const base=defense?matchupMove(opponent,before,move,opts):matchupMove(before,opponent,move,opts);
    const alternate=defense&&incoming?matchupMove(opponent,before,incoming,opts):null;
    let skippedDamage=0;
    const matches=rows.flatMap(({candidate,from,to,field,after})=>{
      const otherMove=defense?move:fixedMove(after,swapMoveKey(move));
      const variant=otherMove&&(defense?matchupMove(opponent,after,move,opts):matchupMove(after,opponent,otherMove,opts));
      if(goal!=='hit'&&base&&variant&&(!comparisonDamageReady(base)||!comparisonDamageReady(variant)))skippedDamage++;
      const result=fixedSwapThreshold(base,variant,goal,opts.hit);
      const other=alternate?matchupMove(opponent,after,incoming,opts):null;
      return result||(defense&&base&&variant)?[{candidate,from,to,field,result,base,variant,other}]:[];
    }).sort((a,b)=>Number(Boolean(b.result))-Number(Boolean(a.result))||
      ((b.result?.margin??0)-(a.result?.margin??0))||a.to.localeCompare(b.to));
    const cannotCompare=rows.filter(({after})=>!defense&&!fixedMove(after,swapMoveKey(move))).length;
    const scope=catalog?'Catalog page '+catalog.page+'/'+catalog.pages+' · '+catalog.items.length+' of '+catalog.total+' candidates this page'+
      (catalog.reservedCount?' · '+catalog.reservedCount+' reserved placements excluded':'')+' · ':'';
    swap['search-status'].textContent=scope+rows.length+' valid one-slot swaps · '+matches.filter(row=>row.result).length+' cross the threshold'+
      (cannotCompare?' · '+cannotCompare+' lose the fixed move':'')+(rejected?' · '+rejected+' not comparable or invalid':'')+
      (skippedDamage?' · '+skippedDamage+' with damage not verified':'')+(failed?' · '+failed+' could not load':'')+(failed||skippedDamage?'. Results incomplete.':'.');
    if(!matches.length){
      swap['search-result'].replaceChildren(dom('p',!rows.length?(catalog?'No comparable replacements on this catalog page. Check the filter or slot locks.':'Save a copy with one unlocked equipment, Esper or Vision Card replacement to search.'):
        skippedDamage?'No verified crossing. Missing inputs prevent checking damage thresholds for some swaps.':'No swap in this search crosses the threshold for the fixed attack.','formation-matchup-note'));
      return;
    }
    const list=dom('ul',null,'lab-swap-hits');
    for(const {candidate,from,to,field,result,base,variant,other} of matches){
      const notes=[...new Set([...base.assumptions,...variant.assumptions])];
      const detail=append(dom('details'),dom('summary','Forecast details'),dom('p',
        candidate.name+' · '+(comparisonDamageReady(base)&&comparisonDamageReady(variant)?format.format(base.damage)+' → '+format.format(variant.damage)+' damage on hit':'Damage not verified')+
        (notes.length?' · '+notes.join(' · '):'')+'.'));
      list.append(append(dom('li'),dom('strong',field+': '+from+' → '+to),dom('span',result?.headline??'No proven survival threshold crossed'),detail));
      if(alternate){
        const exact=(row)=>!Number.isFinite(row?.hp)||!comparisonDamageReady(row)||(row.survival??[]).length?'Unknown':
          format.format(row.hp-row.damage)+' HP margin';
        const signed=(row)=>comparisonDamageReady(row)?format.format(row.damage)+' damage on hit':'Damage not verified';
        const compare=(label,a,b)=>dom('p',label+': '+signed(a)+' / '+exact(a)+' before; '+signed(b)+' / '+exact(b)+' after.');
        detail.append(compare(move.name,base,variant),compare(incoming.name,alternate,other));
        if(other?.assumptions?.length||alternate.assumptions?.length)detail.append(dom('p','Second threat assumptions: '+[...new Set([...(alternate.assumptions??[]),...(other?.assumptions??[])])].join(' ')));
        if(!guided||!baseline.pinned){
          const tryButton=dom('button','Open as unsaved Formation draft');
          tryButton.type='button';tryButton.addEventListener('click',()=>openSwapPreview(candidate,baseline,mode));
          detail.append(tryButton);
        }
      }
    }
    swap['search-result'].replaceChildren(list);
  }
  function scenarioFor(unit,opponent,outgoing,incoming,opts){
    if(unit.approximateLoadout||opponent.approximateLoadout)return simultaneousLabGoals(null,null,null,opts.hit);
    const tempo=fixedSwapTempo(unit,unit,opponent)?.[0];
    const out=outgoing&&matchupMove(unit,opponent,outgoing,opts),inc=incoming&&matchupMove(opponent,unit,incoming,opts);
    return simultaneousLabGoals(tempo,inc,out,opts.hit);
  }
  function selectedSweepSaves(){
    const indices=[...new Set(sweep.picks.map(pick=>Number(pick.value)).filter(Number.isInteger))].filter(index=>index>0);
    const unique=new Map();
    for(const index of indices){
      const row=saved[index-1];
      if(row&&!unique.has(row.search))unique.set(row.search,row);
    }
    return [...unique.values()];
  }
  function clearSweep(){
    sweepRun?.abort();sweepRun=null;sweepRows=null;
    sweep.status.textContent='';sweep.results.replaceChildren();
    sweep.run.disabled=!swapReady||!swap.offense.value||!swap.defense.value||!selectedSweepSaves().length;
  }
  function fillSweep(){
    const side=swap.side.value,baseline=loadedPair?.pair[side==='a'?0:1];
    for(const pick of sweep.picks){
      const choices=saved.flatMap((row,i)=>row.search===baseline?.search?[]:[{name:row.name,value:String(i+1)}]);
      setSavedChoices(pick,choices);
    }
    clearSweep();
  }
  for(const pick of sweep.picks)pick.addEventListener('change',clearSweep);
  sweep.run.addEventListener('click',async()=>{
    if(!swapReady||!loadedPair)return;
    const requested=selectedSweepSaves(),{before,after,opponents}=swapReady,selected=opponents.find(unit=>String(unit.slot)===swap.target.value),
      outgoing=swap.offense.value,incoming=swap.defense.value;
    if(!requested.length||!selected||!outgoing||!incoming)return;
    clearSweep();
    const run=new AbortController();sweepRun=run;sweep.run.disabled=true;
    sweep.status.textContent='Loading saved matchups…';
    const rows=await Promise.all(requested.map(async record=>{
      try{
        const report=await swapRequest(record,'damage-inputs',loadedPair.mode,run.signal);
        const matches=(report.attackers??[]).filter(unit=>unit.id===selected.id);
        if(matches.length!==1)return {record,issue:matches.length?'More than one copy of '+selected.name:'No '+selected.name+' in this formation'};
        const opponent=matches[0],move=fixedMove(opponent,incoming);
        if(!move)return {record,issue:'The saved '+selected.name+' cannot use the selected incoming attack'};
        return {record,opponent,move,before,after,outgoing};
      }catch{return {record,issue:'Formation could not load'};}
    }));
    if(sweepRun!==run)return;
    sweepRun=null;sweepRows=rows;sweep.run.disabled=false;paintSweep();
  });
  function paintSweep(){
    if(!sweepRows)return;
    const opts=options();
    const rows=sweepRows.map(row=>{
      if(row.issue)return {...row,verdict:'unresolved'};
      const base=scenarioFor(row.before,row.opponent,fixedMove(row.before,row.outgoing),row.move,opts),
        outcome=scenarioFor(row.after,row.opponent,fixedMove(row.after,row.outgoing),row.move,opts);
      return {...row,verdict:outcome.verdict,base,outcome};
    });
    const counts=['fails','unresolved','passes'].map(verdict=>rows.filter(row=>row.verdict===verdict).length);
    sweep.status.textContent=counts[0]+' fail · '+counts[1]+' unresolved · '+counts[2]+' pass. No averages.';
    const list=dom('ul',null,'lab-swap-hits');
    const labels={fails:'Fails',unresolved:'Unresolved',passes:'Passes'};
    for(const row of rows.toSorted((a,b)=>Object.keys(labels).indexOf(a.verdict)-Object.keys(labels).indexOf(b.verdict))){
      const verdict=row.outcome?.tests,misses=verdict&&Object.entries(verdict).flatMap(([key,value])=>value===false?[{
        order:'acts after the opponent',survive:'is KO’d by the hit',response:'response misses the hit chance goal'}[key]]:[]);
      const label=row.issue?row.issue:misses.length?misses.join('; '):describeGoalResult(row.outcome,row.opponent);
      const details=row.base?append(dom('details'),dom('summary','Before / after'),
        dom('p','Baseline: '+describeGoalResult(row.base,row.opponent)+'.'),
        dom('p','Swap: '+describeGoalResult(row.outcome,row.opponent)+'.')):null;
      list.append(append(dom('li'),dom('strong',row.record.name+' · '+labels[row.verdict]),dom('p',label+'.'),...(details?[details]:[])));
    }
    sweep.results.replaceChildren(list);
  }
  function describeGoalResult(result,opponent){
    const before=result.tests.order===null?'Turn order unverified':result.tests.order?'Acts before '+opponent.name:'Acts after '+opponent.name;
    const survives=result.hp===null?'HP after hit unverified':result.hp<=0?'KO’d by the hit':format.format(result.hp)+' HP left';
    const response=(result.response===null?'Response damage not verified':format.format(result.response)+' damage')+(result.hit===null?' · Hit chance unknown':' · '+format.format(result.hit)+'% hit');
    return before+' · '+survives+' · '+response;
  }
  function paintSequenceSearch(before,opponent,move,incoming,rows,{rejected,failed,catalog},opts){
    const base=scenarioFor(before,opponent,move,incoming,opts);
    const evaluated=rows.map(row=>({...row,outcome:scenarioFor(row.after,opponent,
      fixedMove(row.after,swapMoveKey(move)),incoming,opts)}));
    const winners=evaluated.filter(row=>row.outcome.verdict==='passes')
      .sort((a,b)=>b.outcome.response-a.outcome.response||b.outcome.hp-a.outcome.hp||b.outcome.hit-a.outcome.hit||a.to.localeCompare(b.to));
    const none=evaluated.filter(row=>row.outcome.verdict==='unresolved').length;
    const counts=[catalog?'Catalog page '+catalog.page+'/'+catalog.pages+' · '+catalog.items.length+' of '+catalog.total+' candidates':null,winners.length+' meet all three',none?none+' unresolved':null,rejected?rejected+' not comparable or invalid':null,
      failed?failed+' could not load':null].filter(Boolean).join(' · ');
    swap['search-status'].textContent=counts+'.';
    const list=dom('ul',null,'lab-swap-hits');
    for(const row of winners.slice(0,3)){
      const tradeoffs=base.response===null?'':(' · '+(row.outcome.response-base.response>=0?'+':'')+
        format.format(row.outcome.response-base.response)+' response damage vs baseline');
      list.append(append(dom('li'),dom('strong',row.field+': '+row.from+' → '+row.to),
        dom('p',describeGoalResult(row.outcome,opponent)+tradeoffs)));
    }
    swap['search-result'].replaceChildren(dom('p','Baseline: '+describeGoalResult(base,opponent)+'.'),
      ...(winners.length?[list]:[dom('p','No checked replacement is verified to meet all three goals.')]),
      dom('p','Uses opening CT, HP after a landed hit and the fixed response at your hit goal. These are separate forecasts, not an executed sequence.','formation-matchup-note'));
  }
  for(const k of ['search-slot','search-target','search-goal'])swap[k].addEventListener('change',fillSearchMoves);
  for(const k of ['search-move','search-incoming'])swap[k].addEventListener('change',clearSearch);
  swap['search-source'].addEventListener('change',updateSwapPool);
  swap['search-query'].addEventListener('input',()=>{swap['search-page'].value='1';clearSearch();});
  swap['search-page'].addEventListener('change',clearSearch);
  swap['search-field'].addEventListener('change',()=>{swap['search-page'].value='1';clearSearch();});
  swap['search-reserve'].addEventListener('change',()=>{swap['search-page'].value='1';clearSearch();});
  for(const input of document.querySelectorAll('[data-lab-swap-lock]'))input.addEventListener('change',()=>{swap['search-page'].value='1';clearSearch();});
  swap['search-load'].addEventListener('click',async()=>{
    if(!loadedPair||!values)return;
    const side=swap.side.value,baseline=loadedPair.pair[side==='a'?0:1],{mode}=loadedPair;
    const goal=swap['search-goal'].value,before=values[side].find(unit=>String(unit.slot)===swap['search-slot'].value),
      opponent=values[side==='a'?'b':'a'].find(unit=>String(unit.slot)===swap['search-target'].value);
    if(!before||!opponent)return;
    const move=fixedMove(goal==='survive'?opponent:before,swap['search-move'].value);
    const incoming=['sequence','survive'].includes(goal)?fixedMove(opponent,swap['search-incoming'].value):null;
    if(!move||((goal==='sequence'||goal==='survive'&&!betaLocal)&&!incoming)||(goal==='survive'&&incoming&&swapMoveKey(move)===swapMoveKey(incoming)))return;
    clearSearch();
    const intent=focusedSwapThreat;const conditions=intent?.pair===loadedPair&&intent.side===side&&intent.slot===String(before.slot)&&intent.target===String(opponent.slot)&&intent.key===swapMoveKey(move)?intent.conditions:null;
    const run=new AbortController();searchRun=run;swap['search-load'].disabled=true;
    const {signal}=run, rows=[];
    let rejected=0,failed=0,catalog=null;
    try{
      const locks=swapLocks(),reserve=swap['search-reserve'].checked;
      swap['search-status'].textContent=catalogPool()?'Finding eligible catalog records…':'Checking saved variants…';
      const left=await swapRequest(baseline,'party-export',mode,signal);
      let candidates=saved.filter(row=>row.search!==baseline.search);
      if(catalogPool()){
        catalog=await swapRequest(baseline,'trial-candidates',mode,signal,{inspect:before.slot,
          'locked-slots':locks.join(','),'reserve-teammates':reserve?'1':'0','trial-field':swap['search-field'].value,
          page:swap['search-page'].value||1,q:swap['search-query'].value});
        swap['search-page'].value=String(catalog.page);
        swap['search-page'].max=String(catalog.pages);
        candidates=catalog.items.map(choice=>({name:choice.name+(choice.profile?' · '+choice.profile:''),choice,
          search:catalogSwapSearch(baseline.search,before.slot,choice)}));
        swap['search-status'].textContent='Checking '+candidates.length+' catalog replacements…';
      }
      const baseChecks=new Map();
      const validate=async candidate=>{
        try{
          const right=await swapRequest(candidate,'party-export',mode,signal);
          let change;
          try{change=validateSingleLoadoutSwap(left,right,baseline.search,candidate.search);}catch{rejected++;return;}
          if(!Object.hasOwn(swapFields,change.field)||change.slot!==before.slot||locks.includes(change.field)||reserve&&swapUsesReservedGear(left,change)){rejected++;return;}
          const args={inspect:change.slot,'trial-field':change.field};
          if(!baseChecks.has(change.field))baseChecks.set(change.field,swapRequest(baseline,'catalog-trial',mode,signal,args));
          const [baseCheck,trial,forecast]=await Promise.all([baseChecks.get(change.field),
            swapRequest(candidate,'catalog-trial',mode,signal,args),swapRequest(candidate,'damage-inputs',mode,signal)]);
          const after=forecast.attackers?.find(unit=>unit.slot===change.slot);
          const from=baseCheck.slots.find(unit=>unit.number===change.slot)?.items[change.field];
          const to=trial.slots.find(unit=>unit.number===change.slot)?.items[change.field];
          if(!after||after.id!==before.id||after.approximateLoadout||before.approximateLoadout||
            baseCheck.errors.length||trial.errors.length||!from||!to){rejected++;return;}
          rows.push({candidate,from,to:to+(candidate.choice?.profile?' · '+candidate.choice.profile:''),field:change.label,after});
        }catch(error){if(error.name!=='AbortError')failed++;}
      };
      for(let i=0;i<candidates.length&&!signal.aborted;i+=3)await Promise.all(candidates.slice(i,i+3).map(validate));
      if(searchRun!==run)return;
      searchCandidates={before,opponent,goal,move,incoming,rows,rejected,failed,catalog,baseline,mode,conditions};paintSearch();
    }catch(error){
      if(searchRun===run&&error.name!=='AbortError')swap['search-status'].textContent=error.message;
    }finally{
      if(searchRun===run){searchRun=null;swap['search-load'].disabled=false;}
    }
  });
  const gearPanel=el('[data-lab-gear-match]'),gearResult=el('[data-lab-gear-result]');
  let gearRun=null,gearKey='';
  function clearGearMatch(){
    gearKey='';gearRun?.abort();gearRun=null;gearPanel.hidden=true;gearResult.replaceChildren();
  }
  const gearText=(headline,detail)=>gearResult.replaceChildren(dom('strong',headline),dom('p',detail));
  function fixedGearExchange(before,after,foe,opts){
    if([before,after,foe].some(row=>!row||row.approximateLoadout))return null;
    const verified=(actor,target,inputs)=>actor.moves.flatMap(move=>{
      const row=matchupMove(actor,target,move,inputs);
      return comparisonDamageReady(row)&&Number.isFinite(row.hit?.value)?[{move,row}]:[];
    }).sort((a,b)=>(expectedMatchupDamage(b.row)??-1)-(expectedMatchupDamage(a.row)??-1)||b.row.damage-a.row.damage);
    const replyOpts={...opts,typeLinks:0,elementLinks:0,skipBarrier:false,skipReraise:false,skipCourage:false};
    const main=verified(before,foe,opts)[0], response=verified(foe,before,replyOpts)[0];
    if(!main||!response)return null;
    const attack=fixedMove(after,swapMoveKey(main.move));
    if(!attack)return null;
    const offense=[main.row,matchupMove(after,foe,attack,opts)],defense=[response.row,matchupMove(foe,after,response.move,replyOpts)];
    const verdict=matchupGearVerdict(offense,defense,fixedSwapTempo(before,after,foe),opts.hit);
    return verdict?{...verdict,offense,defense,main:main.move.name,response:response.move.name}:null;
  }
  async function paintGearMatch(){
    const [side,slot]=target.value.split(':'), pair=loadedPair, foe=values?.b?.find(row=>String(row.slot)===slot);
    if(!pair||side!=='b'||!foe||!freshness.hidden||!form.checkValidity()){clearGearMatch();return;}
    const baseline=pair.pair[0],opts=options(true),key=JSON.stringify([pair.mode,...pair.pair.map(x=>[x.formation,x.search]),target.value,opts]);
    if(key===gearKey)return;
    clearGearMatch();gearKey=key;gearPanel.hidden=false;
    if(baseline.formation==='/wbel/formation'){gearText('No WBEL gear recommendation','Check the event\u2019s gear rules before swapping. This forecast does not verify WBEL gear legality.');return;}
    if(!opts.defenses){gearText('No gear recommendation with kit defenses off','Enable supported kit defenses in Comparison settings before judging a swap.');return;}
    gearText('Checking gear against '+foe.name,'Your formations stay unchanged.');
    const run=new AbortController();gearRun=run;const {signal}=run;
    const call=(item,view,extra)=>swapRequest(item,view,pair.mode,signal,extra);
    try{
      const [pool,left]=await Promise.all([call(baseline,'matchup-gear'),call(baseline,'party-export')]);
      if(pool.archiveSha256!==left.archiveSha256||baseline.archiveSha256&&pool.archiveSha256!==baseline.archiveSha256)
        throw Error('Refresh Formation A before comparing gear.');
      const holds=[],results=[];let checked=0,unresolved=0;
      for(const item of pool.findings){
        if(signal.aborted)return;
        const before=values.a.find(row=>row.slot===item.slot);
        if(!before)continue;
        if(item.holders.some(row=>row.slot===item.slot))continue;
        const donor=item.holders[0];
        if(donor&&(!item.placements.length||item.holders.length!==1)){holds.push(item.name+' stays on '+donor.name+'.');continue;}
        let donorProven=false;
        for(const slotChoice of item.placements){
          const {field,from}=slotChoice;
          try{
            const existingKey=(item.slot===1?'':'p'+item.slot+'-')+field;
            const params=new URLSearchParams(catalogSwapSearch(baseline.search,item.slot,{field,id:item.id}));
            const prior=new URLSearchParams(baseline.search);
            if(donor){
              const donorKey=(donor.slot===1?'':'p'+donor.slot+'-')+donor.field;
              if(prior.get(donorKey)!==item.id)throw Error('Exact wearer unavailable');
              for(const suffix of ['','-tier','-type','-observed']){
                if(suffix&&prior.has(donorKey+suffix))params.set(existingKey+suffix,prior.get(donorKey+suffix));
                params.delete(donorKey+suffix);
              }
            }
            const candidate={...baseline,search:'?'+params};
            const args={inspect:item.slot,'trial-field':field};
            const [trial,wire,report]=await Promise.all([call(candidate,'catalog-trial',args),call(candidate,'party-export'),call(candidate,'damage-inputs')]);
            if(trial.errors.length||report.unresolvedSlots?.length||wire.archiveSha256!==left.archiveSha256)throw Error('Illegal or unidentified replacement');
            if(!donor)validateSingleLoadoutSwap(left,wire,baseline.search,candidate.search);
            const beforeWire=left.members.find(row=>row.slot===item.slot),afterWire=wire.members.find(row=>row.slot===item.slot);
            if(beforeWire?.loadout?.[field]!==from.id||afterWire?.loadout?.[field]!==item.id)throw Error('Wrong replacement');
            const after=report.attackers.find(row=>row.slot===item.slot&&row.id===before.id);
            const otherSlots=values.a.filter(row=>row.slot!==item.slot&&row.slot!==donor?.slot);
            if(otherSlots.some(row=>!same(row,report.attackers.find(next=>next.slot===row.slot))))
              throw Error('The gear changes an additional teammate; that impact was not verified.');
            const outcome=fixedGearExchange(before,after,foe,opts);
            if(!outcome){unresolved++;continue;}
            checked++;
            if(donor){
              const donorBefore=values.a.find(row=>row.slot===donor.slot),donorAfter=report.attackers.find(row=>row.slot===donor.slot&&row.id===donorBefore?.id);
              const donorWire=wire.members.find(row=>row.slot===donor.slot);
              if(donorWire?.loadout?.[donor.field])throw Error('Wearer was not modeled without the item');
              const consequence=fixedGearExchange(donorBefore,donorAfter,foe,opts);
              const keepsMoves=donorBefore?.moves.every(move=>fixedMove(donorAfter??{moves:[]},swapMoveKey(move)));
              if(!consequence||consequence.loss||!keepsMoves||
                !same(donorBefore.kit,donorAfter.kit)||!same(donorBefore.offense,donorAfter.offense))continue;
              donorProven=true;
            }
            if(outcome.win)results.push({item,from,field,before,donor,...outcome});
          }catch(error){if(error.name==='AbortError')return;unresolved++;}
        }
        if(donor&&!donorProven)holds.push(item.name+' stays on '+donor.name+'; the move has no proven benefit that justifies what the wearer could lose.');
      }
      if(gearRun!==run||!freshness.hidden||loadedPair!==pair)return;
      results.sort((a,b)=>b.win.priority-a.win.priority||b.win.margin-a.win.margin||a.downside.length-b.downside.length);
      const best=results[0],scope=checked+' checked vs. '+foe.name+(unresolved?' / '+unresolved+' unresolved':'')+'.';
      if(!best){gearText('Keep your current gear',!pool.findings.length?'No team-specific gear entries to compare.':checked?'No checked swap improved a hit, KO, survival, or readiness breakpoint.':'No like-for-like replacement could be verified.');
        if(holds.length)gearResult.append(dom('p',holds[0]));
        if(checked||unresolved)gearResult.append(dom('small',scope));return;}
      const art=(item)=>{const node=dom('span',null,'lab-gear-item');if(item.art){const image=dom('img');image.src=item.art;image.alt='';image.width=image.height=30;node.append(image);}node.append(dom('span',item.name));return node;};
      const glyph=dom('span','\u2192');glyph.setAttribute('aria-hidden','true');
      const swapRow=append(dom('div',null,'lab-gear-item-row'),art(best.from),glyph,art(best.item));
      const fmt=(n,suffix='')=>format.format(n)+suffix;
      const numbers=(label,pair,value,suffix='')=>label+' '+fmt(value(pair[0]),suffix)+' \u2192 '+fmt(value(pair[1]),suffix);
      const losses=best.downside.map(([label,a,b,,suffix])=>label+' '+fmt(a,suffix)+' \u2192 '+fmt(b,suffix));
      const detail=append(dom('details'),dom('summary','Forecast inputs and trade-offs'),
        append(dom('p'),dom('strong',best.main),dom('span',': '+numbers('damage',best.offense,row=>row.damage)+'; '+numbers('hit',best.offense,row=>row.hit.value,'%')+'.')),
        append(dom('p'),dom('strong',best.response),dom('span',': '+numbers('incoming damage',best.defense,row=>row.damage)+'; '+numbers('HP after hit',best.defense,row=>row.hp-row.damage)+'.')),
        dom('p',(losses.length?'Gives up: '+losses.join('; ')+'.':'No loss on the checked attacks or opening pace.')+' '+scope+' Uses supported kit defenses; ally buff timing and action choices are not simulated.'),
        ...(best.donor?[dom('p','Tested with '+best.donor.name+' unequipping '+best.item.name+'. No modeled loss on the checked reply or outgoing attack; other effects may differ.')]:[]));
      const firstLoss=losses.length?dom('p','Trade-off: '+losses[0]+'.'):null;
      gearResult.replaceChildren(dom('strong',best.before.name+' vs. '+foe.name+': '+best.win.headline),swapRow,...(firstLoss?[firstLoss]:[]),detail);
    }catch(error){
      if(gearRun===run&&error.name!=='AbortError')gearText('No verified gear recommendation',error.message);
    }finally{if(gearRun===run)gearRun=null;}
  }
  function paintOpponentAnswers(){
    if(trainingAnswers)trainingAnswers.hidden=true;
    if(!answersSection||!values?.a?.length||!values?.b?.length||!freshness?.hidden){
      if(answersSection)answersSection.hidden=true;return;
    }
    const findings=exactOpponentAnswers(values.a,values.b);
    const rows=findings.map(({enemy,slot,source,skill,hostile,answers})=>{
      const dedup=answers.map(({ally,move,rule,seal,guarded})=>{
        const operation=seal?'Seal '+(matchupRemovalNames[rule.effect]||'Barrier Break'):matchupRemovalNames[rule.effect];
        const scope=rule.scope==='physical'?' (physical barriers only)':rule.scope==='magical'?' (magic barriers only)':'';
        return ally+' — '+move+': '+operation+scope+
          (rule.timing==='before'?' before damage on contact':' on hit')+
          (seal&&rule.turns?' for '+rule.turns+' turns.':'.')+
          (seal?' Prevents removal; does not remove an existing defense.':'')+
          (guarded?' Target has recorded Dispel protection; it may block this.':'')+
          (rule.conditional?' Archive condition or proc chance applies.':'');
      });
      const matched=values.b.find(unit=>unit.slot===slot&&unit.name===enemy);
      return append(dom('article',null,'lab-decision'),append(dom('h3'),matched?name(matched):dom('span',enemy),dom('small','Slot '+slot)),append(dom('p'),dom('span',hostile?'Recorded attack':'Recorded kit effect','lab-answer-chip'),dom('span',skill+' — '+source)),
        dedup.length?append(dom('ul'),...dedup.map(x=>dom('li',x))):dom('p','No verified answer to this effect in Formation A’s loaded attacks.'));
    });
    answersResults.replaceChildren(
      dom('p','Formation B’s recorded kit effects and matching Formation A attacks. These are possible interactions, not active buffs or guaranteed hits.'),
      ...(opponentPartial?[dom('p','Partial evidence: some opponent slots or forecast data were unavailable.')]:[]),
      ...(rows.length?rows:[dom('p','No supported effect-and-answer evidence was found for these units. This does not rule out other threats.')]));
    answersSection.hidden=false;
    if(trainingAnswers)trainingAnswers.hidden=false;
  }
  function paint(){
    const opts=options();
    el('[data-lab-settings-summary]').textContent='Forecast setup: '+field('mode').dataset.choiceLabel+' · '+field('facing').dataset.choiceLabel+' attack · '+(opts.defenses?'Kit defenses assumed active':'Kit defenses off')+(Number.isInteger(opts.panelDistance)?' · '+opts.panelDistance+' panels apart':' · Panel distance not set')+' · Goals: '+format.format(opts.damage)+' damage / '+opts.hit+'% hit · Ranked by '+field('rank').dataset.choiceLabel.toLowerCase();
    const omissions=[...new Set([...values.a,...values.b].flatMap(row=>row.forecastOmissions??[]))];
    const context=el('[data-lab-forecast-omissions]');
    context.hidden=!omissions.length;
    context.textContent=omissions.length?'Excluded from the forecast and Map Browser simulation · '+omissions.join(' · '):'';
    paintOpponentAnswers();allPairs(opts);renderFinishers();paintSwap();paintSearch();paintSweep();void paintGearMatch();
  }
  const practiceSideName=side=>side===a?'A':'B';
  const practiceSidesAvailable=()=>fromBenchmark?[]:[a,b].filter(side=>
    (!fromMap||returnedPractice.has(side))&&(!side.value||side.value===practiceValue));
  const practiceCap=()=>field('mode').value==='1'?5:3;
  function paintPractice(){
    const available=practiceSidesAvailable();
    if(!available.includes(editSide))editSide=null;
    quick.hidden=!available.length;
    practiceSides.replaceChildren(...(available.length===2?available.map(side=>{
      const control=dom('button','Formation '+practiceSideName(side));control.type='button';
      control.setAttribute('aria-pressed',String(editSide===side));
      control.addEventListener('click',()=>{editSide=side;paintPractice();});return control;
    }):[]));
    const side=editSide??available[0],units=practice.get(side)??[];
    const cap=field('mode').value==='1'?5:3;
    el('[data-lab-practice-side-description]').textContent=side?'Practice lineup for Formation '+practiceSideName(side)+'.'+
      (units.length>cap?' Only the first '+cap+' slots are used in this mode.':''):'';
    practiceEdit.hidden=!editSide;
    clearOpponent.hidden=!units.length;
    practiceList.replaceChildren(...units.map(unit=>{
      const remove=dom('button','Remove '+unit.name);remove.type='button';
      remove.addEventListener('click',()=>setPractice(side,units.filter(x=>x.id!==unit.id)));
      return append(dom('li'),dom('span',unit.name+' '),remove);
    }));
    opponentPick.disabled=units.filter((unit,i)=>(unit.practiceSlot??i+1)<=cap).length>=cap;
    if(practiceUnits){
      const unpicked=practiceUnits.filter(unit=>!units.some(pick=>pick.id===unit.id));
      const caption=opponentPick.disabled?'All practice slots are filled.':'Choose a playable unit';
      opponentPick.replaceChildren(new Option(caption,''),...unpicked.map(unit=>new Option(unit.name+(unit.mainJob?' · '+unit.mainJob:''),unit.id)));
      repaintCombatPicker(opponentPick);
    }
  }
  function setPractice(side,units){
    if(!side||side.value&&side.value!==practiceValue)return;
    if(returnedPractice.has(side)){
      units=units.map((unit,i)=>({...unit,practiceSlot:unit.practiceSlot??i+1}))
        .sort((left,right)=>left.practiceSlot-right.practiceSlot);
      if(baselineNotice)baselineNotice.textContent=field('mode').value===scenario.mode?
        'Practice lineup edited. Unchanged units keep their starting tiles on this map. New or replaced units need a starting tile.':
        'Practice lineup edited. Switch back to the original battle mode to keep the unchanged starting tiles.';
    }
    if(units.length)practice.set(side,units);else practice.delete(side);
    side.value=units.length?practiceValue:'';repaintSaved(side);void load();
  }
  async function loadPracticeRoster(){
    if(practiceUnits)return practiceUnits;
    if(!rosterPending)rosterPending=fetch('/party-formation?view=matchup-opponent-roster').then(async response=>{
      const data=response.ok?await response.json():null;
      if(!data?.units?.length)throw Error('Roster unavailable');
      return practiceUnits=data.units;
    }).finally(()=>{rosterPending=null;});
    return rosterPending;
  }
  async function openPractice(generate){
    const side=editSide??practiceSidesAvailable()[0];
    if(!side||!practiceSidesAvailable().includes(side))return;
    const attempt=++practiceAttempt;
    editSide=side;paintPractice();practiceStatus.textContent='Loading playable units…';
    try{
      const units=await loadPracticeRoster();
      if(attempt!==practiceAttempt||editSide!==side||side.value&&side.value!==practiceValue)return;
      if(generate){
        const starter=buildPracticeStarter(units);
        if(!starter){practiceStatus.textContent='No three-unit starter shares a recorded job group. Pick units instead.';return;}
        setPractice(side,starter.units);
        practiceStatus.textContent='Editable starter · '+starter.group+' job group. No gear or cards are assigned.';
      }else{
        paintPractice();practiceStatus.textContent='Choose one or more units to compare.';
        opponentPick.parentElement.querySelector('input[type=search]')?.focus();
      }
    }catch{if(attempt===practiceAttempt)practiceStatus.textContent='Couldn’t load playable units. Try again.';}
  }
  el('[data-lab-pick-lineup]')?.addEventListener('click',()=>void openPractice(false));
  el('[data-lab-generate-lineup]')?.addEventListener('click',()=>void openPractice(true));
  opponentPick?.addEventListener('change',()=>{
    const unit=practiceUnits?.find(row=>row.id===opponentPick.value);
    const units=practice.get(editSide)??[];
    const cap=practiceCap(),used=new Set(units.map((row,i)=>row.practiceSlot??i+1));
    const slot=Array.from({length:cap},(_,i)=>i+1).find(i=>!used.has(i));
    if(unit&&editSide&&slot&&!units.some(row=>row.id===unit.id)){
      setPractice(editSide,[...units,returnedPractice.has(editSide)?{...unit,practiceSlot:slot}:unit]);
      const search=opponentPick.parentElement.querySelector('input[type=search]:not([hidden])');
      (search??clearOpponent).focus();
    }
  });
  clearOpponent?.addEventListener('click',()=>{if(editSide)setPractice(editSide,[]);});
  async function load(followRefresh=false,explicitPair=null){
    if(!followRefresh&&freshness)freshness.hidden=true;
    let liveSearch=null;try{liveSearch=currentFormationSearch(localStorage);}catch{}
    paintPractice();
    const picks=[a,b].map(pairPick);
    const usesPractice=picks.some(row=>row?.practice);
    if(benchmarkSave)benchmarkSave.disabled=usesPractice;
    const pair=explicitPair??picks.map(row=>row?.live?(liveSearch?{name:'Current Formation',search:liveSearch,live:true}:null):row);
    const mode=field('mode').value;
    const request=JSON.stringify([mode,...picks.map((row,i)=>[pinKey(row),pair[i]?.search])]);
    if(followRefresh&&!explicitPair&&request===lastRequest)return;
    const selectedTarget=target.value,[targetSide,targetSlot]=selectedTarget.split(':');
    const oldTargetUnit=values?.[targetSide]?.find(row=>String(row.slot)===targetSlot);
    clearGearMatch();
    const openMove=openMatchupMove(finishers,followRefresh);
    const oldMoveIdentity=openMove?JSON.parse(openMove):null;
    const attackerSide=targetSide==='a'?'b':'a';
    const oldMoveAttacker=oldMoveIdentity&&values?.[attackerSide]?.find(row=>row.id===oldMoveIdentity[1]&&row.slot===oldMoveIdentity[0]);
    const index=++token;inflight?.abort();lastRequest=request;
    if(!followRefresh||!values){
      values=null;loadedPair=null;board.hidden=true;
      el('[data-lab-members=a]').replaceChildren();el('[data-lab-members=b]').replaceChildren();
    }
    resetSwap();clearSearch();
    if(answersSection)answersSection.hidden=true;
    if(!pair[1])warnEnemy(missingEnemy);
    else if(!pair[0])warnEnemy('Enemy selected. Load Formation A to compare against it.',a,'Load your formation');
    else if(!loadedPair)warnEnemy('Loading the enemy formation…',b,'Choose a different enemy');
    if(mapButton)mapButton.disabled=true;
    if(!usesPractice)try{
      const prior=JSON.parse(sessionStorage.getItem(preferredKey)||'[]');
      const kept=Array.isArray(prior)?prior:[];
      sessionStorage.setItem(preferredKey,JSON.stringify(picks.map((row,i)=>row?.pinned?(kept[i]||''):pinKey(row))));
    }catch{}
    if(picks.some(row=>row?.pinned&&row.mode!==mode)){
      status.textContent='The pinned baseline uses a different battle mode. Restore its mode or choose another formation.';
      values=null;loadedPair=null;board.hidden=true;warnEnemy('Both sides must use the same battle mode before the enemy can load.');return;
    }
    if(!pair.every(Boolean)){
      status.textContent=picks.some((row,i)=>row?.live&&!pair[i])?'No current Formation. Build a team in Formation Builder to resume.':'Choose a formation on each side.';
      values=null;loadedPair=null;board.hidden=true;
      el('[data-lab-members=a]').replaceChildren();el('[data-lab-members=b]').replaceChildren();
      return;
    }
    status.textContent='Loading both formations…';inflight=new AbortController();
    try{
      const reports=await Promise.all(pair.map(async(row)=>{
        if(row.archiveSha256){
          const wire=await swapRequest(row,'party-export',mode,inflight.signal);
          if(wire.archiveSha256!==row.archiveSha256)throw Error('Archive data changed. Refresh from Formation before comparing.');
        }
        const params=new URLSearchParams(row.search);params.set('view','damage-inputs');params.set('mode',mode);params.delete('style');
        if(row.pinned)params.set('lab-loadout','1');
        const r=await fetch('/party-formation?'+params,{signal:inflight.signal});if(!r.ok)throw Error('Formation could not load');
        return r.json();
      }));
      if(index!==token)return;
      if(explicitPair){
        checkPinnedFreshness();
        if(!refreshPair||refreshPair.some((row,i)=>row.search!==explicitPair[i].search)){
          if(mapButton&&loadedPair)mapButton.disabled=false;
          status.textContent='The saved formation changed again. Recalculate when ready.';return;
        }
        if(reports.some(report=>!(report.attackers??[]).length||report.unresolvedSlots?.length))throw Error('An exact formation could not resolve.');
      }
      values=Object.fromEntries(['a','b'].map((key,i)=>[key,reports[i].attackers??[]]));
      if(!values.a.length||!values.b.length){status.textContent='At least one slot must resolve on each side in this battle mode.';warnEnemy(!values.b.length?'No enemy slots resolved. Choose another Formation B.':'No Formation A slots resolved. Choose another Formation A.',values.b.length?a:b,values.b.length?'Load your formation':'Load enemy formation');values=null;loadedPair=null;board.hidden=true;return;}
      for(const key of ['a','b']){
        const box=el('[data-lab-members='+key+']');box.replaceChildren();
        for(const u of values[key])box.append(append(dom('article',null,'lab-team-member'),
          append(dom('h3',null,'lab-team-member-title'),name(u)),dom('p',stats(u),'lab-team-member-stats')));
      }
      target.replaceChildren(...['a','b'].map(key=>{
        const g=dom('optgroup');g.label=sideShort(key)+' · '+sideOwnership(key)+' · '+pair[key==='a'?0:1].name;
        g.append(...values[key].map(u=>new Option(u.name+(Number.isFinite(u.stats.hp)?' · '+format.format(u.stats.hp)+' HP':''),unitKey(key,u))));
        return g;
      }));
      target.value=unitKey('b',values.b[0]); // Keep the initial KO target on the opponent.
      const newPair=setups.usePair(pair,mode);
      const followedTarget=followRefresh&&targetSide&&followFormationMember(oldTargetUnit,values[targetSide]??[]);
      if(followedTarget)target.value=unitKey(targetSide,followedTarget);
      else if(!newPair&&[...target.options].some(o=>o.value===selectedTarget))target.value=selectedTarget;
      repaintCombatPicker(target);
      if(benchmarkToRestore&&[...target.options].some(option=>option.value===benchmarkToRestore.target)){
        target.value=benchmarkToRestore.target;repaintCombatPicker(target);
      }
      showTargetSetup();
      if(benchmarkToRestore){
        for(const key of benchmarkFields){
          const input=field(key), val=benchmarkToRestore.inputs[key];
          if(input.type==='checkbox'&&typeof val==='boolean')input.checked=val;
          else if(typeof val==='string'&&val.length<=16){
            const choices=[...input.closest('[data-lab-choice-group]')?.querySelectorAll('[data-lab-value]')??[]];
            if(choices.length&&!choices.some(button=>button.dataset.labValue===val))continue;
            input.value=val;
            for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.labValue===val));
          }
        }
        rememberTargetSetup();
        for(const [condition,value] of Object.entries(benchmarkToRestore.conditions??{})){
          if(/^[a-zA-Z][a-zA-Z0-9_-]{0,60}$/.test(condition)&&(typeof value==='boolean'||Number.isFinite(value)||typeof value==='string'&&/^[a-z0-9_+.-]{0,24}$/i.test(value)))
            setups.saveCondition(target.value,benchmarkToRestore.move,condition,value);
        }
      }
      const unavailable=reports.flatMap((r,i)=>(r.unresolvedSlots??[]).map(n=>['A','B'][i]+' slot '+n));
      status.textContent=unavailable.length?'Unavailable slots: '+unavailable.join(', ')+'.':usesPractice?'Comparing with an unequipped practice lineup. Your formations are unchanged. Open this exact lineup in Map Browser, or choose saved formations to save a benchmark.':pair.some(row=>row.live)?'Following Current Formation. Saved teams are unchanged.':'Using all occupied slots from the two saved formations.';
      opponentPartial=Boolean(reports[1].unresolvedSlots?.length||values.b.some(row=>row.forecastOmissions?.length));
      loadedPair={pair,mode};paintPinnedGear();warnEnemy();
      if(explicitPair)fill();
      checkPinnedFreshness();fillSwap();
      if(mapButton)mapButton.disabled=false;
      board.hidden=false;paintQuickRoster();if(form.checkValidity())paint();
      if(betaAction){
        const attacker=values.a.find(row=>String(row.slot)===betaAction.slot);
        const moves=attacker?.moves?.filter(move=>move.id===betaAction.id)||[];
        const key=moves.length===1?conditionMoveKey(attacker,moves[0]):null;
        const line=key&&[...finishers.querySelectorAll('details[data-lab-move]')].find(x=>x.dataset.labMove===key);
        if(line){line.open=true;if(line.parentElement.tagName==='DETAILS')line.parentElement.open=true;}
        else status.textContent+=' Requested action was not found uniquely in this matchup; no other action was substituted.';
        sessionStorage.removeItem(scope+'beta:lab-action');betaAction=null;
      }
      if(benchmarkToRestore){
        const saved=benchmarkToRestore;benchmarkToRestore=null;
        const line=target.value===saved.target&&[...finishers.querySelectorAll('details[data-lab-move]')].find(row=>row.dataset.labMove===saved.move);
        if(line&&!unavailable.length){
          line.open=true;if(line.parentElement.tagName==='DETAILS')line.parentElement.open=true;
          benchmarkStatus.textContent='Benchmark reopened with its exact attack and '+(saved.inputs.panelDistance?'saved panel distance.':'unknown panel distance.');
        }else benchmarkStatus.textContent='Benchmark needs review: exact selected attack, target or formation could not be resolved.';
      }
      const nextMoveAttacker=oldMoveAttacker&&followFormationMember(oldMoveAttacker,values[attackerSide]??[]);
      if(followedTarget&&nextMoveAttacker){
        const nextMoveKey=JSON.stringify([nextMoveAttacker.slot,nextMoveAttacker.id,oldMoveIdentity[2]]);
        const line=[...finishers.querySelectorAll('details[data-lab-move]')].find(row=>row.dataset.labMove===nextMoveKey);
        if(line){line.open=true;if(line.parentElement.tagName==='DETAILS')line.parentElement.open=true;}
      }
    }catch(err){if(index===token&&err.name!=='AbortError'){lastRequest='';if(!loadedPair)warnEnemy('Enemy formation could not load. Choose a formation again.');if(mapButton&&loadedPair)mapButton.disabled=false;status.textContent=explicitPair?'Recalculation failed. Last measured report retained. Try Recalculate again.':'Couldn’t load those formations. Try selecting them again.';}}
  }
  mapButton?.addEventListener('click',()=>{
    if(!values||!loadedPair)return;
    const mapHref=form.dataset.labMapReturn;
    if(!mapHref){status.textContent='Choose a valid map before opening formations in Map Browser.';return;}
    let sent=false;
    try{
      const prior=returnRoster&&readMatchupScenario(sessionStorage,exactMap);
      const next={v:1,map:exactMap||null,mode:loadedPair.mode,pair:loadedPair.pair};
      sent=writeMatchupMapHandoff(sessionStorage,loadedPair.pair,values,loadedPair.mode);
      if(sent)sent=writeMatchupScenario(sessionStorage,next);
      if(sent){
        const sources=writeMapTurnSources(sessionStorage,loadedPair.pair,loadedPair.mode);
        if(loadedPair.pair.some(row=>row.practice))sent=sources;
      }
      if(sent&&prior&&JSON.stringify(prior)===JSON.stringify(scenario))
        carryPracticeMapPlacements(sessionStorage,prior,returnRoster,next,readMatchupMapHandoff(sessionStorage));
    }catch{}
    if(!sent){status.textContent='Couldn’t send formations to the map in this browser. Your saves are unchanged.';return;}
    const destination=new URL(mapHref,location.origin);
    destination.searchParams.set('from','map-scenario');
    location.assign(destination.pathname+destination.search+destination.hash);
  });
  form.addEventListener('submit',e=>e.preventDefault());
  form.addEventListener('input',e=>{if(e.target.type==='number'&&e.target.name&&benchmarkFields.includes(e.target.name))clearGearMatch();});
  resetSetup?.addEventListener('click',()=>{
    if(!values)return;
    setups.clear(target.value);showTargetSetup();renderFinishers();void paintGearMatch();
  });
  form.addEventListener('change',e=>{
    if(e.target===saveQuery)return;
    if(e.target===field('mode')){
      if(!fromFormation&&['1','4'].includes(e.target.value))try{sessionStorage.setItem(modeKey,e.target.value);}catch{}
      load();
    }else if(e.target===a||e.target===b)load();
    else if(values){
      if(e.target===target){showTargetSetup();renderFinishers();void paintGearMatch();}
      else if([...finisherChainFields,...finisherDefenseFields].includes(e.target.name)){
        rememberTargetSetup();renderFinishers();void paintGearMatch();
      }else if(form.checkValidity())paint();
    }
  });
  const followsCurrent=()=>a.value===liveValue||b.value===liveValue;
  window.addEventListener('storage',e=>{
    if(e.key===formationTemplateKey||e.key===null){if(pinnedComparison())checkPinnedFreshness();else{fill();void load();}}
    else if(e.key===currentFormationStorageKey&&followsCurrent())void load(true);
  });
  window.addEventListener('pageshow',()=>{if(followsCurrent())void load(true);else checkPinnedFreshness();});
  fill(Boolean(baseline||scenario));
  let initialMode=scenario?.mode??baseline?.mode;
  if(!fromFormation&&!fromMap&&!fromBenchmark)try{initialMode=sessionStorage.getItem(modeKey);}catch{}
  if(['1','4'].includes(initialMode)){
    const input=field('mode'),group=input.closest('[data-lab-choice-group]');
    const choice=[...group.querySelectorAll('[data-lab-value]')].find(button=>button.dataset.labValue===initialMode);
    if(choice){
      input.value=initialMode;input.dataset.choiceLabel=choice.textContent;
      for(const button of group.querySelectorAll('[data-lab-value]'))button.setAttribute('aria-pressed',String(button===choice));
    }
  }
  if(returnedPractice.size){
    for(const [side,units] of returnedPractice){
      practice.set(side,units);side.value=practiceValue;repaintSaved(side);
    }
    editSide=returnedPractice.keys().next().value;
    void loadPracticeRoster().then(()=>paintPractice(),()=>{
      practiceStatus.textContent='Could not load more playable units. Use Pick my units to retry.';
    });
  }
  load();
}
