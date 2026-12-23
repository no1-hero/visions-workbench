import {applyMapScenarioEffects,mapScenarioEffects,normalizeMapScenarioEffects,readMapScenarioEffects} from './map-turn-modifiers.v1.js';
import {renderMapTurnInsights} from './map-turn-insights.v4.js';
import {makeTerrain,mapRotationKey} from './map-terrain-view.v5.js';
import {createTurnState,advanceBattle,reachableTiles,moveActiveUnit,applyActionResult,finishFacing,upcomingTurns,effectiveAgi,effectiveMobility,setMapEvocationGauge,mapCastTicks,beginMapCast,activeMapCast,finishMapCast} from './map-turn-engine.v32.js';
import {mapDisableReason,battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,previewPendingMapCast,resolvePendingMapCast,resolveProjectedQuicken,effectiveReport,mapPendingCastFootprint,mapPossibleAttacks,selectPracticeAutoAction,planMapConfusion} from './map-turn-actions.v79.js';
import {mapQueuedThreats,queuedCastLabel} from './map-turn-threats.v2.js';
import {STUDY_VERSION,studyIdentity,snapshotStudyState,restoreStudyState,readBattleStudy,persistBattleStudy,isStudyContinuation,studyUnitDelta,createPortableScenario,verifyPortableStudy,validatePracticeScript,createOpeningBenchmark,applyOpeningBenchmark,saveOpeningBenchmark,practiceWindow,PRACTICE_WINDOW_LIMIT} from './map-turn-study.v15.js';

function openingCtComparison(origin,action,aim){
  const actor=origin.units.find(row=>row.key===origin.activeKey);
  const move=actor&&effectiveReport(actor,origin)?.moves?.find(row=>String(row.id)===String(action.id));
  if(action.disabled||action.previewOnly||!move?.battle?.effectsPlan?.some(step=>step.op==='raise-ct'))return null;
  const start=origin.phase==='move'?moveActiveUnit(origin,null):origin;
  const finish=cursor=>cursor.phase==='facing'?finishFacing(cursor,actor.facing):cursor;
  const hold=upcomingTurns(finish(applyActionResult(start)),6,{resolveProjectedCast:resolveProjectedQuicken});
  const delayed=action.castSpeed>0;
  const result=(delayed?prepareMapCast:resolveMapAction)(start,{moveId:action.id,...aim});
  if(!result.used||result.error||result.unsupported?.some(reason=>reason!=='AP gain bonuses from kills, crits or passives')||result.fizzle)return null;
  const observed={result:delayed?null:result, resolution:delayed?null:start.tick,before:delayed?null:start.units};
  const next=delayed?beginMapCast(start,result):applyActionResult(start,result);
  const projectedId=delayed?start.nextCastId:null;
  const use=upcomingTurns(finish(next),6,{resolveProjectedCast:(cursor,cast)=>{
    if(cast.id!==projectedId)return resolveProjectedQuicken(cursor,cast);
    const release=resolvePendingMapCast(cursor,cast,aim);
    if(!release.used||release.error||release.unsupported?.some(reason=>reason!=='AP gain bonuses from kills, crits or passives')||release.fizzle)throw Error('CT Up cannot be projected for this cast.');
    observed.result=release;observed.resolution=cursor.tick;observed.before=cursor.units;return release;
  }});
  const units=observed.result?.changes?.filter(change=>Number.isFinite(change.patch?.ct))??[];
  return {hold,use,units,before:observed.before,resolution:observed.resolution,delayed,
    nullified:observed.result?.log?.some(line=>line.includes('CT Up nullified.'))??false};
}

function renderOpeningCtComparison(state,action,comparison){
  const details=node('details','','map-turn-possible-threats');
  details.dataset.mapOpeningCtComparison='';
  details.append(node('summary','Opening turn order: Hold vs '+action.name));
  const units=new Map(state.units.map(row=>[row.key,row]));
  const label=unit=>unit?.side==='a'?'Player':unit?.side==='b'?'Opponent':'Unknown side';
  const time=text=>text==null?'after the listed opportunities':'on tick '+number(text);
  const notes=comparison.units.map(({key,patch})=>label(units.get(key))+' '+(units.get(key)?.label||key)+': CT '+number(comparison.before.find(unit=>unit.key===key)?.ct)+' to '+number(patch.ct)+' at resolution');
  if(comparison.nullified)notes.push('CT Up nullified for a protected recipient.');
  details.append(node('p',(comparison.delayed?'Cast resolves '+time(comparison.resolution)+'. ':'')+notes.join(' ')));
  for(const [title,turns] of [['Hold',comparison.hold],['Use '+action.name,comparison.use]]){
    const rows=node('ol');
    for(const turn of turns){
      const unit=units.get(turn.key);
      rows.append(node('li',label(unit)+' '+turn.label+' | Tick '+number(turn.tick)+(turn.cast?' | '+turn.cast+' resolves':Number.isFinite(turn.ct)?' | CT '+number(turn.ct)+' | AGI '+number(turn.agi):'')));
    }
    details.append(node('h5',title),rows);
  }
  details.append(node('p','Six projected opportunities per option; other units wait. 100 CT is the readiness threshold, not a cap. This preview does not use or queue the action.'));
  return details;
}

const buttonClass='button client-enamel';
const vector={north:'↑ North',east:'→ East',south:'↓ South',west:'← West'};
function calculationDetails(targets){
  const rows=targets.filter(row=>row.calculation||row.forecastNotes?.length);
  if(!rows.length)return null;
  const box=node('details','','map-turn-calculation');
  box.append(node('summary','Calculation details'));
  for(const row of rows){
    const group=node('section','','map-turn-calculation-target');
    group.append(node('h5',row.name||'Target'));
    const calc=row.calculation;
    if(Number.isFinite(calc?.base)&&Number.isFinite(calc?.modifier))
      group.append(node('p','Base '+number(calc.base)+' · Skill modifier '+number(calc.modifier)));
    if(Array.isArray(row.hits)&&row.hits.length>1)group.append(node('p','Per hit: '+row.hits.map(number).join(' / ')));
    if(calc?.stages?.[0]?.length){
      const stages=node('dl','','map-turn-calculation-stages');
      for(const stage of calc.stages[0])stages.append(node('dt',stage.label),node('dd',number(stage.value)));
      group.append(stages);
    }
    for(const note of row.forecastNotes??[])group.append(node('small',note,'map-turn-calculation-note'));
    box.append(group);
  }
  return box;
}
const stepNames={advance:'Advance',move:'Move or act',action:'Action',cast:'Resolve cast',facing:'Face',finished:'Finished'};
const coordinate=tile=>tile.x+','+tile.y;
const lead=state=>state.units.find(unit=>unit.key===state.activeKey);
const sideName=side=>/^(a|p|player)$/i.test(side)?'Player':'Opponent';
const number=value=>Number.isFinite(value)?new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value):'—';
const node=(tag,text='',className='')=>{
  const element=document.createElement(tag);
  if(text!=='')element.textContent=text;
  if(className)element.className=className;
  return element;
};
function safePortrait(value){
  return typeof value==='string'&&/^\/art\/[a-z0-9_-][a-z0-9_.-]*\.(?:webp|png|jpe?g|avif)$/i.test(value)?value:null;
}
function unitTag(unit,compact=false){
  const tag=node('span','','map-turn-unit-tag'+(compact?' map-turn-unit-tile':''));
  tag.dataset.mapTurnSide=unit.side;
  const portrait=safePortrait(unit.portrait);
  if(portrait){
    const img=node('img');
    img.src=portrait;img.alt='';img.draggable=false;img.width=28;img.height=28;img.decoding='async';
    img.addEventListener('error',()=>img.remove(),{once:true});
    tag.append(img);
  }
  tag.append(node('strong',unit.label||'Unit'));
  if(!compact)tag.append(node('small',' · '+sideName(unit.side)+(unit.slot?' '+unit.slot:'')));
  return tag;
}
// Use the existing legal-move buttons as drop zones, but never commit on drop.
function enableMoveDrag(tag,board,onMove,hitTest=document){
  tag.classList.add('map-turn-drag-mover');
  tag.dataset.mapTurnDragMover='true';
  tag.title='Drag to a cyan panel to preview the route';
  const targetAt=event=>{
    const hit=(hitTest.elementFromPoint?.(event.clientX,event.clientY)??document.elementFromPoint?.(event.clientX,event.clientY));
    const target=hit?.closest?.('[data-map-turn-move-tile]')??
      hit?.closest?.('[data-map-turn-move-cell]')?.querySelector?.('[data-map-turn-move-tile]');
    return target&&board.contains(target)?target:null;
  };
  let pointer=null,over=null;
  const crossed=event=>Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>=5;
  const clear=()=>{
    pointer=null;
    tag.classList.remove('is-dragging');
    over?.classList.remove('map-turn-drag-over');
    over=null;
    document.removeEventListener?.('pointermove',movePointer,true);
    document.removeEventListener?.('pointerup',release,true);
    document.removeEventListener?.('pointercancel',cancel,true);
  };
  const movePointer=event=>{
    if(pointer?.id!==event.pointerId||!pointer.dragging&&!crossed(event))return;
    pointer.dragging=true;
    tag.classList.add('is-dragging');
    const target=targetAt(event);
    if(target===over)return;
    over?.classList.remove('map-turn-drag-over');over=target;
    over?.classList.add('map-turn-drag-over');
  };
  const release=event=>{
    if(pointer?.id!==event.pointerId)return;
    const dragging=pointer.dragging||crossed(event);
    const target=dragging?targetAt(event):null;
    clear();
    if(dragging){event.preventDefault();onMove(target?.dataset.mapTurnMoveTile??null);}
  };
  const cancel=event=>{if(pointer?.id===event.pointerId)clear();};
  tag.addEventListener('dragstart',event=>event.preventDefault());
  tag.addEventListener('pointerdown',event=>{
    if(event.isPrimary===false||event.button!==0||pointer)return;
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY,dragging:false};
    document.addEventListener?.('pointermove',movePointer,true);
    document.addEventListener?.('pointerup',release,true);
    document.addEventListener?.('pointercancel',cancel,true);
    try{tag.setPointerCapture(event.pointerId);}catch{}
  });
  tag.addEventListener('pointermove',movePointer);
  tag.addEventListener('pointerup',release);
  tag.addEventListener('pointercancel',cancel);
  tag.addEventListener('lostpointercapture',cancel);
}
function option(label,value){
  const el=node('option',label);
  el.value=value;
  return el;
}
function actionButton(label,click){
  const b=node('button',label,buttonClass);
  b.type='button';b.addEventListener('click',click);
  return b;
}
function targetPortraitButton(unit,actor,selected,onClick){
  const button=actionButton('',onClick);
  const label=(unit.label||'Unit')+' · '+targetRelation(actor,unit)+(unit.hp===0?' · KO':'');
  button.classList.add('map-turn-target-portrait-button');
  button.dataset.mapTurnPortraitTarget=unit.key;
  button.setAttribute('aria-label',label);button.title=label;
  button.setAttribute('aria-pressed',String(selected));
  const tag=unitTag(unit,true);
  if(unit.hp===0)tag.classList.add('map-turn-ko');
  button.append(tag);
  return button;
}
const abilityMeta=action=>{
  const data=node('span','','map-turn-ability-meta');
  const range=action.targeting?.range?.radius;
  const cast=action.castSpeed>0?mapCastTicks(action.castSpeed,action.castTimeDelta):null;
  const tokens=[
    ...(action.ap>0?[['AP',action.ap,'ap']]:[]),...(action.tp>0?[['TP',action.tp,'tp']]:[]),
    ...(action.hpCostPercent>0?[['HP Cost',action.hpCostPercent+'%','hp']]:[]),
    ...(Number.isFinite(range)?[range===0&&(action.casterArea||action.casterAttackArea||action.targetSide==='self')?
      [action.casterArea||action.casterAttackArea?'Around self':'Self','','range']:['Range',range,'range']]:[]),
    ...(Number.isFinite(action.uses)?[['Uses',action.uses+(Number.isFinite(action.maxUses)?'/'+action.maxUses:''),'uses']]:[]),
    ...(cast?[['Charge',cast+'t','cast']]:[])
  ];
  for(const [label,value,kind] of tokens){
    const chip=node('span','','map-turn-ability-chip');chip.dataset.abilityMeta=kind;
    chip.append(node('span',label));
    if(value!=='')chip.append(' ',node('b',String(value)));
    if(kind==='cast')chip.title=cast+' '+(cast===1?'tick':'ticks')+' to charge';
    data.append(chip);
  }
  return data;
};
function renderAbilityGeometry(name,geometry){
  if(!Number.isFinite(geometry?.radius)||geometry.radius<0||![0,1,2,3,5,6,10,11,13,14].includes(geometry.shape))return null;
  const r=Math.min(6,Math.max(geometry.radius,geometry.shape===10?(geometry.width??1)-1:0));
  const info=node('div','','map-turn-geometry');
  info.append(node('p',name+' '+number(geometry.radius)+(Number.isFinite(geometry.height)?' · Height '+number(geometry.height):'')));
  const table=node('table','','map-turn-geometry-grid');table.setAttribute('aria-label',name+' diagram');
  const rows=node('tbody');
  for(let y=-r;y<=r;y++){
    const row=node('tr');
    for(let x=-r;x<=r;x++){
      const d=geometry.shape===0?(x===0||y===0?Math.abs(x)+Math.abs(y):Infinity):geometry.shape===1?
        Math.abs(x)+Math.abs(y):geometry.shape===2?name==='Range'&&Math.min(Math.abs(x),Math.abs(y))>1?Infinity:Math.max(Math.abs(x),Math.abs(y)):
        geometry.shape===3?y<=0&&y>=-(geometry.width===2?geometry.radius:0)?Math.abs(x):Infinity:
        geometry.shape===6?Math.abs(x)<=1&&Math.abs(y)<=1?Math.max(Math.abs(x),Math.abs(y)):Math.abs(x)===2&&Math.abs(y)===2?2:Infinity:
        geometry.shape===10?y<0&&Math.abs(x)<=Math.min(geometry.radius,(geometry.width??1)-1)?-y:Infinity:
        geometry.shape===11?y<0&&Math.abs(x)===1?-y:Infinity:
        geometry.shape===13?y<0&&Math.abs(x)<-y?-y:Infinity:
        geometry.shape===14?y<0&&Math.abs(x)<=(-y===geometry.radius?(geometry.width??1)-1:0)?-y:Infinity:
        Math.abs(x)===Math.abs(y)?Math.abs(x):Infinity;
      const tile=node('td');if(x===0&&y===0)tile.classList.add('is-origin');
      else if(d<=geometry.radius&&d>=(geometry.minimum??0))tile.classList.add(name==='Area'?'is-area':'is-range');
      row.append(tile);
    }
    rows.append(row);
  }
  table.append(rows);info.append(table);return info;
}
function reportClose(onClick,label='Close'){
  const button=actionButton('×',onClick);
  button.classList.add('map-turn-report-close');button.setAttribute('aria-label',label);button.title=label;
  return button;
}
function reportInspectIcon(){
  if(typeof document.createElementNS!=='function')return node('span','⌕');
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','aria-hidden':'true'}))svg.setAttribute(key,value);
  path.setAttribute('d','M15.5 15.5 20 20m-2.5-10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z');svg.append(path);return svg;
}
function renderAbilityInspect(action,onUse,onClose){
  const pane=node('section','','map-turn-inspect');pane.tabIndex=-1;pane.dataset.mapTurnInspect='true';
  const heading=node('div','','map-turn-inspect-heading');
  heading.append(node('h4',action.name),reportClose(onClose,'Back to abilities'));pane.append(heading,abilityMeta(action));
  if(action.description)pane.append(node('p',action.description));
  const {trajectory,piercing}=action.targeting??{};
  if(trajectory||typeof piercing==='boolean'){
    const flight=node('div','','map-turn-ability-meta');flight.setAttribute('aria-label','Targeting behavior');
    const behaviors=[
      ...(trajectory?[['Trajectory',trajectory==='arc'?'Arcing line':'Straight line',
        trajectory==='arc'?'Can pass over intervening units and terrain. Aim range and target height still apply.':
          piercing?'A straight path through eligible units.':'Requires a clear line of sight.']]:[]),
      ...(typeof piercing==='boolean'?[['Piercing',piercing?'Yes':'No',
        piercing?'The line can strike eligible units along its path.':'The shot does not hit intervening units.']]:[]),
    ];
    for(const [key,value,description] of behaviors){
      const chip=node('span','','map-turn-ability-chip');chip.dataset.abilityMeta=key.toLowerCase();
      chip.append(node('span',key),' ',node('b',value));chip.title=description;flight.append(chip);
    }
    pane.append(flight);
  }
  const shape=node('div','','map-turn-geometry-group');
  for(const [label,record] of [['Range',action.targeting?.range],['Area',action.targeting?.area]]){
    const grid=renderAbilityGeometry(label,record);if(grid)shape.append(grid);
  }
  if(shape.children.length)pane.append(shape);
  const missing=action.components?.filter(row=>row.coverage!=='modeled'&&row.effect!=='Primary blocker')??[];
  if(missing.length){
    const detail=node('details','','map-turn-coverage-detail'),list=node('ul');
    const phases={'before-damage':'Before damage','on-hit':'On hit','on-critical':'On critical hit','on-resolve':'On resolve',
      linked:'Linked effect',movement:'Movement',targeting:'Targeting',sequence:'Sequence',condition:'Condition',runtime:'Action',aura:'Aura',
      accuracy:'Accuracy',damage:'Damage',cast:'Casting',passive:'Passive'};
    const lines=[...new Set(missing.map(row=>(phases[row.phase]??'Action')+' · '+row.effect+(row.recipient==='Action'?'':' · '+row.recipient)))];
    detail.append(node('summary','Effects still to verify ('+lines.length+')'));
    for(const line of lines)list.append(node('li',line));
    detail.append(list);pane.append(detail);
  }
  if(action.disabled)pane.append(node('p',action.reason||'This action is unavailable.','map-turn-alert'));
  const use=actionButton(action.previewOnly?'Preview targets':'Use',onUse);use.disabled=!!action.disabled;pane.append(use);return pane;
}
function visibleMapBuffs(unit){
  return Object.entries(unit.status??{}).flatMap(([key,status])=>{
    const turns=status?.turns??status;
    if(key==='stop'&&status?.clock==='ticks'&&turns>0)return ['Stop · '+turns+(turns===1?' tick left':' ticks left')+' · CT frozen'];
    if(key==='petrify'&&status?.persistent===true)return ['Petrify · No natural expiry'];
    const suffix=Number.isFinite(turns)?' · '+turns+'T':'';
    if((key.startsWith('map-stat:')||key.startsWith('map-boost:'))&&Number.isFinite(status?.delta)){
      const gate=status.requiresStatus?' · While '+status.requiresStatus+' is active':status.requiresCourage?' · While Courage is active'+(unit.status?.courage?'':' (inactive)'):Number.isFinite(status.minHpPercent)?' · HP ≥'+number(status.minHpPercent)+'%'+(unit.hp*100<unit.maxHp*status.minHpPercent?' (inactive)':''):'';
      return [(key.startsWith('map-boost:')?'Boost: ':'')+(status.name||key.split(':')[1])+' '+(status.delta>0?'+':'')+status.delta+suffix+gate];
    }
    if(key==='dispelGuard'&&Number.isInteger(status?.charges)&&status.charges>0)return ['Nullify Remove All Buffs · '+status.charges+' left'];
    if(key==='map-hp-absorb'&&status?.turns>0&&Number.isInteger(status.rate))return ['Absorb HP '+status.rate+'%'+suffix];
    if(key==='map-max-hp'&&status?.turns>0&&Number.isFinite(status.amount))return ['Max HP +'+number(status.amount)+suffix];
    if(key.startsWith('map-immunity:')&&status?.turns>0)return [(status.name||'Ailment immunity')+suffix];
    if(key.startsWith('map-distance-dr:')&&status?.turns>0&&Number.isFinite(status.rule?.rate))
      return [(key.endsWith(':boost')?'Boost: ':'')+(status.rule.lane==='physical'?'Physical':'Magic')+' distance-based DR '+status.rule.rate+
        '% per step · '+status.rule.start+'–'+status.rule.full+' panels'+suffix];
    if(key.startsWith('map-aura:')&&status?.turns>0&&status.grants?.length)
      return [status.grants.map(row=>row.name+' '+(row.amount>0?'+':'')+row.amount).join(', ')+' aura'+suffix];
    if(key.startsWith('map-repeat-low-hp:')&&status?.remaining>0)
      return [(status.source||'HP trigger')+' · '+status.threshold+(status.event==='damage-max-hp-share'?'% Max HP damage':'% HP')+' · '+status.remaining+' left'];
    if(key==='after-hit-heal'&&Number.isFinite(status?.rate))
      return ['Restore '+status.rate+'% Max HP after taking damage '+(status.inclusive?'at or below ':'below ')+status.threshold+'% HP (once)'+suffix];
    if(key==='frostbite'&&status?.turns>0)return ['Frostbite · '+status.potency+'% Max AP lost at turn end'+suffix];
    if(key==='poison'&&status?.turns>0)return ['Poison '+status.potency+'% Max HP'+suffix];
    if(key==='floatInnate'&&status)return ['Float'];
    if(key==='float'&&status?.turns>0&&!unit.status?.floatInnate)return ['Float'+suffix];
    if(key==='nullifyGuaranteed'&&status?.turns>0)return ['Nullifies Guaranteed Hit'+suffix];
    if(key==='regen'&&status?.turns>0)return ['Regen '+status.rate+'% Max HP at turn end'+suffix];
    if(key.startsWith('map-critical-resource:')&&status?.turns>0&&Number.isFinite(status.amount))
      return ['On critical hit: '+status.pool.toUpperCase()+' +'+status.amount+(status.pool==='ct'?'%':'')+suffix];
    if(key==='map-ap-auto-restore'&&status?.turns>0)return ['AP Auto-Restore '+status.rate+'% Max AP per turn'+suffix];
    if(key==='pre-reraise-removal'&&status?.turns>0)return ['Remove Reraise before damage'+suffix];
    if(key==='flower-hate-down'&&status?.amount===-6)return ['Hate −6'];
    if(key==='map-spikes'&&(status?.hits>0||status?.turns>0))
      return [(({physical:'Physical ',magical:'Magic '})[status.scope]??'')+'Spikes '+status.reduction+'% mitigation'+(status.hits?' · '+status.hits+' hits':suffix)];

    if(key.startsWith('map-timed-barrier:')&&status?.turns>0){
      const scope=({physical:'Physical ',magical:'Magic '})[status.scope]??'';
      return [scope+'Barrier '+status.reduction+'%'+suffix];
    }
    const capacityLabel=row=>(row.scope==='physical'?'Physical ':row.scope==='magical'?'Magic ':'')+
      'Barrier · '+Number(row.capacity).toLocaleString()+' damage remaining';
    if(key==='barrier'&&status?.capacity>0)return [capacityLabel(status)];
    if(key==='barriers'&&status)return Object.values(status).filter(row=>row?.hits>0||row?.capacity>0).map(row=>row.capacity?capacityLabel(row):
      (row.scope==='physical'?'Physical ':row.scope==='magical'?'Magic ':'')+'Barrier '+row.reduction+'% · '+row.hits+(row.hits===1?' hit':' hits'));
    if(key==='barrier'&&Number.isFinite(status?.reduction)&&status?.hits>0){
      const scope=({physical:'Physical ',magical:'Magic '})[status.scope]??'';
      return [scope+'Barrier '+status.reduction+'% · '+status.hits+(status.hits===1?' hit':' hits')];
    }
    if(['haste','slow','protect','shell','barrier','courage','reraise','immobilize','disable','stun'].includes(key)&&status)return [key.charAt(0).toUpperCase()+key.slice(1)+(Number.isFinite(status?.rate)?' '+status.rate+'%':'')+suffix];
    return [];
  });
}
function renderForecast(actor,targets,units){
  const preview=node('section','','map-turn-forecast');preview.setAttribute('aria-label','Battle forecast');
  preview.append(node('h4','Battle forecast'));
  if(actor){const source=node('div','','map-turn-forecast-target');source.append(unitTag(actor),
    node('small','HP '+number(actor.hp)+' · AP '+number(actor.ap)+' · TP '+number(actor.tp)));preview.append(source);}
  for(const outcome of targets){
    const target=units.find(unit=>unit.key===outcome.key);
    if(!target)continue;
    const row=node('div','','map-turn-forecast-target'),values=node('div','','map-turn-forecast-values');
    row.append(unitTag(target));
    if(Array.isArray(outcome.buffEffects))for(const effect of outcome.buffEffects)
      values.append(node('span',effect,'map-turn-projected-buff'));
    if(Array.isArray(outcome.buffEffects)&&!outcome.buffEffects.length&&!Number.isFinite(outcome.healed)&&!outcome.forecastError)
      values.append(node('span','No new buff at current stats.'));
    if(Number.isFinite(outcome.damage))values.append(node('strong',number(outcome.damage)+' damage'));
    if(Number.isFinite(outcome.healed))values.append(node('strong',number(outcome.healed)+' HP restored'));
    if(Number.isFinite(outcome.hitChance))values.append(node('span','Hit '+number(outcome.hitChance)+'%'));
    if(Number.isFinite(outcome.criticalDamage))values.append(node('strong','Critical '+number(outcome.criticalDamage)));
    row.append(values);
    if(Number.isFinite(outcome.endingHp))row.append(node('small','HP '+number(target.hp)+' → '+number(outcome.endingHp)+
      (Number.isFinite(outcome.criticalEndingHp)&&outcome.criticalEndingHp!==outcome.endingHp?' · '+number(outcome.criticalEndingHp)+' on crit':''),'map-turn-forecast-health'));
    if(outcome.survival==='courage'||outcome.survival==='reraise')row.append(node('small',(outcome.survival==='courage'?'Courage':'Reraise')+(outcome.requiresOutcome?' if it hits':'')));
    if(outcome.forecastError)row.append(node('small',outcome.forecastError));
    preview.append(row);
  }
  return preview;
}
// Targeting is a battlefield state, not a second modal that disables the board.
function renderStatusChances(affected){
  const rows=affected.filter(entry=>entry.statusChances?.length||entry.statDebuffs?.length);
  if(!rows.length)return null;
  const panel=node('section','','map-turn-forecast');
  panel.setAttribute('aria-label','Status chance forecast');
  panel.append(node('h4','Status chance · not applied'));
  for(const entry of rows){
    const row=node('div','','map-turn-forecast-target'),chips=node('div','','map-turn-forecast-values');
    row.append(node('strong',entry.name));
    const manual=entry.manualStatuses??(entry.manualStatus?[entry.manualStatus]:[]);
    for(const status of entry.statusChances??[]){
      const plan=manual.find(candidate=>candidate.name===status.name&&candidate.sourceId===status.sourceId);
      const chance=status.immunity?'Immune'+(status.reason&&status.reason!=='Ailment immunity'?' ('+status.reason+')':''):
        Number.isFinite(status.chance)?number(status.chance)+'%'+(status.chance===0?' · Cannot land':status.ifAttackHits?' if hit':''):
        'Chance unknown'+(status.reason?': '+status.reason:'');
      const clock=(plan?.clock==='ticks'&&status.turns?' · '+status.turns+' ticks':
        status.persistent?' · No natural expiry':status.turns?' · '+status.turns+'T':'');
      const note=status.immunity?'':plan?.blocked?' · Not resolved: '+plan.blocked:
        plan?.consequence?' · If it lands: '+plan.consequence:'';
      chips.append(node('span',status.name+' · '+chance+clock+note,'map-turn-projected-buff'));
    }
    for(const effect of entry.statDebuffs??[]){
      const when=effect.phase==='before'?'before damage':effect.criticalOnly?'on crit':effect.phase==='after'?'on hit':'on resolve';
      const chance=Number.isFinite(effect.chance)?number(effect.chance)+'% '+when:'Chance unknown';
      const note=effect.chance>0&&effect.consequence?' · If it lands: '+effect.consequence:'';
      chips.append(node('span',effect.name+' · '+chance+note,'map-turn-projected-buff'));
    }
    row.append(chips);panel.append(row);
  }
  return panel;
}
function targetRelation(actor,unit){
  if(actor?.key===unit.key)return 'Self';
  const relationship=actor?.side===unit.side?'Ally':'Enemy';
  return relationship+(unit.slot?' '+unit.slot:'');
}
function targetCombatCard(unit,kind,{inspect,cycle,actor}={}){
  const card=node('section','','map-turn-target-card map-turn-target-'+kind);
  card.setAttribute('aria-label',kind==='caster'?'Acting unit':'Target unit');
  if(!unit){
    card.classList.add('map-turn-target-empty');
    card.append(node('span','No target selected'));
    return card;
  }
  const art=node('div','','map-turn-target-art');
  const portrait=safePortrait(unit.portrait);
  if(portrait){
    const img=node('img');
    img.src=portrait;img.alt='';img.draggable=false;img.width=88;img.height=88;
    img.addEventListener('error',()=>img.remove(),{once:true});
    art.append(img);
  }
  const header=node('header','','map-turn-target-name');
  header.append(node('small',kind==='caster'?'Acting unit':targetRelation(actor,unit)),node('strong',unit.label||'Unit'));
  const vitals=node('div','','map-turn-target-vitals');
  for(const [label,value,max] of [['HP',unit.hp,unit.maxHp],['TP',unit.tp,unit.maxTp],['AP',unit.ap,unit.maxAp],['CT',unit.ct,100]])
    vitals.append(meter(label,value,max));
  const stats=actionButton('',()=>inspect(unit,stats));
  stats.classList.add('map-turn-target-stats');
  stats.setAttribute('aria-label','Inspect '+unit.label+' statistics');
  stats.setAttribute('aria-haspopup','dialog');
  stats.append(reportInspectIcon());
  card.append(art,header,vitals,stats);
  if(cycle){
    const group=node('div','','map-turn-target-cycle');
    for(const [delta,label] of [[-1,'Previous target'],[1,'Next target']]){
      const button=actionButton(delta<0?'‹':'›',()=>cycle(delta));
      button.setAttribute('aria-label',label);button.dataset.mapTurnTargetCycle=String(delta);group.append(button);
    }
    card.append(group);
  }
  return card;
}
function targetCommand(label,kind,click,disabled=false){
  const button=actionButton('',click);
  button.classList.add('map-turn-target-command','map-turn-target-command-'+kind);
  button.dataset.mapTurnTargetCommand=kind;button.disabled=disabled;button.setAttribute('aria-label',label);
  const gem=node('span','','map-turn-target-gem');gem.setAttribute('aria-hidden','true');
  if(typeof document.createElementNS==='function'){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d',kind==='cancel'?'M3 8 9 3v4h4a7 7 0 0 1 0 14h-2v-3h2a4 4 0 0 0 0-8H9v4z':'m12 2 2.4 5.5 5.6 1.6-4.4 4.1 1 5.8-4.6-2.7L7.4 19l1-5.8L4 9.1l5.6-1.6z');
    svg.append(path);gem.append(svg);
  }else gem.textContent=kind==='cancel'?'↶':'✓';
  button.append(gem,node('span',label));return button;
}
export function mapBattleLogText(state){
  return ['Visions Workshop · Turn Simulator log',
    'Simulated actions only. Event notes identify omitted effects.',
    'Tick '+state.tick,
    ...['a','b'].map(side=>sideName(side)+': '+state.units.filter(unit=>unit.side===side)
      .map(unit=>unit.label+' ('+number(unit.hp)+'/'+number(unit.maxHp)+' HP)').join(', ')),
    '',...state.log].join('\n');
}
export function mountMapTurnSimulator(container,config){
  let state, error='',actionChoice='',targetChoice='',targetChoices=[],sequenceTargetKey='',rollChoice={},runtimeOptions=null;
  let showReset=false, showSettings=false, showAdvancedAuto=false, manualFacing=false, blockDragClick=false, moveChoice=null, actionGroup='', inspectChoice='';
  const defaultQuarter=((Number(config.terrainQuarter)||0)%4+4)%4;
  let mapQuarter=defaultQuarter, zoomLevel=0, topDown=config.terrainTopDown===true, scenarioMode='map', showBattleInsights=true;
  const mapDefaults=config.rules?.defaults??{};
  const benchmarkSettings=config.benchmarkOptions?.settings;
  if(benchmarkSettings){scenarioMode=benchmarkSettings.mode;manualFacing=benchmarkSettings.manualFacing;}
  let customEffects={...(benchmarkSettings?.customEffects??mapDefaults)};
  let benchmarkOpen=false,benchmarkFeedback='',draftName=config.benchmarkOptions?.name??'';
  const draftHp=Object.fromEntries(Object.entries(config.benchmarkOptions?.overrides??{}).map(([k,v])=>[k,{...v}]));
  const baseline=config.baseline??config;
  const canBenchmark=Boolean(config.baseline&&config.scenarioSource&&config.scenarioRelease);
  const scenarioValues=()=>scenarioMode==='off'?{}:scenarioMode==='custom'?customEffects:mapDefaults;
  const withScenario=next=>config.rules?.defaults||scenarioMode!=='map'?applyMapScenarioEffects(next,scenarioValues()):next;
  const history=[];
  let recording=null,scriptCursor=null,practiceAuto=false;
  let drawRevision=0, confusionReview=null;
  const reviewFooter=(context,{label,commit,cancel,disabled=false,kind})=>{
    const revision=drawRevision;
    const current=fn=>()=>{if(revision===drawRevision)fn();};
    const footer=node('div','','map-turn-target-footer');
    footer.dataset.mapTurnReview=kind;
    const buttons=node('div','','map-turn-target-confirmation');
    const confirm=targetCommand(label,'confirm',current(commit),disabled);
    if(kind==='move')confirm.dataset.mapTurnConfirmMove='true';
    if(cancel)buttons.append(targetCommand('Cancel','cancel',current(cancel)));
    buttons.append(confirm);footer.append(context,buttons);
    return {footer,cancel:cancel&&current(cancel)};
  };
  const record=(kind,before,detail,window=null)=>history.push({kind,before,detail,window});
  const focusFirst=()=>{
    if(!container.contains(document.activeElement)&&document.activeElement!==document.body)return;
    const step=(state.phase==='action'?container.querySelector('.map-turn-command:not(:disabled)'):null)??container.querySelector('[data-map-turn-stage-focus]');
    step?.focus({preventScroll:true});
  };
  const change=(run,practiceStep)=>{
    error='';
    let newStep=false;
    try{
      const before=state;
      state=run();
      if(recording&&practiceStep&&lead(before)?.side==='b'&&state!==before){
        const step={actor:before.activeKey,...(typeof practiceStep==='function'?practiceStep():practiceStep)};
        if(recording.length<120)recording.push(step);
        else studyFeedback='120 steps recorded. Save the script before recording more.';
      }
      if(practiceAuto)runPracticeAuto();
      newStep=before.phase!==state.phase||before.acted!==state.acted||before.activeKey!==state.activeKey||before.tick!==state.tick;
      if(newStep){actionChoice='';targetChoice='';targetChoices=[];sequenceTargetKey='';rollChoice={};runtimeOptions=null;moveChoice=null;actionGroup='';inspectChoice='';}
    }catch(issue){error=issue?.message||'That choice is not available.';}
    draw();if(newStep)focusFirst();
  };
  const restart=()=>{
    showReset=false;recording=null;scriptCursor=null;practiceAuto=false;
    change(()=>{
      const disables=new Map(state.units.map(u=>[u.key,u.autoDisabledMoves]));
      const units=config.units.map(u=>disables.has(u.key)&&Array.isArray(disables.get(u.key))?{...u,autoDisabledMoves:disables.get(u.key)}:u);
      const next=advanceBattle(withScenario(createTurnState({...config,units})));
      history.length=0;
      moveChoice=null;
      return next;
    });
  };
  const restore=index=>change(()=>{
    if(!history[index])return state;
    const snapshot=history[index].before;
    recording=null;scriptCursor=null;practiceAuto=false;
    history.splice(index);
    showReset=false;
    actionChoice='';targetChoice='';targetChoices=[];sequenceTargetKey='';rollChoice={};runtimeOptions=null;moveChoice=null;actionGroup='';inspectChoice='';
    return withScenario(snapshot);
  });
  const lastStep=()=>history[history.length-1];
  const undoIndex=()=>{
    if(lastStep()?.kind!=='turn')return history.length-1;
    const {activeKey,tick}=lastStep().before;
    let start=history.length-1;
    while(start>0&&history[start-1].kind!=='cast'&&history[start-1].before.activeKey===activeKey&&history[start-1].before.tick===tick)start--;
    return start;
  };
  try{state=advanceBattle(withScenario(createTurnState(config)));}
  catch(issue){
    container.replaceChildren(node('p',issue?.message||'The simulator could not start.','map-turn-alert'));
    return {reset:()=>{},destroy:()=>container.replaceChildren()};
  }
  const seed=state,studyKey=studyIdentity(config);
  const storage=(()=>{try{return globalThis.sessionStorage??null;}catch{return null;}})();
  let study=config.portableScenario?verifyPortableStudy(config.portableScenario,config,seed):readBattleStudy(storage,studyKey,seed);
  let studyOpen=Boolean(study),studyFeedback='';
  if(config.portableScenario){
    ({mode:scenarioMode,customEffects,manualFacing}=study.settings);
    state=withScenario(restoreStudyState(seed,study.checkpoint));
    studyFeedback='Scenario opened at its bookmark. The file and this tab’s existing saved study are unchanged.';
  }
  const syncStudy=text=>{
    studyFeedback=text+(config.portableScenario||persistBattleStudy(storage,studyKey,study)?'':' Only available until you leave this battle.');
  };
  const checkpoint=(at=state)=>{
    studyOpen=true;
    if(study){studyFeedback='Clear the existing study before bookmarking a different position.';draw();return;}
    study={version:STUDY_VERSION,settings:{mode:scenarioMode,customEffects:{...customEffects},manualFacing},checkpoint:snapshotStudyState(withScenario(at)),lines:[]};
    syncStudy('Position bookmarked. Try a line, then save its result.');draw();
  };
  const openStudyState=(snapshot,notice)=>change(()=>{
    const resumed=restoreStudyState(seed,snapshot);
    recording=null;scriptCursor=null;practiceAuto=false;
    ({mode:scenarioMode,customEffects,manualFacing}=study.settings);
    history.length=0;
    actionChoice='';targetChoice='';targetChoices=[];sequenceTargetKey='';rollChoice={};runtimeOptions=null;moveChoice=null;actionGroup='';inspectChoice='';
    studyFeedback=notice;
    return withScenario(resumed);
  });
  function exportScenario(){
    try{
      const source=config.benchmarkOptions?{...config.scenarioSource,benchmark:config.benchmarkOptions}:config.scenarioSource;
      const data=createPortableScenario(source,studyKey,study,config.scenarioRelease);
      const href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
      const a=node('a');a.href=href;a.download='workshop-scenario.json';
      document.body.append(a);a.click();a.remove();globalThis.setTimeout(()=>URL.revokeObjectURL(href),1000);
      studyFeedback='Scenario JSON downloaded.';
    }catch(e){studyFeedback=e?.message||'Could not export this scenario.';}
    draw();
  }
  function downloadBenchmark(item){
    const href=URL.createObjectURL(new Blob([JSON.stringify(item)],{type:'application/json'}));
    const a=node('a');a.href=href;a.download='workshop-opening-benchmark.json';
    document.body.append(a);a.click();a.remove();globalThis.setTimeout(()=>URL.revokeObjectURL(href),1000);
  }
  function benchmarkPanel(){
    if(!canBenchmark)return null;
    const panel=node('details','','map-turn-notes map-turn-study map-turn-benchmark');
    panel.open=benchmarkOpen;panel.addEventListener('toggle',()=>{if(panel.isConnected!==false)benchmarkOpen=panel.open;});
    panel.append(node('summary',config.benchmarkOptions?'Benchmark · '+config.benchmarkOptions.name:'Save an opening benchmark'));
    panel.append(node('p','Keep the exact formations and map. HP overrides apply only to the benchmark, never to the original builds.'));
    if(benchmarkFeedback){
      const notice=node('p',benchmarkFeedback,'map-turn-study-notice');notice.setAttribute('role','status');panel.append(notice);
    }
    const name=node('input'),nameLabel=node('label','Benchmark name');
    name.type='text';name.maxLength=60;name.value=draftName;name.dataset.benchmarkName='true';
    name.addEventListener('input',()=>{draftName=name.value;});
    nameLabel.className='map-turn-benchmark-name';nameLabel.append(name);panel.append(nameLabel);
    const inputs=[];
    for(const unit of baseline.units){
      const row=node('div','','map-turn-benchmark-row'),fields={};
      row.append(node('strong',(unit.label||unit.name||'Unit')+' · '+sideName(unit.side)+(unit.slot?' '+unit.slot:'')));
      for(const [key,label,base,min] of [['maxHp','Max HP',unit.maxHp,1],['hp','Starting HP',unit.hp,0]]){
        const input=node('input'),field=node('label',label);
        input.type='number';input.min=String(min);input.max='100000000';input.step='1';
        input.placeholder=key==='hp'?'Full HP':number(base);input.value=draftHp[unit.key]?.[key]??'';
        input.dataset.benchmarkOverride=unit.key+':'+key;
        input.addEventListener('input',()=>{(draftHp[unit.key]??={})[key]=input.value;});
        field.append(input);row.append(field);fields[key]=input;
      }
      inputs.push({key:unit.key,fields});panel.append(row);
    }
    const packageDraft=()=>{
      draftName=name.value;
      const overrides={};
      for(const {key,fields} of inputs){
        const values=Object.fromEntries(Object.entries(fields).filter(([,input])=>String(input.value??'').trim()!=='').map(([field,input])=>[field,Number(input.value)]));
        if(Object.keys(values).length)overrides[key]=values;
        draftHp[key]=values;
      }
      const item=createOpeningBenchmark(config.scenarioSource,baseline,config.scenarioRelease,draftName,overrides,
        {mode:scenarioMode,customEffects:{...customEffects},manualFacing});
      applyOpeningBenchmark(baseline,item);
      return item;
    };
    const go=(callback)=>()=>{
      benchmarkOpen=true;
      try{callback(packageDraft());}catch(e){benchmarkFeedback=e?.message||'Could not use this benchmark.';}
      draw();
    };
    const buttons=node('div','','map-turn-study-buttons');
    buttons.append(actionButton('Save benchmark',go(item=>{
      let browser=null;try{browser=globalThis.localStorage??null;}catch{}
      saveOpeningBenchmark(browser,item);config.onBenchmarkSaved?.();benchmarkFeedback='Saved '+item.name+'. Open it from Saved benchmarks in Map Browser.';
    })),actionButton('Download benchmark JSON',go(item=>{
      downloadBenchmark(item);benchmarkFeedback='Benchmark downloaded.';
    })));
    panel.append(buttons);return panel;
  }
  function practiceControls(){
    const ui=node('div','','map-turn-study-buttons');
    if(recording){
      ui.append(node('span',recording.length+' opponent steps recorded'),
        actionButton('Save opponent script',()=>{
          try{if(!recording.length)throw Error('Take an opponent action before saving.');
            study.script=validatePracticeScript(recording,seed);recording=null;syncStudy('Opponent script saved.');}
          catch(e){studyFeedback=e.message;}draw();
        }),
        actionButton('Cancel recording',()=>{recording=null;studyFeedback='Recording canceled.';draw();}));
      return ui;
    }
    ui.append(actionButton(study.script?'Record new opponent script':'Record opponent script',()=>{
      openStudyState(study.checkpoint,'Recording opponent commands from the bookmark. Play your side normally.');
      recording=[];draw();
    }));
    if(study.script?.length){
      const reset=actionButton('Retry against script',()=>{
        const auto=practiceAuto;
        openStudyState(study.checkpoint,'Play your side normally. Use the next scripted step on opponent turns.');
        scriptCursor=0;practiceAuto=auto;draw();
      });
      ui.append(reset);
      if(scriptCursor!==null)ui.append(node('span',Math.min(scriptCursor,study.script.length)+' / '+study.script.length+' scripted steps'));
      const toggleAuto=actionButton(practiceAuto?'Turn practice Auto off':'Turn practice Auto on',()=>{
        if(practiceAuto){practiceAuto=false;studyFeedback='Practice Auto paused.';draw();return;}
        practiceAuto=true;
        studyFeedback='Practice Auto is on after the script. It stays in place and uses a supported guaranteed attack, a verified buff, or waits.';
        change(()=>state);
      });
      toggleAuto.setAttribute('aria-pressed',String(practiceAuto));
      ui.append(toggleAuto);
    }
    return ui;
  }
  function practiceWindowPanel(windows,heading='Buff windows & resources'){
    if(!windows.length)return null;
    const box=node('details','','map-turn-practice-windows');
    box.append(node('summary',heading+' ('+windows.length+')'));
    box.append(node('p','Last '+PRACTICE_WINDOW_LIMIT+' recorded actions at most. Buffs are observed at use or impact; no assumed uptime. Pen is the input to this hit. Only modeled effects count.'));
    const list=node('ol');
    const p=n=>Number.isFinite(n)?number(n):'—';
    for(const window of windows){
      if(!window||typeof window.detail!=='string'||!Array.isArray(window.outcomes))continue;
      const li=node('li');
      li.append(node('strong','Tick '+p(window.tick)+' · '+window.actor+' · '+window.detail));
      const spend=['ap','tp','uses'].flatMap(key=>{
        const values=window.resources?.[key];if(!Array.isArray(values))return [];
        return [(key==='uses'?'Uses left':key.toUpperCase())+' '+p(values[0])+' → '+p(values[1])];
      });
      if(spend.length)li.append(node('small',spend.join(' · ')+(window.stage==='reserved'?' · Reserved now':window.stage==='released'?' · Costs already reserved':window.stage==='fizzled'?' · Reserved costs not refunded':'')));
      if(window.active?.length)li.append(node('small','Caster active: '+window.active.join(' · ')));
      for(const hit of window.outcomes){
        const line=[hit.target,hit.hit===false?'Miss':hit.damage!=null?p(hit.damage)+' damage':hit.healed!=null?p(hit.healed)+' healed':'',
          ...(hit.hits?.length>1?['Hits '+hit.hits.map(p).join(' / ')]:[])].filter(Boolean);
        li.append(node('span',line.join(' · ')));
        if(hit.active?.length)li.append(node('small','Target before hit: '+hit.active.join(' · ')));
        if(hit.penetration?.length)li.append(node('small','Pen: '+hit.penetration.map(row=>row.name+' '+p(row.value)).join(' · ')));
        if(hit.removed?.length)li.append(node('small','Removed: '+hit.removed.map(row=>row.name+' ('+row.timing+' hit)').join(' · ')));
        if(hit.applied?.length)li.append(node('small','Applied: '+hit.applied.join(' · ')));
        if(hit.unmodeledSeals)li.append(node('small','Seal effects not simulated.'));
      }
      if(window.unsupported?.length)li.append(node('small','Not modeled: '+window.unsupported.join(' · ')));
      list.append(li);
    }
    box.append(list);return box;
  }
  function studyPanel(){
    const panel=node('details','','map-turn-notes map-turn-study');
    panel.open=studyOpen;panel.addEventListener('toggle',()=>{if(panel.isConnected!==false)studyOpen=panel.open;});
    panel.append(node('summary',study?'Battle study · Tick '+number(study.checkpoint.tick):'Battle study'));
    const notice=node('p',studyFeedback,'map-turn-study-notice');notice.setAttribute('role','status');
    if(studyFeedback)panel.append(notice);
    if(!study){
      panel.append(node('p','Bookmark a position, play two different lines, and compare what changed.'),actionButton('Bookmark position',()=>checkpoint()));
      return panel;
    }
    const from=study.checkpoint;
    const lineNow=snapshotStudyState(state);
    const continuation=isStudyContinuation(from,lineNow);
    const toolbar=node('div','','map-turn-study-buttons');
    toolbar.append(actionButton('Retry from bookmark',()=>openStudyState(from,'Restored the bookmarked position. Saved lines are unchanged.')));
    const clear=actionButton('Clear study',()=>{
      const confirm=node('div','','map-turn-study-buttons');
      confirm.append(node('span','Clear this bookmark and its saved lines?'),
        actionButton('Keep study',()=>{studyFeedback='';draw();}),
        actionButton('Clear bookmark and lines',()=>{study=null;recording=null;scriptCursor=null;practiceAuto=false;syncStudy('Study cleared.');draw();}));
      toolbar.replaceChildren(confirm);
    });
    if(config.scenarioSource&&config.scenarioRelease)toolbar.append(actionButton('Download scenario JSON',exportScenario));
    toolbar.append(clear);panel.append(toolbar,practiceControls());
    panel.append(node('p','Each line starts from the same position. Saved in this tab for the same map, placements, and builds.'));
    const windows=continuation?history.filter(row=>row.window&&isStudyContinuation(from,snapshotStudyState(row.before)))
      .slice(-PRACTICE_WINDOW_LIMIT).map(row=>row.window):[];
    const currentWindows=practiceWindowPanel(windows);
    if(currentWindows)panel.append(currentWindows);
    const changed=continuation&&JSON.stringify(from)!==JSON.stringify(lineNow);
    if(changed&&study.lines.length<4){
      const form=node('div','','map-turn-study-editor');
      const nameLabel=node('label','Line name'),name=node('input');
      name.value='Line '+(study.lines.length+1);name.type='text';name.maxLength=60;nameLabel.append(name);
      const noteLabel=node('label','What did this test? (optional)'),note=node('input');
      note.type='text';note.maxLength=280;noteLabel.append(note);
      form.append(nameLabel,noteLabel,actionButton('Save current line',()=>{
        const label=String(name.value??'').trim().slice(0,60);
        if(!label){name.focus();return;}
        study.lines.push({name:label,note:String(note.value??'').trim().slice(0,280),state:lineNow,...(windows.length?{windows}:{})});
        syncStudy('Saved '+label+'.');draw();
      }));
      panel.append(form);
    }else if(!continuation)panel.append(node('p','The current battle is not a continuation with the same map rules. Retry from the bookmark to save a comparable line.'));
    else if(study.lines.length>=4)panel.append(node('p','Four saved lines. Delete one to save another.'));
    else panel.append(node('p','Play a move or action from the bookmark to record a line.'));
    const shown=study.lines.length?study.lines:[];
    if(shown.length){
      const wrap=node('div','','map-turn-study-table-wrap');
      const table=node('table','','map-turn-study-table');table.setAttribute('aria-label','Battle study comparison');
      const tr=node('tr'),unitHeading=node('th','Unit');unitHeading.scope='col';tr.append(unitHeading);
      for(const line of shown){
        const heading=node('th',line.name);heading.scope='col';
        heading.append(node('small','Tick '+number(line.state.tick)));if(line.note)heading.append(node('p',line.note));
        tr.append(heading);
      }
      const thead=node('thead');thead.append(tr);table.append(thead);
      const body=node('tbody');
      for(const unit of seed.units){
        const row=node('tr'),who=node('th',unit.label+' · '+sideName(unit.side));who.scope='row';row.append(who);
        for(const line of shown){
          const end=line.state.units.find(u=>u.key===unit.key);
          const delta=studyUnitDelta(from,line.state,unit.key);
          const cell=node('td');
          const plus=n=>n>0?'+'+number(n):number(n);
          cell.append(node('strong',number(end.hp)+' HP'+(end.hp===0?' · KO':'')+(delta.hp?' ('+plus(delta.hp)+')':'')));
          cell.append(node('small',[
            Number.isFinite(delta.ap)&&delta.ap?'AP '+plus(delta.ap):'',
            Number.isFinite(delta.tp)&&delta.tp?'TP '+plus(delta.tp):'',
            Number.isFinite(delta.ct)&&delta.ct?'CT '+plus(delta.ct):'',
            delta.moved?'Tile '+end.x+', '+end.y:''
          ].filter(Boolean).join(' · ')));
          const effects=[...delta.effects.map(k=>end.status[k]?.name||end.status[k]?.source||k.replace(/^map-stat:/,'')),
            ...delta.removed.map(k=>'Lost '+(from.units.find(u=>u.key===unit.key)?.status[k]?.name||k.replace(/^map-stat:/,'')))];
          if(effects.length)cell.append(node('small',[...new Set(effects)].join(' · ')));
          row.append(cell);
        }
        body.append(row);
      }
      table.append(body);wrap.append(table);panel.append(wrap);
      for(const line of shown){
        const tools=node('div','','map-turn-study-buttons');
        const log=node('details');log.append(node('summary',line.name+' events'));
        const events=node('ol');
        for(const event of line.state.log.slice(from.log.length))events.append(node('li',event));
        log.append(events);
        tools.append(actionButton('Resume '+line.name,()=>openStudyState(line.state,'Resumed '+line.name+'. The saved line is unchanged.')),
          actionButton('Delete '+line.name,()=>{study.lines=study.lines.filter(x=>x!==line);syncStudy('Removed '+line.name+'.');draw();}),log);
        panel.append(tools);
        const savedWindows=practiceWindowPanel(line.windows??[],line.name+' · Buff windows');
        if(savedWindows)panel.append(savedWindows);
      }
    }
    return panel;
  }
  const finishTurn=next=>{
    if(manualFacing||next.phase!=='facing')return next;
    const ended=finishFacing(next,lead(next).facing);
    return ended.phase==='advance'?advanceBattle(ended):ended;
  };
  const chooseMove=(tile)=>change(()=>{
    if(confusionReview?.board===state&&confusionReview.selected)return state;
    const next=moveActiveUnit(state,tile?.x??null,tile?.y??null);
    record('move',state,tile?'Move to '+tile.x+', '+tile.y:'Stay in place');
    return finishTurn(next);
  },{kind:'move',tile:tile?{x:tile.x,y:tile.y}:null});
  const plannedActionState=()=>state.phase==='move'&&!state.acted&&moveChoice?moveActiveUnit(state,moveChoice.x,moveChoice.y):state;
  const planMove=(tile,{fromDrag=false}={})=>{
    if(state.phase!=='move'||!tile||confusionReview?.board===state&&confusionReview.selected)return;
    if(!fromDrag&&moveChoice&&coordinate(moveChoice)===coordinate(tile)){chooseMove(tile);return;}
    const previous=container.querySelector('.map-turn-board-scroll');
    const left=previous?.scrollLeft??0,top=previous?.scrollTop??0;
    moveChoice=tile;targetChoices=[];sequenceTargetKey='';rollChoice={};
    const origin=plannedActionState();
    runtimeOptions=battleActionOptions(origin);
    targetChoice=runtimeOptions.some(option=>String(option.id)===actionChoice&&option.autoTargetSelf)?origin.activeKey:'';
    draw();
    const board=container.querySelector('.map-turn-board-scroll');
    if(board){board.scrollLeft=left;board.scrollTop=top;}
    container.querySelector('[data-map-turn-confirm-move]')?.focus({preventScroll:true});
  };
  const executeChoice=(choice,tile=null)=>{
    if(!choice&&state.acted){
      const next=finishTurn(moveActiveUnit(state,null));
      record('turn',state,'Wait without moving');return next;
    }
    const origin=tile?moveActiveUnit(state,tile.x,tile.y):state;
    const options=battleActionOptions(origin);
    const action=choice&&(Array.isArray(options)?options:options?.actions)?.find(row=>String(row.id)===String(choice.moveId));
    if(choice&&!action)throw Error('This ability is no longer available.');
    const delayed=action?.castSpeed>0;
    const result=action?(delayed?prepareMapCast(origin,choice):resolveMapAction(origin,choice)):
      {used:false,changes:[],log:['No action taken.']};
    if(action&&(result?.error||!result?.used))throw Error(result?.error||'This action could not be resolved.');
    const resolved=delayed?beginMapCast(origin,result):applyActionResult(origin,result);
    const next=finishTurn(resolved);
    if(origin!==state)record('move',state,'Move to '+tile.x+', '+tile.y);
    const detail=delayed?'Begin '+action.name:action?.name||'Wait';
    record('action',origin,detail,practiceWindow(origin,resolved,action,detail,result,delayed?'reserved':'resolved'));
    return next;
  };
  const sequenceAim=()=>{
    if(!sequenceTargetKey)return {};
    if(!sequenceTargetKey.startsWith('tile:'))return {sequenceTargetKey};
    const [x,y]=sequenceTargetKey.slice(5).split(',').map(Number);
    return {sequenceTile:{x,y}};
  };
  const doAction=(action,aim={})=>{
    const tile=action&&state.phase==='move'&&!state.acted&&moveChoice?{x:moveChoice.x,y:moveChoice.y}:null;
    const choice=action?{moveId:String(action.id),...(action.multiTargetLimit>1?{targetKeys:[...targetChoices]}:
      aim.tile?{}:{targetKey:targetChoice,hitOutcome:rollChoice[targetChoice]}),hitOutcomes:Object.fromEntries(Object.entries(rollChoice).filter(([key])=>!key.startsWith('ailment:'))),
      ...sequenceAim(),statusOutcomes:firstStepOutcomes().statusOutcomes,...aim}:null;
    change(()=>executeChoice(choice,tile),{kind:'action',choice:choice?JSON.parse(JSON.stringify(choice)):null,origin:tile});
  };
  function runScriptStep(){
    change(()=>{
      const step=study?.script?.[scriptCursor];
      if(!step||step.actor!==state.activeKey||lead(state)?.side!=='b')throw Error('Script stopped: a different opponent unit acts next.');
      let next;
      if(step.kind==='move'){
        next=finishTurn(moveActiveUnit(state,step.tile?.x??null,step.tile?.y??null));
        record('move',state,step.tile?'Move to '+step.tile.x+', '+step.tile.y:'Stay in place');
      }else if(step.kind==='action'){
        if(!['move','action'].includes(state.phase)||state.acted&&step.choice)throw Error('Script stopped: the recorded action is no longer legal.');
        next=executeChoice(step.choice,step.origin);
      }else if(step.kind==='facing'){
        next=finishFacing(state,step.direction);
        if(next.phase==='advance')next=advanceBattle(next);
        record('turn',state,'End facing '+step.direction);
      }else{
        const cast=activeMapCast(state);
        if(!cast||String(cast.moveId)!==step.moveId)throw Error('Script stopped: the recorded cast is no longer pending.');
        const result=resolvePendingMapCast(state,cast,{
          sequenceTargetKey:step.sequenceTargetKey,sequenceTile:step.sequenceTile,hitOutcomes:Object.fromEntries(Object.entries(step.outcomes??{}).filter(([key])=>!key.startsWith('ailment:'))),
          statusOutcomes:Object.fromEntries(Object.entries(step.outcomes??{}).filter(([key])=>key.startsWith('ailment:')).map(([key,value])=>[key.slice(8),value]))
        });
        if(result.retry||result.fizzle)throw Error('Script stopped: '+(result.error||'recorded cast is no longer legal.'));
        const resolved=finishMapCast(state,result);
        next=advanceBattle(resolved);
        const move=lead(state)?.report?.moves?.find(move=>move.id===cast.moveId)??{id:cast.moveId};
        record('cast',state,'Resolve '+cast.name,practiceWindow(state,resolved,move,'Resolve '+cast.name,result,result.fizzle?'fizzled':'released'));
      }
      scriptCursor++;
      if(scriptCursor>=study.script.length)studyFeedback='Opponent script finished.';
      return next;
    });
  }
  function runPracticeAuto(){
    if(recording||scriptCursor===null||scriptCursor<study?.script?.length)return;
    const decisions=[];
    for(let n=0;n<8&&lead(state)?.side==='b';n++){
      if(state.phase==='cast'){
        studyFeedback='Practice Auto stopped for a pending cast. Choose the outcome manually.';
        practiceAuto=false;break;
      }
      const actor=lead(state);
      if(state.phase==='facing'){
        const next=finishFacing(state,actor.facing);
        record('turn',state,'Practice Auto kept facing '+actor.facing);
        state=next.phase==='advance'?advanceBattle(next):next;
      }else if(state.phase==='move'&&state.acted){
        state=executeChoice(null);
      }else if(['move','action'].includes(state.phase)){
        const auto=selectPracticeAutoAction(state);
        const next=executeChoice(auto?.choice??null);
        if(next===state)break;
        decisions.push(auto?auto.move+' → '+auto.target+(auto.buff?'':' ('+(auto.ko?'KO, ':'')+number(auto.damage)+' damage)'):'Wait (no verified action)');
        state=next;
      }else break;
    }
    if(lead(state)?.side==='b'&&practiceAuto){practiceAuto=false;studyFeedback='Practice Auto paused after eight decisions.';}
    else if(decisions.length&&practiceAuto)studyFeedback='Practice Auto: '+decisions.join(' · ')+'. Stays in place. For supported attacks: KO, damage, then lower cost. For verified buffs: party before self.';
  }
  function draw(){
    drawRevision++;
    const active=lead(state);
    const shell=node('section','','map-turn-sim');
    shell.setAttribute('aria-label','Map Turn Simulator');
    shell.addEventListener('pointerdown',()=>{blockDragClick=false;},true);
    shell.addEventListener('click',event=>{
      if(!blockDragClick||!event.detail)return;
      blockDragClick=false;event.preventDefault();event.stopImmediatePropagation();
    },true);
    const header=node('header','','map-turn-header');
    const title=node('h3','Turn Simulator','map-turn-title');
    const tools=node('div','','map-turn-tools');
    const latest=lastStep();
    const undoLabel=latest?.kind==='action'?'Undo action':latest?.kind==='move'?'Undo move':latest?.kind==='cast'?'Undo cast':'Undo last turn';
    const undo=actionButton(undoLabel,()=>{
      restore(undoIndex());
      container.querySelector('[data-map-turn-stage-focus]')?.focus({preventScroll:true});
    });
    undo.disabled=!latest;tools.append(undo);
    if(typeof config.onBack==='function')tools.append(actionButton('Back to placements',()=>config.onBack()));
    const settingsButton=actionButton('Settings',()=>{
      showSettings=!showSettings;draw();
    });
    settingsButton.dataset.mapTurnSettingsToggle='true';
    settingsButton.setAttribute('aria-haspopup','dialog');tools.append(settingsButton);
    const advanced=actionButton('Advanced Options',()=>{showAdvancedAuto=true;draw();});
    advanced.dataset.mapTurnAdvancedAuto='true';
    advanced.setAttribute('aria-haspopup','dialog');tools.append(advanced);

    if(scriptCursor!=null&&scriptCursor<study?.script?.length&&active?.side==='b'){
      const scripted=actionButton('Play opponent step',runScriptStep);
      scripted.dataset.mapTurnScriptStep='true';tools.append(scripted);
    }
    header.append(title,tools);shell.append(header);
    if(config.benchmarkOptions){
      const names=Object.entries(config.benchmarkOptions.overrides).map(([key,values])=>{
        const unit=baseline.units.find(u=>u.key===key);
        return unit.label+': '+Object.entries(values).map(([field,value])=>(field==='maxHp'?'Max HP ':'Starting HP ')+number(value)).join(', ');
      });
      shell.append(node('p','Benchmark: '+config.benchmarkOptions.name+(names.length?' · Scenario only: '+names.join(' · '):''),'map-turn-benchmark-active'));
    }
    let advancedDialog;
    if(showAdvancedAuto){
      const close=()=>{showAdvancedAuto=false;draw();container.querySelector('[data-map-turn-advanced-auto]')?.focus({preventScroll:true});};
      advancedDialog=simulatorAutoOptions(state,close,disabled=>{
        state={...state,units:state.units.map(unit=>({...unit,autoDisabledMoves:disabled.get(unit.key)??[]}))};
        close();
      });
      shell.append(advancedDialog);
    }
    let settingsDialog;
    if(showSettings){
      const close=()=>{showSettings=false;draw();container.querySelector('[data-map-turn-settings-toggle]')?.focus({preventScroll:true});};
      settingsDialog=simulatorSettings({
        state,scenarioMode,customEffects,manualFacing,showBattleInsights,
        onClose:close,
        onReset:()=>{showSettings=false;showReset=true;draw();container.querySelector('[data-map-turn-reset-confirm]')?.focus();},
        onApply:({gauges,mode,values,manual,insights})=>{
          manualFacing=manual;showBattleInsights=insights;scenarioMode=mode;customEffects=values;showSettings=false;
          change(()=>{
            let next=withScenario(state);
            for(const [side,value] of gauges)next=setMapEvocationGauge(next,side,value);
            runtimeOptions=null;return next;
          });
          container.querySelector('[data-map-turn-settings-toggle]')?.focus({preventScroll:true});
        }
      });
      shell.append(settingsDialog);
    }
    if(showReset){
      const confirm=node('div','','map-turn-confirm');
      confirm.append(node('p','Restart from the original placements? Progress in this simulation will be lost.'));
      const restartButton=actionButton('Restart',restart);
      restartButton.dataset.mapTurnResetConfirm='true';
      confirm.append(restartButton,actionButton('Cancel',()=>{showReset=false;draw();[...container.querySelectorAll('.map-turn-tools button')].find(button=>button.textContent==='Reset simulation')?.focus();}));
      shell.append(confirm);
    }
    const status=node('p','','map-turn-status');
    status.setAttribute('role','status');
    status.append(node('strong',stepNames[state.phase]||'Turn'),' · Tick '+number(state.tick));
    const statusUnit=active?unitTag(active):null;
    if(statusUnit)status.append(' · ',statusUnit);
    shell.append(status);
    if(config.modeLabel)shell.append(node('p','Battle mode · '+config.modeLabel,'map-turn-status'));
    if(config.forecastOmissions?.length)
      shell.append(node('p','Excluded from this simulation · '+config.forecastOmissions.join(' · '),'map-turn-alert'));
    if(config.rules?.unmodeled?.length){
      const warning=node('p','Preview only: these map rules are not enforced: '+config.rules.unmodeled.join('; ')+'.','map-turn-alert');
      shell.append(warning);
    }
    if(error){
      const feedback=node('p',error,'map-turn-alert');
      feedback.setAttribute('role','alert');
      shell.append(feedback);
    }
    const workspace=node('div','','map-turn-workspace');
    const gridPane=node('section','','map-turn-grid-pane'), control=node('section','','map-turn-control');
    const step=node('h4',stepNames[state.phase]||'Turn');
    step.tabIndex=-1;step.dataset.mapTurnStageFocus='true';control.append(step);
    let reachable=new Map(), targetUnits=new Map(), review=null;
    const commandDock=active?node('div','','map-turn-battlefield-commands'):null;
    const report=node('section','','map-turn-action-report');
    report.setAttribute('aria-label','Ability and target report');
    const canAct=['move','action'].includes(state.phase)&&!state.acted;
    if(state.phase==='move'){
      reachable=new Map(reachableTiles(state).map(tile=>[coordinate(tile),tile]));
      if(moveChoice&&!reachable.has(coordinate(moveChoice))){moveChoice=null;targetChoice='';targetChoices=[];sequenceTargetKey='';rollChoice={};runtimeOptions=null;}
      control.append(node('p',!state.acted?'Move or pick an action. Tap a reachable tile twice to move.':'Move to a reachable tile, or choose Wait to end the turn.'));
      if(moveChoice){
        const destination=moveChoice;
        const context=node('div','','map-turn-review-context');
        context.append(node('strong','Move to column '+destination.x+', row '+destination.y),
          node('span',destination.distance+' '+(destination.distance===1?'panel':'panels')));
        review=reviewFooter(context,{kind:'move',label:'Confirm move',commit:()=>chooseMove(destination),cancel:()=>{
          moveChoice=null;targetChoice='';targetChoices=[];sequenceTargetKey='';rollChoice={};runtimeOptions=null;draw();
          container.querySelector('[data-map-turn-stage-focus]')?.focus({preventScroll:true});
        }});
      }
      if(!state.acted)control.append(actionButton('Stay in place',()=>chooseMove(null)));
      if(reachable.size===0)control.append(node('p','No other tiles are reachable.'));
    }else if(state.phase==='action'){
      control.append(node('p','Pick an action, or choose Wait to end the turn.'));
    }else if(state.phase==='cast'){
      review=renderPendingCast(report);
    }else if(state.phase==='facing'){
      control.append(node('p','Choose which direction to face. This ends the turn.'));
      const faces=node('div','','map-turn-facing');
      for(const [dir,label] of Object.entries(vector)){
        const button=actionButton(label,()=>change(()=>{
          const finished=finishFacing(state,dir);
          const next=finished.phase==='advance'?advanceBattle(finished):finished;
          record('turn',state,'End facing '+dir);
          return next;
        },{kind:'facing',direction:dir}));
        if(active?.facing===dir)button.setAttribute('aria-label',label+' (current facing)');
        faces.append(button);
      }
      control.append(faces);
    }else if(state.phase==='advance'){
      if(state.timelineHold)control.append(node('p',state.timelineHold,'map-turn-alert'));
      else control.append(actionButton('Advance to next turn',()=>change(()=>advanceBattle(state))));
    }else {
      const winner=state.winner;
      control.append(node('p',winner==='draw'?'The simulation ended in a draw.':winner?sideName(winner)+' side is last standing'+(config.rules?.hasUnmodeled?' (under modeled rules only).':'.'):'No further turns.'));

    }
    const targeting=commandDock&&renderActionControls(report,targetUnits,commandDock,canAct);
    const onBoardTarget=key=>{
      const marking=targetUnits.get(key);
      if(marking?.multiLimit)toggleMultiTarget(key,marking.multiLimit);
      else {targetChoice=key;rollChoice={};draw();}

      container.querySelector('[data-map-turn-aim][aria-pressed="true"]')?.focus({preventScroll:true});
    };
    const threats=mapQueuedThreats(state,mapPendingCastFootprint);
    const boardState=targeting&&moveChoice?plannedActionState():state;
    // Preview only a reachable destination. Do not move any other unit or advance CT.
    const destination=state.phase==='move'&&moveChoice?moveChoice:null;
    const projected=destination&&active?{...state,units:state.units.map(unit=>unit.key===active.key?
      {...unit,x:destination.x,y:destination.y}:unit)}:null;
    const possible=projected?mapPossibleAttacks(projected,active.key):null;
    const possibleTile=possible?.attackers.length?coordinate(destination):null;
    const board=renderProjectedBoard(boardState,config.terrainModel,mapQuarter,reachable,targetUnits,planMove,onBoardTarget,moveChoice,zoomLevel,topDown,threats.tiles,possibleTile)
      ??renderBoard(boardState,config.terrain,reachable,targetUnits,planMove,onBoardTarget,moveChoice,threats.tiles,possibleTile);
    const frame=node('div','','map-turn-battlefield-frame');
    if(targeting)frame.classList.add('map-turn-is-targeting');
    review=targeting??review;
    if(review?.cancel){
      frame.addEventListener('keydown',event=>{
        if(event.key!=='Escape'||event.defaultPrevented||event.target?.closest?.('dialog'))return;
        event.preventDefault();review.cancel();
      });
    }
    if(commandDock)frame.classList.add('map-turn-with-commands');
    const terrainPane=node('div','','map-turn-camera-board');
    if(targeting)terrainPane.append(targeting.header);
    terrainPane.append(board);
    if(review)terrainPane.append(review.footer);
    frame.append(terrainPane);
    if(commandDock)frame.append(commandDock);
    if(report.children.length){frame.classList.add('map-turn-with-report');frame.append(report);}
    frame.append(control);
    gridPane.append(frame);
    if(config.terrainModel){
      const focusBoard=()=>container.querySelector('.map-turn-board-scroll')?.focus({preventScroll:true});
      board.setAttribute('aria-description','Use plus, minus, WASD, or arrow keys to rotate.');
      board.setAttribute('aria-keyshortcuts','+ - W A S D ArrowUp ArrowLeft ArrowDown ArrowRight');
      gridPane.addEventListener('keydown',event=>{
        if(event.target?.closest?.('.map-turn-action-report, .map-turn-battlefield-commands, .map-turn-target-footer'))return;
        const delta=mapRotationKey(event);if(!delta)return;
        mapQuarter=(mapQuarter+delta+4)%4;draw();focusBoard();
      });
      const controls=node('div','','map-turn-map-controls');
      const angles=node('div','','map-turn-iso-angle');
      angles.setAttribute('aria-label','Battlefield rotation');
      const refocus=key=>container.querySelector('[data-map-turn-camera="'+key+'"]')?.focus({preventScroll:true});
      const cameraButton=(label,key,body,click)=>{
        const button=actionButton('',click);
        button.dataset.mapTurnCamera=key;button.title=label;button.setAttribute('aria-label',label);
        if(body)button.append(body);
        return button;
      };
      for(const [delta,label] of [[-1,'Rotate left'],[1,'Rotate right']]){
        const arrow=node('span',delta<0?'↶':'↷');arrow.setAttribute('aria-hidden','true');
        const rotate=cameraButton(label,String(delta),arrow,()=>{
          mapQuarter=(mapQuarter+delta+4)%4;draw();refocus(String(delta));
        });
        rotate.className='map-turn-camera-arrow';rotate.dataset.mapTurnRotate=String(delta);angles.append(rotate);
        if(delta<0){
          const camera=node('div','','map-turn-camera-track');
          const eye=node('span','','map-turn-camera-eye');eye.setAttribute('aria-hidden','true');
          const reset=cameraButton('Reset map view','reset',eye,()=>{mapQuarter=defaultQuarter;zoomLevel=0;topDown=false;draw();refocus('reset');});
          reset.className='map-turn-camera-reset';
          const angle=node('span','View '+(mapQuarter+1)+' of 4','map-turn-angle-note');angle.setAttribute('role','status');
          camera.append(reset,angle);angles.append(camera);
        }
      }
      const stat=cameraButton('Current unit stats','stats',battleHudIcon('stats'),()=>{
        if(!active)return;
        const dialog=unitCombatDialog(active,state);
        shell.append(dialog);
        if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
      });
      stat.disabled=!active;stat.className='map-turn-map-tool';stat.setAttribute('aria-haspopup','dialog');
      const toolsLeft=node('div','','map-turn-map-tools-left');toolsLeft.append(stat);
      for(const [delta,label,key] of [[-1,'Zoom out','zoom'],[1,'Zoom in','zoom-in']]){
        const zoom=cameraButton(label,key,battleHudIcon(key),()=>{
          zoomLevel+=delta;draw();
          refocus(Math.abs(zoomLevel)===1?(delta<0?'zoom-in':'zoom'):key);
        });
        zoom.disabled=zoomLevel===delta;zoom.className='map-turn-map-tool';toolsLeft.append(zoom);
      }
      const perspective=cameraButton('Top-down','top-down',node('span','Top-down'),()=>{
        topDown=!topDown;draw();refocus('top-down');
      });
      perspective.className='map-turn-camera-perspective';
      perspective.setAttribute('aria-pressed',String(topDown));
      controls.append(toolsLeft,angles,perspective);frame.append(controls);
    }
    const enableDrag=tag=>{
      if(state.phase!=='move'||!tag||!reachable.size)return;
      enableMoveDrag(tag,board,key=>{
        blockDragClick=true;
        const destination=reachable.get(key);
        if(state.phase==='move'&&destination)planMove(destination,{fromDrag:true});
      },container.getRootNode?.()??document);
    };
    enableDrag(statusUnit);
    enableDrag(board.querySelector('[data-map-turn-current-token]'));
    const order=node('section','','map-turn-order');
    order.append(node('h4','Action Order'));
    const clock=node('div','','map-turn-order-clock');
    clock.append(node('strong','Tick '+number(state.tick)),node('span',active?'AGI '+number(effectiveAgi(active)):'No active unit'));
    order.append(clock);
    if(active){
      const current=node('div','','map-turn-current-unit');
      const tag=unitTag(active);enableDrag(tag);
      const resources=node('div','','map-turn-order-resources');
      resources.append(meter('HP',active.hp,active.maxHp),meter('TP',active.tp,active.maxTp),meter('AP',active.ap,active.maxAp));
      current.append(tag,resources);
      order.append(current);
    }
    const list=node('ol');
    let next=[], proposedCast=null;
    try{
      const options=Array.isArray(runtimeOptions)?runtimeOptions:runtimeOptions?.actions;
      const action=canAct&&options?.find(option=>String(option.id)===actionChoice);
      if(action?.castSpeed>0&&!action.previewOnly&&!action.disabled){
        const tile=(action.aimTiles??[]).find(panel=>'tile:'+coordinate(panel)===targetChoice);
        const aim=action.multiTargetLimit>1?{targetKeys:targetChoices}:tile?{tile}:{targetKey:targetChoice};
        const origin=plannedActionState();
        const candidate=prepareMapCast(origin,{moveId:action.id,...aim});
        if(candidate.used&&!candidate.error){
          proposedCast=candidate;
          next=upcomingTurns(origin,8,{proposedCast,resolveProjectedCast:resolveProjectedQuicken});
        }
      }
      if(!proposedCast)next=upcomingTurns(state,8,{resolveProjectedCast:resolveProjectedQuicken});
    }catch{
      proposedCast=null;
      try{next=upcomingTurns(state,8,{resolveProjectedCast:resolveProjectedQuicken});}catch{}
    }
    for(let i=0;i<next.length;i++){
      const turn=next[i],unit=state.units.find(row=>row.key===turn.key);
      if(!unit)continue;
      const line=node('li');
      const scheduled=threats.byId.get(turn.castId);
      const current=i===0&&active?.key===unit.key&&(turn.castId==null||turn.castId===state.activeCastId);
      if(current)line.setAttribute('aria-current','step');
      const unitLabel=unitTag(unit);
      const time=node('small',current?'Now':'Tick '+number(turn.tick));
      if(turn.proposed){
        line.dataset.mapTurnProposedCast='true';
        line.append(unitLabel,time,node('small','Preview: '+turn.cast,'map-turn-proposed-cast'));
      }else if(scheduled){
        line.classList.add('map-turn-scheduled-row');
        line.append(unitLabel,time,castBadge(scheduled));
      }else {
        line.append(unitLabel,time);
        if(turn.quickened)line.append(node('small','Quicken · extra turn','map-turn-proposed-cast'));
        if(Number.isFinite(turn.ct))line.append(node('small','CT '+number(turn.ct)+' · AGI '+number(turn.agi),'map-turn-order-speed'));
        if(turn.expires?.length){
          const statuses=turn.expires.map(key=>key.replace(/[_-]/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2'));
          line.append(node('small','Expires after turn: '+statuses.join(', '),'map-turn-order-expiry'));
        }
      }
      list.append(line);
    }
    if(!list.children.length)order.append(node('p','No upcoming turns.'));
    else {
      order.append(list);
      if(proposedCast&&!next.some(turn=>turn.proposed)){
        const due=state.tick+mapCastTicks(proposedCast.cast.castSpeed,proposedCast.cast.castTimeDelta);
        const later=node('p','Preview: '+proposedCast.cast.name+' resolves on tick '+number(due)+' (after the rows shown).');
        later.dataset.mapTurnProposedCast='true';
        order.append(later);
      }
      order.append(node('p',proposedCast?'Selected cast is not yet queued. Other units wait.':'Projected if units wait. Actions and cast effects can change the order.'));
    }
    if(possible){
      const count=possible.attackers.length;
      const preview=node('details','','map-turn-possible-threats');
      preview.append(node('summary',count?count+' '+(count===1?'enemy can':'enemies can')+' reach this tile':'No modeled attack reaches this tile'));
      const hint='From current enemy positions and resources. Does not predict movement, turn order, or AI.';
      preview.append(node('p',hint+(possible.unknown?' '+number(possible.unknown)+' actions were not checked.':'')));
      const rows=node('ul');
      for(const actor of possible.attackers){
        const row=node('li');
        row.append(node('strong',actor.name),node('span',actor.attacks.map(move=>move.name+(move.charged?' (cast)':'')).join(' · ')));
        rows.append(row);
      }
      if(count)preview.append(rows);
      order.append(preview);
    }
    if(threats.casts.length){
      const committed=node('section','','map-turn-threat-legend');
      committed.append(node('h5','Queued casts'));
      const rows=node('ul');
      for(const scheduled of threats.casts){
        const row=node('li');
        row.append(castBadge(scheduled),node('span',scheduled.caster+' · '+scheduled.name),
          node('small',(scheduled.active?'Due now':'Tick '+number(scheduled.dueTick))+(scheduled.error?' · Would fizzle now':scheduled.followsUnit?' · Follows target':'')));
        if(scheduled.error)row.title=scheduled.error;
        rows.append(row);
      }
      committed.append(rows,node('p','Dashed tiles show queued casts at current positions, not AI predictions. Other highlights are your preview.'));
      order.append(committed);
    }
    workspace.append(order,gridPane);shell.append(workspace);
    const roster=node('section','','map-turn-roster');
    roster.append(node('h4','Unit status'));
    if(showBattleInsights)roster.append(renderMapTurnInsights(state,active,[],null,{showForecast:false,showTeamUnits:false}));
    const sides=node('div','','map-turn-roster-sides');
    for(const side of ['Player','Opponent']){
      const group=node('section','','map-turn-roster-side map-turn-roster-'+side.toLowerCase());
      group.append(node('h5',side+' units'));
      const rows=node('ul');
      for(const unit of state.units.filter(unit=>sideName(unit.side)===side)){
        const row=node('li');
        if(unit.hp<=0)row.classList.add('map-turn-ko');
        const direction=node('span',vector[unit.facing]?.split(' ')[0]??'','map-turn-roster-facing');
        if(unit.facing){direction.setAttribute('role','img');direction.setAttribute('aria-label','Facing '+unit.facing);direction.title='Facing '+unit.facing;}
        row.append(unitTag(unit),direction,node('span','HP '+number(unit.hp)+' / '+number(unit.maxHp)+' · AP '+number(unit.ap)+' · TP '+number(unit.tp)+(unit.hp<=0?' · KO':'')+(state.casting.some(cast=>cast.casterKey===unit.key)?' · Casting':''),'map-turn-roster-vitals'));
        const effects=visibleMapBuffs(unit);
        if(effects.length)row.append(node('small',effects.join(' · '),'map-turn-buff-chip'));
        rows.append(row);
      }
      group.append(rows);sides.append(group);
    }
    roster.append(sides);workspace.append(roster);
    const activeBuffs=active?visibleMapBuffs(active):[];
    if(activeBuffs.length){
      const buffs=node('section','','map-turn-active-buffs');
      buffs.append(node('h4','Active buffs'));
      for(const row of activeBuffs)buffs.append(node('span',row,'map-turn-buff-chip'));
      control.append(buffs);
    }
    const rewind=node('details','','map-turn-notes map-turn-history');
    rewind.append(node('summary','Battle history ('+history.length+')'));
    const past=node('ol');
    for(let i=history.length-1;i>=0;i--){
      const row=history[i], entry=node('li');
      const actor=lead(row.before);
      entry.append(node('span','Tick '+number(row.before.tick)+' · '+(actor?.label||'Unit')+' · '+row.detail),
        actionButton('Rewind here',()=>restore(i)));
      if(!study)entry.append(actionButton('Bookmark here',()=>checkpoint(row.before)));
      past.append(entry);
    }
    rewind.append(past);
    if(!history.length)rewind.append(node('p','No steps to rewind yet.'));
    const log=node('details','','map-turn-notes');
    log.append(node('summary','Event log'));
    const entries=node('ol');
    for(const line of [...state.log].reverse())entries.append(node('li',line));
    if(entries.children.length){
      const copyStatus=node('span');copyStatus.setAttribute('role','status');
      const text=node('textarea');text.readOnly=true;text.hidden=true;text.rows=6;text.setAttribute('aria-label','Battle log text');
      const copy=actionButton('Copy battle log',async()=>{
        text.value=mapBattleLogText(state);
        try{await navigator.clipboard.writeText(text.value);copyStatus.textContent='Copied';}
        catch{text.hidden=false;text.focus();text.select();copyStatus.textContent='Battle log selected. Press Ctrl+C or Command+C to copy.';}
      });
      const replay=actionButton('Export replay JSON',async()=>{
        try{
          const {createSandboxReplay}=await import('./map-turn-replay.v1.js');
          const frames=[{state:history[0]?.before??state,detail:'Start'}];
          for(const [i,step] of history.entries())
            frames.push({state:history[i+1]?.before??state,detail:step.detail});
          const data=createSandboxReplay({terrain:state.terrain,mapName:config.mapName,frames});
          const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
          try{
            const link=node('a');link.href=url;link.download='visions-workshop-replay.json';
            log.append(link);link.click();link.remove();
          }finally{setTimeout(()=>URL.revokeObjectURL(url),5000);}
          copyStatus.textContent='Replay exported';
        }catch(error){copyStatus.textContent=error?.message||'Could not export this replay.';}
      });
      log.append(copy,replay,copyStatus,text,entries);
    }
    else log.append(node('p','No events yet.'));
    const notes=node('details','','map-turn-notes');
    notes.append(node('summary','What this simulator models'),node('p','This is a turn-planning tool, not a replay of the game. It starts at the chosen spawns and uses the loaded unit stats. Position, AP, TP, HP and supported effects change only in this simulation.'));
    notes.append(node('p','Starting facings default to south; the map data does not specify them. A verified straight, level lane is required when a command needs a line check.'));
    notes.append(node('p','Charged abilities enter the action order and use their archived speed. This preview resolves casts before unit turns on the same tick. Activation-time modifiers, reactions, follow-ups and unverified effects are not modeled.'));
    notes.append(node('p','When a hit is not guaranteed, choose its outcome when the action resolves. Unit-targeted casts follow their selected target.'));
    if(state.rules?.applied?.length)notes.append(node('p','Map rules applied to both teams: '+state.rules.applied.join('; ')+'.'));
    notes.append(node('p','Each team has a separate Evocation Gauge. Enter its charge manually in Settings; a successful evocation spends the full gauge. Charge rates and some Esper-specific effects are not modeled.'));
    notes.append(node('p','Matching hits build separate type and element chains. The target’s next turn resets both.'));
    const benchmark=benchmarkPanel();if(benchmark)shell.append(benchmark);
    shell.append(studyPanel(),rewind,log,notes);container.replaceChildren(shell);
    for(const dialog of [settingsDialog,advancedDialog])if(dialog){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
  }
  function addOutcomeControls(control,affected){
    let incomplete=false;
    for(const entry of affected){
      const unit=state.units.find(row=>row.key===entry.key);
      const name=(unit?.label||entry.name||'Target')+(unit?' · '+sideName(unit.side)+(unit.slot?' '+unit.slot:''):'');
      const chance=entry.revive?(Number.isFinite(entry.reviveChance)?' · ≈'+number(entry.reviveChance)+'% revive':' · '+entry.reviveBase+'% base revive rate'):
        Number.isFinite(entry.hitChance)?' · '+number(entry.hitChance)+'% hit':'';
      if(entry.resourceForecast){
        const {loss,gain,pool,critical}=entry.resourceForecast, kind=(pool??'ap').toUpperCase();
        control.append(node('p','On hit: target −'+number(loss)+' '+kind+' · caster +'+number(gain)+' '+kind+(kind==='AP'?' after cost.':'.')));
        if(critical)control.append(node('p','Critical: target −'+number(critical.loss)+' '+kind+' · caster +'+number(critical.gain)+' '+kind+'.'));
      }
      const canCrit=Number.isFinite(entry.criticalDamage)||Boolean(entry.resourceForecast?.critical);
      if(!entry.requiresOutcome&&!canCrit&&!entry.criticalHitCount)control.append(node('p',name+chance));
      else {
        const outcome=node('select'), outcomeLabel=node('label',name+chance+' · Outcome');
        if(entry.requiresOutcome)outcome.append(option('Choose an outcome',''));
        outcome.append(option(entry.revive?'Revive':canCrit?'Normal hit':'Hit','hit'));
        if(canCrit)outcome.append(option('Critical hit','critical'));
        if(entry.requiresOutcome)outcome.append(option(entry.revive?'Fails':'Miss','miss'));
        outcome.value=String(rollChoice[entry.key]??'').startsWith('critical:')?'hit':rollChoice[entry.key]||(entry.requiresOutcome?'':'hit');
        outcome.addEventListener('change',()=>{
          const other=Object.fromEntries(Object.entries(rollChoice).filter(([key])=>key!=='ailment:'+entry.key&&(!key.startsWith('ailment:'+entry.key+':')||key.startsWith('ailment:'+entry.key+':stat-down:before:'))));
          rollChoice={...other,[entry.key]:outcome.value};
          draw();
          [...container.querySelectorAll('[data-map-turn-outcome]')].find(el=>el.dataset.mapTurnOutcome===entry.key)?.focus({preventScroll:true});
        });
        outcome.dataset.mapTurnOutcome=entry.key;outcomeLabel.append(outcome);control.append(outcomeLabel);
      }
      const selected=rollChoice[entry.key]||(entry.requiresOutcome?'':'hit');
      const hit=String(selected).startsWith('critical:')?'hit':selected;
      if(entry.criticalHitCount&&hit==='hit'){
        const group=node('fieldset');group.append(node('legend','Critical hits · '+name));
        const choices=new Set(selected.startsWith('critical:')?selected.slice(9).split(',').map(Number):[]);
        for(let i=1;i<=entry.criticalHitCount;i++){
          const check=node('input'),caption=node('label');
          check.type='checkbox';check.checked=choices.has(i);check.dataset.mapCriticalHit=entry.key+':'+i;
          caption.append(check,document.createTextNode(' Hit '+i));group.append(caption);
          check.addEventListener('change',()=>{
            if(check.checked)choices.add(i);else choices.delete(i);
            rollChoice={...rollChoice,[entry.key]:choices.size?'critical:'+[...choices].sort((a,b)=>a-b).join(','):'hit'};
            draw();
            [...container.querySelectorAll('[data-map-critical-hit]')].find(el=>el.dataset.mapCriticalHit===entry.key+':'+i)?.focus({preventScroll:true});
          });
        }
        control.append(group);
      }
      if(entry.requiresOutcome&&!hit)incomplete=true;
      const survival=hit==='critical'?entry.criticalSurvival:entry.survival;
      const remaining=hit==='critical'?entry.criticalEndingHp:entry.endingHp;
      for(const effect of entry.statDebuffs??[]){
        const landedHit=effect.criticalOnly?hit==='critical':['hit','critical'].includes(hit);
        if(effect.phase==='after'&&(!landedHit||!entry.resourceForecast&&(!(remaining>0)||survival)))continue;
        if(effect.chance===0||effect.chance===100){
          control.append(node('p',name+' · '+effect.name+(effect.chance===0?' cannot land':' always lands'),'map-turn-outcome-caption'));
          continue;
        }
        const id=entry.key+':'+effect.key,key='ailment:'+id;
        const select=node('select'),label=node('label',name+' · '+effect.name+' ('+effect.chance+'% · '+(effect.phase==='before'?'before damage':effect.phase==='after'?'on hit':'on resolve')+')');
        select.dataset.mapTurnStatOutcome=id;
        select.append(option('Choose a debuff outcome',''),option('Landed','landed'),option('Resisted','resisted'));
        select.value=rollChoice[key]||'';
        select.addEventListener('change',()=>{
          rollChoice={...rollChoice,[key]:select.value};draw();
          [...container.querySelectorAll('[data-map-turn-stat-outcome]')].find(el=>el.dataset.mapTurnStatOutcome===id)?.focus({preventScroll:true});
        });
        label.append(select);control.append(label);
        if(!select.value)incomplete=true;
      }
      const statuses=entry.manualStatuses??(entry.manualStatus?[entry.manualStatus]:[]);
      for(const ailment of statuses)if((ailment.criticalOnly?hit==='critical':['hit','critical'].includes(hit))&&remaining>0&&!survival&&ailment.chance!==0){
        const id=statuses.length>1?entry.key+':'+ailment.key:entry.key, key='ailment:'+id;
        const status=node('select'), label=node('label',name+' · '+ailment.name+(ailment.clock==='ticks'?' ('+ailment.turns+' ticks)':'')),landed=option('Landed','landed');
        status.append(option('Choose a status outcome',''),option('Resisted','resisted'),landed);
        status.value=rollChoice[key]||'';
        status.dataset.mapTurnStatusOutcome=id;
        status.addEventListener('change',()=>{
          rollChoice={...rollChoice,[key]:status.value};draw();
          [...container.querySelectorAll('[data-map-turn-status-outcome]')].find(el=>el.dataset.mapTurnStatusOutcome===id)?.focus({preventScroll:true});
        });
        if(ailment.blocked){landed.disabled=true;label.title=ailment.blocked;}
        label.append(status);control.append(label);
        if(!status.value)incomplete=true;
      }
    }
    return incomplete;
  }
  function toggleMultiTarget(key,limit){
    if(targetChoices.includes(key)){
      targetChoices=targetChoices.filter(target=>target!==key);
      const {[key]:removed,...remaining}=rollChoice;rollChoice=remaining;
    }else if(targetChoices.length<limit)targetChoices=[...targetChoices,key];
    draw();
  }
  function renderMultiTargetControls(control,targetsOnMap,origin,chosen,cancel,focusControl){
    const limit=chosen.multiTargetLimit, candidates=chosen.targets??[];
    const selectedKeys=targetChoices.filter(key=>candidates.some(target=>target.key===key));
    targetChoices=selectedKeys;
    const unitByKey=new Map(origin.units.map(unit=>[unit.key,unit]));
    const source=lead(origin), count=selectedKeys.length;
    const header=node('section','','map-turn-target-hud');header.setAttribute('aria-label','Targeting');
    const prompt=node('p','Select up to '+limit+' targets · '+chosen.name+' · '+count+'/'+limit+' selected','map-turn-target-prompt');
    const inspect=(unit,button)=>{
      const dialog=unitCombatDialog(unit,origin);
      container.querySelector('.map-turn-sim')?.append(dialog);
      dialog.addEventListener('close',()=>button.focus({preventScroll:true}),{once:true});
      if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
    };
    prompt.setAttribute('role','status');header.append(prompt,targetCombatCard(source,'caster',{inspect}));
    const tray=node('section','','map-turn-target-tray');
    tray.append(node('strong','Selected targets · '+count+'/'+limit));
    if(!count)tray.append(node('span','Choose highlighted units or use the target list.'));
    const list=node('div','','map-turn-in-range');
    list.setAttribute('role','group');list.setAttribute('aria-label','Targets in range');
    for(const {key} of candidates){
      const unit=unitByKey.get(key);if(!unit)continue;
      const selected=selectedKeys.includes(key), available=selected||count<limit;
      targetsOnMap.set(key,{selectable:available,selected,multiLimit:limit});
      const button=targetPortraitButton(unit,source,selected,()=>{
        toggleMultiTarget(key,limit);
        container.querySelector('[data-map-turn-multi-target="'+key+'"]')?.focus({preventScroll:true});
      });
      button.dataset.mapTurnMultiTarget=key;button.disabled=!available;
      button.setAttribute('aria-pressed',String(selected));list.append(button);
      if(selected){
        const chip=node('div','','map-turn-target-tray-unit');
        const remove=actionButton('−',()=>{
          toggleMultiTarget(key,limit);
          container.querySelector('[data-map-turn-multi-target="'+key+'"]')?.focus({preventScroll:true});
        });
        remove.setAttribute('aria-label','Remove '+unit.label);
        chip.append(unitTag(unit,true),remove);tray.append(chip);
      }
    }
    if(count){
      const clear=actionButton('Clear targets',()=>{targetChoices=[];sequenceTargetKey='';rollChoice={};draw();focusControl(actionGroup);});
      tray.append(clear);
    }
    header.append(list);
    let canConfirm=false;
    if(count){
      const preview=previewMapAction(origin,{moveId:chosen.id,targetKeys:selectedKeys,...firstStepOutcomes()});
      if(preview.error)control.append(node('p',preview.error,'map-turn-alert'));
      else{
        const affected=preview.targets;
        for(const entry of affected)targetsOnMap.set(entry.key,{...targetsOnMap.get(entry.key),affected:true});
        if(chosen.kind==='damage'&&affected.some(entry=>unitByKey.get(entry.key)?.side===source?.side))
          control.append(node('p','Friendly fire: this move can damage your team.','map-turn-alert'));
        if(affected.length)control.append(showBattleInsights?renderMapTurnInsights(origin,source,affected,null,{showTeams:false}):renderForecast(source,affected,origin.units));
        const details=calculationDetails(affected);if(details)control.append(details);
        const chances=renderStatusChances(affected);if(chances)control.append(chances);
        if(chosen.castSpeed>0&&!chosen.previewOnly){
          const ticks=mapCastTicks(chosen.castSpeed,chosen.castTimeDelta);
          control.append(node('p','Resolves on tick '+number(state.tick+ticks)+'. '+(chosen.kind==='damage'?'Choose hit outcomes at resolution. ':chosen.kind==='status'?'Choose status outcomes at resolution. ':'' )+'If a selected unit changes panels or goes out of range, the cast pauses.'));
          canConfirm=affected.length>0&&!affected.some(row=>row.forecastError);
        }else if(!chosen.previewOnly){
          canConfirm=affected.length>0&&!addOutcomeControls(control,affected)&&!affected.some(row=>row.forecastError);
          if(canConfirm&&(chosen.sequence?.some(step=>step.executable)||mayReviewFollowUp(origin,chosen)))
            canConfirm=!addDeferredOutcome(control,()=>resolveMapAction(origin,{moveId:chosen.id,targetKeys:selectedKeys,...firstStepOutcomes(),...sequenceAim()}));
        }
      }
    }
    return {header,...reviewFooter(tray,{kind:'action',cancel,
      label:chosen.previewOnly?'Forecast only':chosen.castSpeed>0?'Begin cast':'Confirm',
      commit:()=>doAction(chosen),disabled:!canConfirm})};
  }
  const mayReviewFollowUp=(origin,move)=>move?.kind==='damage'&&!move.isBasic&&!move.isEvocation&&!move.resourceDrain&&
    origin.units.some(unit=>['personal','ally'].some(lane=>unit.status?.['map-follow-up:'+lane]?.command?.battle?.preHitElementDebuffs?.length));
  // Ask only after the primary outcomes determine who survives and which
  // child actually fires. The projection spends no action or resources.
  function addDeferredOutcome(control,produce){
    const result=produce();
    if(result.awaitingSharedCt){
      const choice='ailment:shared-ct';
      const field=node('label','CT Up for the whole area ('+result.awaitingSharedCt.chance+'%)');
      const picker=node('select');
      picker.dataset.mapTurnSharedCt='true';
      picker.append(option('Choose one outcome',''),option('Triggered','landed'),option('Did not trigger','resisted'));
      picker.addEventListener('change',()=>{rollChoice={...rollChoice,[choice]:picker.value};draw();
        container.querySelector('[data-map-turn-shared-ct]')?.focus({preventScroll:true});});
      field.append(picker);control.append(field);
      return true;
    }
    if(result.awaitingFollowUpDebuff){
      const {targetKey,targetName,sourceName,key,name,chance}=result.awaitingFollowUpDebuff;
      const choice='ailment:'+targetKey+':'+key;
      const field=node('label',sourceName+'’s follow-up → '+targetName+' · '+name+' ('+chance+'%)');
      const picker=node('select');
      picker.dataset.mapTurnFollowUpOutcome=choice;
      picker.append(option('Choose a debuff outcome',''),option('Landed','landed'),option('Resisted','resisted'));
      picker.addEventListener('change',()=>{rollChoice={...rollChoice,[choice]:picker.value};draw();
        container.querySelector('[data-map-turn-follow-up-outcome]')?.focus({preventScroll:true});});
      field.append(picker);control.append(field);
      return true;
    }
    if(!result.awaitingSequence){
      if(!result.used&&result.error)control.append(node('p',result.error,'map-turn-alert'));
      return !result.used;
    }
    const {name,targets,tiles}=result.awaitingSequence;
    const choices=tiles?tiles.map(tile=>({key:'tile:'+tile.x+','+tile.y,name:'Column '+tile.x+', row '+tile.y})):targets??[];
    if(!choices.length){
      control.append(node('p',result.error,'map-turn-alert'));return true;
    }
    const field=node('label',name+(tiles?': choose a panel':': choose the next recipient'));
    const picker=node('select');
    picker.dataset.mapTurnSequenceTarget='true';
    picker.append(option(tiles?'Choose a panel':'Choose an ally',''),...choices.map(row=>option(row.name,row.key)));
    picker.value=choices.some(row=>row.key===sequenceTargetKey)?sequenceTargetKey:'';
    picker.addEventListener('change',()=>{sequenceTargetKey=picker.value;draw();
      container.querySelector('[data-map-turn-sequence-target]')?.focus({preventScroll:true});});
    field.append(picker);control.append(field);
    return !picker.value;
  }
  function firstStepOutcomes(){
    return {hitOutcomes:Object.fromEntries(Object.entries(rollChoice).filter(([key])=>!key.startsWith('ailment:'))),
      statusOutcomes:Object.fromEntries(Object.entries(rollChoice).filter(([key])=>key.startsWith('ailment:')).map(([key,value])=>[key.slice(8),value]))};
  }
  function renderPendingCast(control){
    const cast=activeMapCast(state);
    if(!cast)return;
    const preview=previewPendingMapCast(state,cast,firstStepOutcomes());
    control.append(node('p',cast.name+' · Tick '+number(state.tick)));
    if(preview.effect)control.append(node('p',preview.effect));
    if(preview.error)control.append(node('p',preview.error,'map-turn-alert'));
    const affected=preview.targets??[];
    if(affected.length)control.append(showBattleInsights?renderMapTurnInsights(state,lead(state),affected,null,{showTeams:false}):renderForecast(lead(state),affected,state.units));
    const details=calculationDetails(affected);if(details)control.append(details);
    const chances=renderStatusChances(affected);if(chances)control.append(chances);
    const incomplete=addOutcomeControls(control,affected);
    const move=lead(state)?.report?.moves?.find(row=>row.id===cast.moveId);
    const sequenceIncomplete=!incomplete&&affected.length&&(move?.battle?.sequence?.some(step=>step.executable)||mayReviewFollowUp(state,move?.battle))&&
      addDeferredOutcome(control,()=>resolvePendingMapCast(state,cast,{...firstStepOutcomes(),...sequenceAim()}));
    const context=node('div','','map-turn-review-context');
    context.append(node('strong',cast.name),node('span','Resolves now · Tick '+number(state.tick)));
    return reviewFooter(context,{kind:'cast',label:preview.held?'Cast on hold':affected.length?'Resolve '+cast.name:'Continue',disabled:incomplete||sequenceIncomplete||preview.held,commit:()=>change(()=>{
      const result=resolvePendingMapCast(state,cast,{
        ...sequenceAim(),hitOutcomes:Object.fromEntries(Object.entries(rollChoice).filter(([key])=>!key.startsWith('ailment:'))),
        statusOutcomes:Object.fromEntries(Object.entries(rollChoice).filter(([key])=>key.startsWith('ailment:')).map(([key,value])=>[key.slice(8),value]))
      });
      const resolved=finishMapCast(state,result);
      const next=advanceBattle(resolved);
      const move=lead(state)?.report?.moves?.find(move=>move.id===cast.moveId)??{id:cast.moveId};
      record('cast',state,'Resolve '+cast.name,practiceWindow(state,resolved,move,'Resolve '+cast.name,result,result.fizzle?'fizzled':'released'));
      return next;
    },{kind:'cast',moveId:String(cast.moveId),outcomes:{...rollChoice},...sequenceAim()})});
  }
  // Action model adapter kept separate from board and turn progression.
  function renderActionControls(control,targetsOnMap,commandSlot,canAct){
    const origin=canAct?plannedActionState():state;
    if(canAct)runtimeOptions??=battleActionOptions(origin);
    const actions=(Array.isArray(runtimeOptions)?runtimeOptions:runtimeOptions?.actions)??[];
    const isAttack=action=>action.isBasic===true||action.basic===true||/^(?:attack|normal attack|basic attack)$/i.test(action.name??'');
    const commands=node('div','','map-turn-commands map-turn-command-dock');
    commands.setAttribute('role','group');commands.setAttribute('aria-label','Battle commands');
    const focusControl=(fallback='')=>(container.querySelector('[data-map-turn-aim], [data-map-turn-ability]:not(:disabled), [data-map-turn-portrait-target]:not(:disabled)')||
      (fallback&&container.querySelector('[data-map-turn-command="'+fallback+'"]')))?.focus({preventScroll:true});
    const attack=actions.find(isAttack);
    const list=actions.filter(action=>!isAttack(action)&&!action.isEvocation);
    const summons=actions.filter(action=>action.isEvocation);
    const selectCommand=(group,id='')=>{
      const selection=actions.find(action=>String(action.id)===String(id));
      actionGroup=group;actionChoice=String(id);targetChoice=selection?.autoTargetSelf?origin.activeKey:'';targetChoices=[];sequenceTargetKey='';rollChoice={};inspectChoice='';draw();
      focusControl(group||'ability');
    };
    const command=(label,key,click,group,disabled=false,reason='',esper=null,charge=0)=>{
      const button=actionButton('',click);
      button.classList.add('map-turn-command');button.dataset.mapTurnCommand=key;button.disabled=disabled;
      const icon=node('span','','map-turn-command-icon');icon.setAttribute('aria-hidden','true');
      if(key==='esper'){
        const pct=Number.isFinite(charge)?Math.min(100,Math.max(0,charge)):0;
        const orb=node('span','','map-turn-esper-orb');
        orb.dataset.mapTurnEvocationCharge=String(pct);
        orb.setAttribute('style','--map-turn-orb-charge:'+pct+'%');
        orb.append(node('span','','map-turn-esper-fill'),node('span','','map-turn-esper-glass'));
        const portrait=safePortrait(esper?.portrait);
        if(portrait){
          const addPortrait=className=>{
            const art=node('img');art.src=portrait;art.alt='';art.draggable=false;art.className=className;return art;
          };
          const art=addPortrait('map-turn-esper-silhouette');
          const lit=addPortrait('map-turn-esper-lit');
          art.addEventListener('error',()=>{art.remove();lit.remove();orb.append(battleHudIcon(key));},{once:true});
          orb.append(art,lit);
        }else orb.append(battleHudIcon(key));
        icon.classList.add('map-turn-esper-icon');icon.append(orb);
        button.setAttribute('aria-description',(esper?.name?esper.name+' · ':'')+'Evocation '+number(pct)+'%');
        button.title=[esper?.name,'Evocation '+number(pct)+'%',reason&&reason!==esper?.name?reason:''].filter(Boolean).join(' · ');
      }else icon.append(battleHudIcon(key));
      button.append(icon,node('span',label,'map-turn-command-label'));button.setAttribute('aria-label',label);
      if(group)button.setAttribute('aria-pressed',String(actionGroup===group));
      if(reason&&key!=='esper')button.title=reason;
      return button;
    };
    const rollConfusion=()=>{
      const projected=state.phase==='move'?reachableTiles(state).map(tile=>({
        tile:{x:tile.x,y:tile.y},board:moveActiveUnit(state,tile.x,tile.y)
      })):[];
      const plan=planMapConfusion(state,projected,Math.random());
      if(!plan)return;
      confusionReview={board:state,...plan};
      actionGroup='';actionChoice='';moveChoice=null;targetChoice='';targetChoices=[];sequenceTargetKey='';rollChoice={};runtimeOptions=null;
      if(plan.selected?.positions.length===1)selectConfusionPosition(plan.selected.positions[0]);
      else draw();
    };
    const selectConfusionPosition=pos=>{
      if(confusionReview?.board!==state||!confusionReview.selected?.positions.includes(pos))return;
      moveChoice=pos.tile;actionGroup='attack';actionChoice=pos.moveId;targetChoice=confusionReview.selected.key;
      targetChoices=[];sequenceTargetKey='';rollChoice={};runtimeOptions=null;inspectChoice='';draw();
      focusControl('attack');
    };
    const review=confusionReview?.board===state?confusionReview:null;
    const locked=review?.selected??null;
    const actor=lead(state),side=actor?.side,evocation=state.evocation?.[side];
    const esper=actor?.report?.battle?.esper, disabledReason=mapDisableReason(actor);
    commands.append(
      command('Attack','attack',()=>selectCommand('attack',attack?.id),'attack',!canAct||!attack||attack.disabled||Boolean(locked),attack?.reason),
      command('Abilities','ability',()=>selectCommand('ability'),'ability',!canAct||!list.length||!!disabledReason||Boolean(locked),disabledReason),
      command('Esper','esper',()=>selectCommand('esper',summons.find(action=>!action.disabled)?.id??''),'esper',!canAct||!summons.some(action=>!action.disabled),summons[0]?.reason||esper?.name||(!summons.length?'No equipped Esper evocation.':''),esper,evocation),
      command('Wait','wait',()=>doAction(null),'',!['move','action'].includes(state.phase)||Boolean(locked))
    );
    commandSlot.append(commands);
    if(canAct&&(review||planMapConfusion(state))){
      const panel=node('section','','map-turn-selected-action');
      panel.append(node('h4','Confusion'));
      if(!review)panel.append(actionButton('Roll Confusion target',rollConfusion));
      else{
        if(review.wait)panel.append(node('p','No basic attack is reachable. Move toward a unit if possible, then Wait.'));
        else{
          panel.append(node('p','Selected target: '+locked.name+'.'));
          if(locked.positions.length>1){
            panel.append(node('p','More than one panel can reach this target. Choose the panel; the game’s tiebreak is not verified here.'));
            for(const pos of locked.positions)panel.append(actionButton(pos.tile?'Attack from '+pos.tile.x+', '+pos.tile.y:'Attack from here',()=>selectConfusionPosition(pos)));
          }
        }
        panel.append(actionButton('Leave Confusion preview',()=>{
          confusionReview=null;moveChoice=null;runtimeOptions=null;selectCommand('');
        }));
      }
      control.append(panel);
    }
    if(!canAct||!actionGroup)return;
    if(origin!==state)control.append(node('p','From column '+moveChoice.x+', row '+moveChoice.y+'. Confirming the action will move the unit there first.','map-turn-action-origin'));
    const chosen=actions.find(action=>String(action.id)===actionChoice);
    if(actionGroup==='ability'||actionGroup==='esper'){
      const inspected=actions.find(action=>String(action.id)===inspectChoice);
      if(inspected){
        control.append(renderAbilityInspect(inspected,()=>selectCommand(actionGroup,inspected.id),()=>{inspectChoice='';draw();focusControl();}));
      }else if(chosen){
        const panel=node('section','','map-turn-selected-action');
        const heading=node('div','','map-turn-inspect-heading');
        const back=actionButton('Change',()=>selectCommand(actionGroup));back.setAttribute('aria-label','Change ability');
        heading.append(node('h4',chosen.name),back);
        panel.append(heading,abilityMeta(chosen));control.append(panel);
      }else{
        const groups=new Map([
          ['Limit Burst',[]],['Party Buffs',[]],['Self Buffs',[]],['TP Abilities',[]],['Attacks',[]],['Other',[]]
        ]);
        for(const action of list){
          const buff=action.kind==='buff'||action.isBuff;
          const group=action.isLimitBreak?'Limit Burst':buff&&action.targetSide==='ally'?'Party Buffs':buff&&action.targetSide==='self'?'Self Buffs':
            action.kind==='damage'?'Attacks':action.tp>0?'TP Abilities':'Other';
          groups.get(group).push(action);
        }
        const blocks=actionGroup==='esper'?[['Esper evocation',summons]]:[...groups];
        const picker=node('section','','map-turn-ability-picker');
        const bar=node('div','','map-turn-inspect-heading');
        bar.classList.add('map-turn-picker-header');
        bar.append(node('h4',actionGroup==='esper'?'Esper':'Abilities'),reportClose(()=>selectCommand('')));
        picker.append(bar);
        for(const [heading,entries] of blocks){
          if(!entries.length)continue;
          const abilityList=node('div','','map-turn-ability-list');
          abilityList.setAttribute('aria-label',heading);abilityList.append(node('h5',heading));
          for(const action of entries){
            const row=node('div','','map-turn-ability-row');
            if(action.isLimitBreak)row.classList.add('is-limit');
            const button=actionButton('',()=>selectCommand(actionGroup,action.id));
            button.append(node('strong',action.name,'map-turn-ability-name'));
            button.dataset.mapTurnAbility='true';
            button.disabled=Boolean(action.disabled);
            button.setAttribute('aria-pressed',String(actionChoice===String(action.id)));
            button.append(abilityMeta(action));
            if(action.disabled)button.append(node('small',action.reason||'Unavailable'));
            if(action.previewOnly&&!action.disabled)button.append(node('small','Forecast only'));
            const inspect=actionButton('',()=>{
              inspectChoice=inspectChoice===String(action.id)?'':String(action.id);draw();
              if(inspectChoice)container.querySelector('[data-map-turn-inspect]')?.focus({preventScroll:true});
            });
            inspect.append(reportInspectIcon());
            inspect.title='Inspect '+action.name;inspect.setAttribute('aria-label','Inspect '+action.name);
            inspect.setAttribute('aria-expanded',String(inspectChoice===String(action.id)));
            inspect.classList.add('map-turn-inspect-button');
            row.append(button,inspect);abilityList.append(row);
          }
          picker.append(abilityList);
        }
        control.append(picker);
      }
    }
    if(actionGroup==='attack'&&!locked){
      const bar=node('div','','map-turn-inspect-heading');
      bar.append(node('h4','Attack'),reportClose(()=>selectCommand('')));control.append(bar);
    }
    if(chosen?.unmodeledEffects?.length)control.append(node('p','Not simulated: '+chosen.unmodeledEffects.join(', ')+'.','map-turn-alert'));
    if(chosen?.disabled){control.append(node('p',chosen.reason||'No valid target.','map-turn-alert'));return;}
    if(chosen?.multiTargetLimit>1){
      const initialGroup=actionGroup;
      return renderMultiTargetControls(control,targetsOnMap,origin,chosen,()=>selectCommand(initialGroup),focusControl);
    }
    if(chosen){
      const candidateKeys=[];
      const portraitList=node('div','','map-turn-in-range');
      portraitList.setAttribute('role','group');portraitList.setAttribute('aria-label','Targets in range');
      for(const entry of chosen.targets??[]){
        const key=typeof entry==='object'?entry.key:entry;
        const unit=origin.units.find(unit=>unit.key===key);
        if(!unit||locked&&key!==locked.key)continue;
        candidateKeys.push(key);
        targetsOnMap.set(key,{selectable:true,selected:targetChoice===key});
        portraitList.append(targetPortraitButton(unit,lead(origin),targetChoice===key,()=>{
          targetChoice=key;rollChoice={};draw();
          [...container.querySelectorAll('[data-map-turn-portrait-target]')].find(el=>el.dataset.mapTurnPortraitTarget===key)?.focus({preventScroll:true});
        }));
      }
      for(const tile of chosen.aimTiles??[]){
        const key='tile:'+coordinate(tile);
        targetsOnMap.set(key,{selectable:true,selected:targetChoice===key});
      }
      const selectedTile=(chosen.aimTiles??[]).find(tile=>'tile:'+coordinate(tile)===targetChoice);
      const currentTarget=origin.units.find(unit=>unit.key===targetChoice);
      const hasAim=Boolean(currentTarget||selectedTile);
      const source=lead(origin);
      const inspect=(unit,button)=>{
        const dialog=unitCombatDialog(unit,origin);
        container.querySelector('.map-turn-sim')?.append(dialog);
        dialog.addEventListener('close',()=>button.focus({preventScroll:true}),{once:true});
        if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
      };
      const clearTarget=()=>{if(locked)return;targetChoice='';targetChoices=[];sequenceTargetKey='';rollChoice={};draw();focusControl(actionGroup);};
      const initialGroup=actionGroup;
      const cancel=()=>{
        // Cancel exits targeting without committing the planned move or a resource cost.
        if(initialGroup==='attack'){
          if(locked){confusionReview=null;moveChoice=null;runtimeOptions=null;}
          selectCommand('');
          container.querySelector('[data-map-turn-command="attack"]')?.focus({preventScroll:true});
        }else selectCommand(initialGroup);
      };
      const header=node('section','','map-turn-target-hud');
      header.setAttribute('aria-label','Targeting');
      const prompt=node('p',chosen.casterAttackArea?(chosen.affectedSide==='any'?'Review allies and enemies around caster · ':'Review enemies around caster · ')+chosen.name:hasAim?'Review target · '+chosen.name:'Select a target · '+chosen.name,'map-turn-target-prompt');
      prompt.setAttribute('role','status');
      const portraits=node('div','','map-turn-target-portraits');
      const cycle=delta=>{
        const cursor=candidateKeys.indexOf(targetChoice);
        targetChoice=candidateKeys[(cursor+delta+candidateKeys.length)%candidateKeys.length];
        rollChoice={};draw();
        container.querySelector('[data-map-turn-target-cycle="'+delta+'"]')?.focus({preventScroll:true});
      };
      portraits.append(targetCombatCard(source,'caster',{inspect}));
      if(!chosen.casterAttackArea)portraits.append(targetCombatCard(currentTarget,'recipient',{inspect,actor:source,cycle:candidateKeys.length>1?cycle:null}));
      header.append(prompt,portraits);
      if(!chosen.casterAttackArea)header.append(portraitList);
      const tray=node('section','','map-turn-target-tray');
      tray.append(node('strong',chosen.casterAttackArea?'Centered on caster':'Selected target'));
      if(hasAim&&!chosen.casterAttackArea){
        const selected=node('div','','map-turn-target-tray-unit');
        const remove=actionButton('−',clearTarget);
        remove.setAttribute('aria-label','Remove selected target');
        selected.append(currentTarget?unitTag(currentTarget,true):node('span','Column '+selectedTile.x+', row '+selectedTile.y));
        if(!locked)selected.append(remove);tray.append(selected);
      }else if(!chosen.casterAttackArea)tray.append(node('span',chosen.directionalLine?(chosen.aimTiles?.length?'Choose a highlighted unit or panel to aim the full area.':'Choose a highlighted unit to aim the full line.'):
        chosen.aimTiles?.length?'Choose a highlighted unit or panel.':'Choose a highlighted unit.'));
      let canConfirm=false;
      if(chosen.previewOnly)control.append(node('p','Forecast only. Status chances are separate; no outcomes or costs are applied.','map-turn-alert'));
      if(hasAim){
        const aim=selectedTile?{tile:selectedTile}:{targetKey:targetChoice};
        const preview=previewMapAction(origin,{moveId:chosen.id,...aim,...firstStepOutcomes()});
        if(preview?.error)control.append(node('p',preview.error,'map-turn-alert'));
        else{
          if(preview?.landing)control.append(node('p','Landing panel: column '+preview.landing.x+', row '+preview.landing.y+'.','map-turn-action-origin'));
          if(preview?.effect)control.append(node('p',preview.effect));
          const affected=preview?.targets??[];
          for(const entry of affected)targetsOnMap.set(entry.key,{...targetsOnMap.get(entry.key),affected:true});
          if(chosen.kind==='damage'&&affected.some(entry=>origin.units.find(unit=>unit.key===entry.key)?.side===source?.side))
            control.append(node('p','Friendly fire: this move can damage your team.','map-turn-alert'));
          if(affected.length)control.append(showBattleInsights?renderMapTurnInsights(origin,source,affected,null,{showTeams:false}):renderForecast(source,affected,origin.units));
          const chances=renderStatusChances(affected);if(chances)control.append(chances);
          const primary=affected.find(entry=>entry.key===targetChoice);
          if(Number.isFinite(primary?.hitChance)||Number.isFinite(primary?.damage)||Number.isFinite(primary?.healed)){
            const insight=node('div','','map-turn-target-readout');
            if(Number.isFinite(primary.hitChance))insight.append(node('span',number(primary.hitChance)+'% hit'));
            if(Number.isFinite(primary.damage))insight.append(node('strong',number(primary.damage)+' damage if hit'));
            if(Number.isFinite(primary.healed))insight.append(node('strong',number(primary.healed)+' HP restored'));
            if(insight.children.length)header.append(insight);
          }
          const details=calculationDetails(affected);if(details)control.append(details);
          if(chosen.previewOnly)canConfirm=false;
          else if(chosen.castSpeed>0){
            const ticks=mapCastTicks(chosen.castSpeed,chosen.castTimeDelta);
            control.append(node('p','Resolves on tick '+number(state.tick+ticks)+'.'+(chosen.kind==='revive'?' Choose the revival outcome at resolution.':chosen.kind==='status'?' Choose status outcomes at resolution.':chosen.kind==='damage'?' Choose hit outcomes at resolution.':'')));
            canConfirm=affected.length>0&&!affected.some(row=>row.forecastError);
          }else {
            canConfirm=(affected.length>0||Boolean(preview.landing))&&!addOutcomeControls(control,affected)&&!affected.some(row=>row.forecastError);
            if(canConfirm&&(chosen.sharedCtRoll||chosen.sequence?.some(step=>step.executable)||mayReviewFollowUp(origin,chosen)))
              canConfirm=!addDeferredOutcome(control,()=>resolveMapAction(origin,{moveId:chosen.id,...aim,...firstStepOutcomes(),...sequenceAim()}));
          }
          if(canConfirm&&!history.length){
            try{
              const comparison=openingCtComparison(origin,chosen,{...aim,...firstStepOutcomes(),...sequenceAim()});
              if(comparison)control.append(renderOpeningCtComparison(origin,chosen,comparison));
            }catch{}
          }
        }
      }
      return {header,...reviewFooter(tray,{kind:'action',cancel,
        label:chosen.previewOnly?'Forecast only':chosen.castSpeed>0?'Begin cast':'Confirm',
        commit:()=>doAction(chosen,selectedTile?{tile:selectedTile}:{}),disabled:!canConfirm})};
    }
  }
  draw();
  return {reset:restart,destroy:()=>container.replaceChildren()};
}
function simulatorAutoOptions(state,onClose,onApply){
  const dialog=node('dialog','','map-turn-settings-dialog');
  dialog.setAttribute('aria-label','Advanced Options for Auto');
  dialog.setAttribute('closedby','closerequest');
  dialog.addEventListener('cancel',event=>{event.preventDefault();onClose();});
  const head=node('header');
  head.append(node('h3','Advanced Options'),actionButton('Cancel',onClose));
  const body=node('div','','map-turn-settings-body');
  body.append(node('p','Checked moves are allowed on Auto, not prioritized. Unchecked moves remain available manually. Charm ignores these choices.'));
  const selects=node('label','Unit'), unitSelect=node('select');
  unitSelect.dataset.mapTurnAutoUnit='true';
  for(const u of state.units){
    const option=node('option',(u.label||u.key)+' · '+sideName(u.side)+(u.slot?' '+u.slot:''));
    option.value=u.key;unitSelect.append(option);
  }
  unitSelect.value=state.activeKey??state.units[0]?.key??'';
  selects.append(unitSelect);body.append(selects);
  const movesSection=node('fieldset');
  const pending=new Map(state.units.map(u=>[u.key,new Set(u.autoDisabledMoves??[])]));
  const populate=()=>{
    movesSection.replaceChildren(node('legend','Moves allowed on Auto'));
    const unit=state.units.find(row=>row.key===unitSelect.value);
    if(!unit)return;
    const moves=new Map(((unit.report?.attacker??unit.report)?.moves??[]).filter(move=>move.battle).map(move=>[move.id,move]));
    if(!moves.size)movesSection.append(node('p','No moves loaded for this unit.'));
    for(const move of moves.values()){
      const name=move.name||move.id, label=node('label','','map-turn-settings-flag');
      const input=node('input');input.type='checkbox';
      input.dataset.mapTurnAutoMove=move.id;
      input.checked=!pending.get(unit.key).has(move.id);
      input.addEventListener('change',()=>input.checked?pending.get(unit.key).delete(move.id):pending.get(unit.key).add(move.id));
      label.append(input,name);movesSection.append(label);
    }
  };
  unitSelect.addEventListener('change',populate);populate();body.append(movesSection);
  const footer=node('footer','','map-turn-settings-footer');
  footer.append(actionButton('Apply Auto choices',()=>onApply(new Map([...pending].map(([key,values])=>[key,[...values]])))));
  dialog.append(head,body,footer);
  return dialog;
}
function simulatorSettings({state,scenarioMode,customEffects,manualFacing,showBattleInsights,onClose,onReset,onApply}){
  const dialog=node('dialog','','map-turn-settings-dialog');
  dialog.setAttribute('aria-label','Simulator settings');dialog.setAttribute('closedby','any');
  dialog.addEventListener('cancel',event=>{event.preventDefault();onClose();});
  dialog.addEventListener('close',onClose);
  const title=node('header');title.append(node('h3','Simulator settings'),actionButton('Close settings',onClose));dialog.append(title);
  const page=node('div','','map-turn-settings-body');
  const battle=node('fieldset');battle.append(node('legend','Battle controls'));
  const gauges=[];
  for(const side of state.sides){
    const label=node('label',sideName(side)+' evocation gauge (%)');
    const input=node('input');input.type='number';input.min='0';input.max='100';input.step='1';input.required=true;
    input.value=String(state.evocation?.[side]??0);input.dataset.mapTurnGauge=side;gauges.push([side,input]);
    label.append(input);battle.append(label);
  }
  const flag=(label,checked)=>{
    const row=node('label','','map-turn-settings-flag');
    const input=node('input');input.type='checkbox';input.checked=checked;row.append(input,label);battle.append(row);return input;
  };
  const facing=flag('Choose facing manually at the end of a turn',manualFacing);facing.dataset.mapTurnManualFacing='true';
  const insights=flag('Show team HP and KO forecasts',showBattleInsights);
  page.append(battle);
  const map=node('fieldset');map.append(node('legend','Map effects'));
  const label=node('label','Ruleset');
  const mode=node('select');mode.dataset.mapTurnEffectsMode='true';
  mode.append(option('This map’s defaults','map'),option('Custom effects','custom'),option('No map effects','off'));mode.value=scenarioMode;
  label.append(mode);map.append(label,node('p','Supported effects apply to both teams from this point forward. They don’t change moves already taken.','source-note'));
  if(state.rules?.applied?.length)map.append(node('p','In effect: '+state.rules.applied.join(' · '),'map-turn-scenario-applied'));
  const custom=node('div','','map-turn-effect-fields');custom.hidden=scenarioMode!=='custom';
  mode.addEventListener('change',()=>{custom.hidden=mode.value!=='custom';});
  const effectInputs=[];
  for(const effect of mapScenarioEffects){
    const field=node('label',effect.name);
    const input=node('input');input.type='number';input.min='-300';input.max='300';input.step='1';
    input.placeholder='0';input.value=customEffects[effect.id]?String(customEffects[effect.id]):'';input.dataset.mapTurnEffect=effect.id;
    const presets=[...new Set((state.rules?.catalog??[]).filter(row=>row.id===effect.id).flatMap(row=>row.values??[]).filter(value=>/^[+-]\d+$/.test(value)))];
    if(presets.length){
      const id='map-effect-'+effect.id;input.setAttribute('list',id);
      const options=node('datalist');options.id=id;for(const v of presets)options.append(option(v,String(Number(v))));
      field.append(input,options,node('small','Archive: '+presets.join(', ')));
    }else field.append(input);
    custom.append(field);effectInputs.push([effect.id,input]);
  }
  map.append(custom);
  const archive=node('details','','map-turn-effect-archive');
  archive.append(node('summary','Archive rules and coverage'));
  const list=node('ul');let shown=0;
  for(const row of state.rules?.catalog??[]){
    const compatible=(row.values??[]).filter(description=>Object.hasOwn(readMapScenarioEffects([{...row,description}]).values,row.id));
    const line=row.name+((row.values??[]).length?' · '+row.values.join(', '):'')+' · '+
      (compatible.length?(compatible.length===row.values.length?'Supported':'Flat values only'):'Reference only');
    list.append(node('li',line));shown++;
  }
  if(shown)archive.append(list);else archive.append(node('p','No archived modifier list is available for this scenario.'));
  if(state.rules?.unmodeled?.length)archive.append(node('p','Not simulated on this map: '+state.rules.unmodeled.join(' · ')));
  map.append(archive);page.append(map);dialog.append(page);
  const foot=node('footer','','map-turn-settings-footer'),error=node('p','','map-turn-alert');error.hidden=true;error.setAttribute('role','alert');dialog.append(error);
  const n=input=>Number.isFinite(input.valueAsNumber)?input.valueAsNumber:Number(input.value||0);
  foot.append(actionButton('Reset simulation',onReset),actionButton('Apply settings',()=>{
    const gs=gauges.map(([side,input])=>[side,n(input)]);
    const rows=effectInputs.map(([id,input])=>[id,n(input)]);
    if(gs.some(([,v])=>!Number.isInteger(v)||v<0||v>100)||
      mode.value==='custom'&&rows.some(([,v])=>!Number.isInteger(v)||Math.abs(v)>300)){
      error.textContent='Use whole numbers within the displayed ranges.';error.hidden=false;return;
    }
    const values=mode.value==='custom'?normalizeMapScenarioEffects(Object.fromEntries(rows)):customEffects;
    onApply({gauges:gs,mode:mode.value,values,manual:facing.checked,insights:insights.checked});
  }));
  dialog.append(foot);return dialog;
}
function battleHudIcon(key){
  const art=key==='stats'?'/art/map-hud-stats.webp':null;
  if(art){const image=node('img');image.src=art;image.alt='';image.draggable=false;return image;}
  const paths={
    attack:'M4 20l4-4m3-1 8-8 1-4-4 1-8 8m-2-1 7 7M4 20l-1 1',
    ability:'m5 20 10-10m-1-5 1-3 2 3 4 1-3 2v4l-3-2-3 1 1-3-2-2zM4 8h4m-2-2v4',
    wait:'M5 3h14M5 21h14M7 4v3l5 5-5 5v3m10-16v3l-5 5 5 5v3',
    esper:'M12 2l2.6 6.8L22 12l-7.4 3.2L12 22l-2.6-6.8L2 12l7.4-3.2z',
    stats:'M9 5H5v4m10-4h4v4M5 15v4h4m10-4v4h-4M9 11h6m-3-3v6',
    zoom:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5m5-4h8',
    'zoom-in':'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5m5-4h8m-4-4v8'
  };
  if(typeof document.createElementNS!=='function')return node('span',({attack:'⚔',ability:'✦',wait:'⌛',esper:'✧',stats:'▤',zoom:'−','zoom-in':'+'})[key]??'');
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  const enamel={
    attack:[
      ['M20.8 2.5 19.6 8 9.8 17.8 6.2 14.2 16 4.4z','#f2da8e','#6a451e'],
      ['M19.4 4.1 17.4 6.5 8.8 15.1 7.6 14.3 17 5.1z','#fff5c9','none'],
      ['M6.8 14.6 9.4 17.2 5.5 21.1 2.9 18.5z','#a86c3e','#50301a'],
      ['M5 12.2 11.8 19 10.6 20.2 3.8 13.4z','#f7d485','#734a25'],
      ['M3.4 18.8 5.2 20.6 3.8 22 2 20.2z','#f7d485','#734a25']
    ],
    ability:[
      ['M8.4 14.4 10.2 16.2 4.3 22.1 2.5 20.3z','#e9be70','#65421c'],
      ['M14.2 6.4 17.6 9.8 9.6 17.8 6.2 14.4z','#ebce89','#65421c'],
      ['M17.3 1.6 18.7 5.6 22.4 7.2 18.7 8.5 17.3 12.1 15.8 8.5 12.2 7.2 15.8 5.6z','#ffe7a5','#805222'],
      ['M17.3 4.4 18.1 6.7 20.4 7.2 18.1 7.8 17.3 10 16.7 7.8 14.7 7.2 16.7 6.7z','#fff8d5','none'],
      ['M8.1 3.2 8.9 5.2 10.9 6 8.9 6.7 8.1 8.7 7.4 6.7 5.4 6 7.4 5.2z','#ffe7a5','none']
    ],
    wait:[
      ['M6 3.5h12l-.6 4-4.3 4.5 4.3 4.5.6 4H6l.6-4 4.3-4.5-4.3-4.5z','#fff2b4','#805322'],
      ['m7.6 5.4.6 2 3.8 4.1 3.8-4.1.6-2z','#733b2f','none'],
      ['m7.8 18.8 4.2-4.2 4.2 4.2z','#b46439','none'],
      ['M4.4 2.8h15.2v2.1H4.4zm0 16.3h15.2v2.1H4.4z','#fff0a9','#805322']
    ],
  }[key];
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:24,height:24,fill:'none',stroke:'currentColor','stroke-width':1.65,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
  if(enamel){
    for(const [d,fill,stroke] of enamel){
      const path=document.createElementNS(ns,'path');
      for(const [attr,val] of Object.entries({d,fill,stroke,'stroke-width':.62}))path.setAttribute(attr,val);
      svg.append(path);
    }
  }else{
    const path=document.createElementNS(ns,'path');path.setAttribute('d',paths[key]??paths.esper);svg.append(path);
  }
  return svg;
}
function unitCombatDialog(unit,state){
  const dialog=node('dialog','','map-turn-combat-sheet');
  dialog.setAttribute('aria-label',unit.label+' current statistics');
  const close=actionButton('Close',()=>typeof dialog.close==='function'?dialog.close():dialog.remove());
  dialog.addEventListener('close',()=>dialog.remove());
  const heading=node('header');heading.append(node('h3','Current statistics'),close);
  dialog.append(heading,unitTag(unit));
  const report=effectiveReport(unit,state),s=report?.stats??{};
  const groups=[
    ['Vitals',[['HP',unit.hp,unit.maxHp],['AP',unit.ap,unit.maxAp],['TP',unit.tp,unit.maxTp],['CT',unit.ct],['AGI',s.spd??unit.agi],['Move',effectiveMobility(unit).move],['Jump',effectiveMobility(unit).jump]]],
    ['Combat',[['ATK',s.atk],['MAG',s.mag],['DEX',s.dex],['Luck',s.luk],['DEF',s.def],['SPR',s.mnd],['Accuracy',s.hit],['Evasion',s.avd],['Critical',s.crt],['Critical evasion',s.crta],['Bravery',s.brv],['Faith',s.fai]]],
    ['Resistance',[['Slash',s.asl],['Pierce',s.api],['Strike',s.abl],['Missile',s.ash],['Magic',s.ama],['Unit',s.uar],['Area',s.aar],['Physical DR',s['physical-dr']??s.pdr],['Magic DR',s['magic-dr']??s.mdr]]],
    ['Penetration',[['DEF',s['def-pen']],['SPR',s['spr-pen']],['Slash',s['slash-pen']],['Pierce',s['pierce-pen']],['Strike',s['strike-pen']],['Missile',s['missile-pen']],['Magic',s['magic-pen']],['Unit',s['unit-pen']],['Area',s['area-pen']],['Physical DR',s['physical-dr-pen']],['Magic DR',s['magic-dr-pen']]]]
  ];
  for(const [title,rows] of groups){
    const values=rows.filter(([,value])=>Number.isFinite(value));if(!values.length)continue;
    const list=node('dl');for(const [label,value,max] of values)list.append(node('dt',label),node('dd',number(value)+(Number.isFinite(max)?' / '+number(max):'')));
    const section=node('section');section.append(node('h4',title),list);dialog.append(section);
  }
  const buffs=visibleMapBuffs(unit);
  if(report?.auraConflicts?.length)dialog.append(node('p','Overlapping aura effects are not included where their stacking is unknown.'));
  if(buffs.length){const section=node('section');section.append(node('h4','Active effects'));for(const label of buffs)section.append(node('span',label,'map-turn-buff-chip'));dialog.append(section);}
  return dialog;
}
function meter(label,value,max){
  const row=node('div','','map-turn-resource map-turn-resource-'+label.toLowerCase());
  row.append(node('strong',label),node('span',number(value)+(Number.isFinite(max)?' / '+number(max):'')));
  if(Number.isFinite(max)&&max>0&&Number.isFinite(value)){
    const bar=node('progress');bar.max=max;bar.value=Math.min(max,Math.max(0,value));bar.setAttribute('aria-label',label);
    row.append(bar);
  }
  return row;
}
function castBadge(row){
  const badge=node('span',String(row.marker),'map-turn-threat-badge');
  badge.title=queuedCastLabel(row);badge.setAttribute('aria-label',queuedCastLabel(row));
  if(row.kind==='heal'||row.kind==='buff')badge.classList.add('map-turn-threat-support');
  return badge;
}
const showCastPin=mark=>mark.role==='center'||mark.role==='affected';
function renderProjectedBoard(state,model,quarter,reachable,targets,onMove,onTarget,moveChoice,zoomLevel=0,topDown=false,threatTiles=new Map(),possibleTile=null){
  if(!model||typeof document.createElementNS!=='function')return null;
  const alive=new Map(state.units.filter(u=>u.hp>0||targets.get(u.key)?.selectable&&u.hp===0).map(u=>[coordinate(u),u]));
  const pawns=new Map([...alive].map(([key,u])=>[key,{unit:{...u,name:u.label},side:sideName(u.side)==='Player'?'a':'b'}]));
  const route=new Set((moveChoice?.path??[]).map(coordinate));
  const destination=moveChoice?coordinate(moveChoice):null;
  const svg=makeTerrain({...model,starts:[]},quarter,null,{idPrefix:'map-turn',pawns,topDown,decorateTile({group,tile,top,pawn,svgNode}){
    const key=coordinate(tile),who=alive.get(key);
    if(tile.blocked)return;
    if(key===possibleTile)group.append(svgNode('polygon',{points:tile.top.map(vertex=>vertex.join(',')).join(' '),
      class:'map-turn-possible-outline','aria-hidden':'true'}));
    const queued=threatTiles.get(key)??[];
    if(queued.length){
      const [cx,cy]=tile.center;
      const points=tile.top.map(([x,y])=>[cx+.7*(x-cx),cy+.7*(y-cy)].join(',')).join(' ');
      const support=queued.every(mark=>mark.kind==='heal'||mark.kind==='buff');
      const frame=svgNode('g',{class:'map-turn-threat-overlay'+(support?' map-turn-threat-support':''),'aria-hidden':'true'});
      frame.append(svgNode('title',{},queued.map(queuedCastLabel).join(' / ')));
      frame.append(svgNode('polygon',{points,class:'map-turn-threat-outline'}));
      const pins=queued.filter(showCastPin);
      if(pins.length){
        const label=pins.slice(0,2).map(mark=>mark.marker).join('·')+(pins.length>2?'+':'');
        const x=cx+8,y=cy+Math.max(4,Math.min(12,Math.max(...tile.top.map(vertex=>vertex[1]))-cy-2));
        frame.append(svgNode('rect',{x:x-(label.length*3.4+3),y:y-7,width:label.length*6.8+6,height:14,rx:4,class:'map-turn-threat-pin'}));
        frame.append(svgNode('text',{x,y:y+3.5,class:'map-turn-threat-number'},label));
      }
      group.append(frame);
    }
    if(route.has(key))group.classList.add('map-turn-iso-path');
    if(destination===key)group.classList.add('map-turn-iso-destination');
    if(who?.key===state.activeKey){
      group.classList.add('map-turn-iso-current');
      if(pawn)pawn.dataset.mapTurnCurrentToken='true';
    }
    const targetKey=who?.key??'tile:'+key,aim=targets.get(targetKey),target=aim?.selectable;
    const move=who||target?null:reachable.get(key);
    if(aim?.affected)group.classList.add('map-turn-iso-affected');
    if(aim?.affected&&!aim?.selected){
      group.append(svgNode('circle',{cx:tile.center[0],cy:tile.center[1],r:9,class:'map-turn-area-pin','aria-hidden':'true'}));
    }
    if(aim?.selected){
      group.classList.add('map-turn-iso-selected');
      const mark=svgNode('g',{transform:'translate('+tile.center[0]+' '+(tile.center[1]+2)+')',class:'map-turn-target-marker','aria-hidden':'true'});
      mark.append(svgNode('circle',{r:8}),svgNode('path',{d:'M-4 0 -1 3 4 -3'}));group.append(mark);
    }
    if(!move&&!target)return;
    const label=move?(destination===key?'Confirm move':'Move'):who?'Target '+who.label:'Aim at panel';
    group.setAttribute('role','button');group.setAttribute('tabindex','0');
    group.setAttribute('aria-label',label+' at column '+tile.x+', row '+tile.y+', elevation '+tile.z);
    group.classList.add(move?'map-turn-iso-reachable':'map-turn-iso-target');
    if(target){
      group.dataset.mapTurnAim='true';group.setAttribute('aria-pressed',String(aim.selected===true));
      const [cx,cy]=tile.center;
      const points=tile.top.map(([x,y])=>[cx+.86*(x-cx),cy+.86*(y-cy)].join(',')).join(' ');
      group.append(svgNode('polygon',{points,class:'map-turn-target-tile-inset','aria-hidden':'true'}));
    }
    if(move){
      top.dataset.mapTurnMoveTile=key;
      group.setAttribute('aria-pressed',String(destination===key));
      group.append(svgNode('text',{x:tile.center[0],y:tile.center[1]+6,class:'map-turn-iso-step','aria-hidden':'true'},String(move.distance)));
    }
    const select=()=>move?onMove(move):onTarget(targetKey);
    group.addEventListener('click',event=>{if(event.target===top||pawn?.contains(event.target))select();});
    group.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select();}});
  }});
  if(!svg)return null;
  if(zoomLevel){
    const spec=svg.getAttribute?.('viewBox')??svg.attributes?.viewBox;
    const [x,y,w,h]=String(spec??'').split(/ +/).map(Number);
    const scale=zoomLevel>0?.8:1.3;
    if([x,y,w,h].every(Number.isFinite))svg.setAttribute('viewBox',[x+w*(1-scale)/2,y+h*(1-scale)/2,w*scale,h*scale].join(' '));
  }
  const board=node('div','','map-turn-board-scroll map-turn-iso-region');
  board.tabIndex=0;board.setAttribute('role','region');board.setAttribute('aria-label','Rotatable simulation battlefield');
  board.append(svg);return board;
}
function renderBoard(state,tileList,reachable,targets,onMove,onTarget,moveChoice,threatTiles=new Map(),possibleTile=null){
  const tiles=new Map(tileList.map(tile=>[coordinate(tile),tile]));
  const route=new Set((moveChoice?.path??[]).map(coordinate));
  const alive=new Map(state.units.filter(unit=>unit.hp>0||targets.get(unit.key)?.selectable&&unit.hp===0).map(unit=>[coordinate(unit),unit]));
  const xs=[...new Set(tileList.map(tile=>tile.x))].sort((a,b)=>a-b);
  const ys=[...new Set(tileList.map(tile=>tile.y))].sort((a,b)=>a-b);
  const height=tileList.filter(tile=>Number.isFinite(tile.z)).map(tile=>tile.z), min=Math.min(...height),max=Math.max(...height);
  const region=node('div','','map-turn-board-scroll');
  region.tabIndex=0;region.setAttribute('role','region');region.setAttribute('aria-label','Simulation map, scroll to view tiles');
  const table=node('table','','map-turn-board');
  table.style?.setProperty('--map-turn-columns',String(xs.length));
  table.append(node('caption','Simulation grid · X across, Y down'));
  const top=node('thead'), header=node('tr');
  const corner=node('th','Y / X');corner.scope='col';header.append(corner);
  for(const x of xs){const th=node('th',String(x));th.scope='col';header.append(th);}
  top.append(header);table.append(top);
  const body=node('tbody');
  for(const y of ys){
    const row=node('tr'), rh=node('th',String(y));
    rh.scope='row';row.append(rh);
    for(const x of xs){
      const key=x+','+y,terrain=tiles.get(key),who=alive.get(key),targetKey=who?.key??'tile:'+key;
      const aim=targets.get(targetKey),move=who||aim?.selectable?null:reachable.get(key);
      const space=node('td','','map-turn-tile');
      const blocked=!terrain||terrain.blocked||!Number.isFinite(terrain.z);
      const tier=!blocked&&max>min?Math.round((terrain.z-min)*4/(max-min)):0;
      space.classList.add(blocked?'map-turn-blocked':'map-turn-height-'+tier);
      if(who?.key===state.activeKey)space.classList.add('map-turn-current');
      if(route.has(key))space.classList.add('map-turn-path');
      if(moveChoice&&coordinate(moveChoice)===key)space.classList.add('map-turn-destination');
      const marker=node('span',blocked?'×':number(terrain.z),'map-turn-height');
      if(aim?.affected)space.classList.add('map-turn-iso-affected');
      if(aim?.selected)space.classList.add('map-turn-iso-selected');
      const possible=move&&!who||aim?.selectable;
      if(possible){
        const choose=node('button','','map-turn-tile-button');choose.type='button';
        if(move){
          space.dataset.mapTurnMoveCell=key;
          choose.dataset.mapTurnMoveTile=key;
          choose.classList.add('map-turn-reachable');
          choose.setAttribute('aria-pressed',String(Boolean(moveChoice&&coordinate(moveChoice)===key)));
        }
        choose.setAttribute('aria-label',(who?'Target '+who.label:aim?.selectable?'Aim at panel':moveChoice&&coordinate(moveChoice)===key?'Confirm move':'Move')+' at column '+x+', row '+y+(blocked?'':', elevation '+terrain.z));
        choose.append(marker);
        if(aim?.selectable){choose.dataset.mapTurnAim='true';choose.setAttribute('aria-pressed',String(aim.selected===true));if(who)choose.append(unitTag(who,true));}
        else choose.append(node('small',String(move.distance),'map-turn-move-distance'));
        choose.addEventListener('click',()=>aim?.selectable?onTarget(targetKey):onMove(move));
        space.append(choose);
      }else{
        space.title=blocked?'Blocked or unavailable':'Elevation '+terrain.z;
        if(who)space.title+=' · '+who.label+' · '+sideName(who.side);
        space.append(marker);
        if(who){
          const token=unitTag(who,true);
          if(who.key===state.activeKey)token.dataset.mapTurnCurrentToken='true';
          space.append(token);
        }
      }
      if(key===possibleTile)space.append(node('span','','map-turn-possible-grid'));
      const queued=threatTiles.get(key)??[];
      if(queued.length){
        const marks=node('span','','map-turn-threat-grid');
        marks.setAttribute('aria-hidden','true');
        if(queued.every(mark=>mark.kind==='heal'||mark.kind==='buff'))marks.classList.add('map-turn-threat-support');
        for(const mark of queued.filter(showCastPin).slice(0,2))marks.append(castBadge(mark));
        space.title=[space.title,...queued.map(queuedCastLabel)].filter(Boolean).join(' · ');
        space.append(marks);
      }
      row.append(space);
    }
    body.append(row);
  }
  table.append(body);region.append(table);return region;
}
