import {CT_THRESHOLD,tickGain} from './turn-calculator.js';

export const MAP_CAST_CT=1000;
export const MAP_FACINGS=Object.freeze(['north','east','south','west']);
const CT_EPS=1e-9;
const orthogonal=[[0,-1],[1,0],[0,1],[-1,0]];
const id=(x,y)=>x+','+y;
const numeric=value=>typeof value==='number'&&Number.isFinite(value);
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
const statusObject=value=>typeof value==='string'
  ?(value==='normal'?{}:{[value]:true})
  :(value&&typeof value==='object'?{...value}:{});
const duration=value=>typeof value==='number'?value:value?.turns;
const activeStatus=value=>value===true||duration(value)>0||value?.persistent===true;
const petrified=unit=>activeStatus(unit?.status?.petrify);
const petrifyTimelineHold='Petrified units remain on the board. Battle-end handling with a petrified side is not verified.';
// Do not reinterpret older saved turn-count statuses as verified clock durations.
const stopTicks=unit=>unit.status?.stop?.clock==='ticks'&&Number.isSafeInteger(unit.status.stop.turns)&&unit.status.stop.turns>0?unit.status.stop.turns:0;
const speedState=unit=>activeStatus(unit.status.haste)&&!activeStatus(unit.status.slow)
  ?'haste':activeStatus(unit.status.slow)&&!activeStatus(unit.status.haste)?'slow':'normal';
function linkedStatusActive(status,key){
  if(key==='float'&&status?.floatInnate)return true;
  const value=status?.[key];
  return activeStatus(value)||(['courage','reraise'].includes(key)&&value&&typeof value==='object'&&value.turns==null);
}
const trimStatusLinks=status=>Object.fromEntries(Object.entries(status??{}).filter(([,row])=>
  !row?.requiresStatus||linkedStatusActive(status,row.requiresStatus)));
export const effectiveAgi=unit=>{
  if(activeStatus(unit.status?.toad))return unit.agi;
  let up=0,down=0,boost=0;
  for(const [key,row] of Object.entries(unit.status))if((key==='map-stat:spd'||key.startsWith('map-stat:spd:')||key.startsWith('map-boost:spd:'))&&numeric(row?.delta)&&
    (row.turns>0||row.requiresStatus&&linkedStatusActive(unit.status,row.requiresStatus)&&row.turns==null)&&
    (!row.requiresStatus||linkedStatusActive(unit.status,row.requiresStatus))){
    if(key.startsWith('map-boost:'))boost=Math.max(boost,row.delta);
    else{up=Math.max(up,row.delta);down=Math.min(down,row.delta);}
  }
  return Math.max(1,unit.agi+up+down+boost);
};
const alive=unit=>unit.hp>0;
const requirePhase=(state,phase)=>{if(state.phase!==phase)throw new Error('Expected the '+phase+' phase.');};
const getActive=state=>state.units.find(unit=>unit.key===state.activeKey);
const matchWinner=state=>{
  if(state.sides.length<2)return null;
  const survivors=[...new Set(state.units.filter(alive).map(unit=>unit.side))];
  if(survivors.length===1&&!state.units.some(unit=>alive(unit)&&!petrified(unit)))return null;
  return survivors.length===1?survivors[0]:survivors.length===0?'draw':null;
};
const replaceUnit=(state,key,update)=>state.units.map(unit=>unit.key===key?update(unit):unit);

// Blank panels can be omitted or have z:null. Blocked panels are retained for rendering
// but never traversed or used as a spawn. Unknown fields on units are preserved.
export function createTurnState({terrain,units,carry=true,rules={},evocation={}}) {
  const panels=new Map();
  for(const panel of terrain){
    if(!Number.isInteger(panel.x)||!Number.isInteger(panel.y))throw new Error('Invalid panel coordinates.');
    if(!numeric(panel.z))continue;
    const key=id(panel.x,panel.y);
    if(panels.has(key))throw new Error('Duplicate terrain panel '+key+'.');
    panels.set(key,{x:panel.x,y:panel.y,z:panel.z,blocked:Boolean(panel.blocked)});
  }
  const keys=new Set(),spawns=new Set();
  const records=units.map((unit,index)=>{
    if(!unit.key||keys.has(unit.key))throw new Error('Unit keys must be unique and nonempty.');
    const key=id(unit.x,unit.y),start=panels.get(key);
    if(!start||start.blocked||spawns.has(key))throw new Error('Unit '+unit.key+' does not have a free starting panel.');
    if(!numeric(unit.agi)||unit.agi<=0||!Number.isInteger(unit.move)||unit.move<0||
       !numeric(unit.jump)||unit.jump<0||!numeric(unit.hp)||unit.hp<0)
      throw new Error('Unit '+unit.key+' needs valid AGI, Move, Jump and HP.');
    keys.add(unit.key);spawns.add(key);
    const maxHp=numeric(unit.maxHp)&&unit.maxHp>0?unit.maxHp:Math.max(unit.hp,1);
    const statuses=statusObject(unit.status), opening=(unit.report?.attacker??unit.report)?.battle;
    const recovery=opening?.openingMultiHitRecovery;
    const knownRecovery=recovery?.hpPercent===30&&recovery.ap===0||
      recovery?.sourceId==='SK_FF15_NCTT_P_1'&&recovery.hpPercent===20&&recovery.ap===20&&recovery.ct===15;
    const initialRecovery=unit.hp>0&&knownRecovery&&
      recovery.remaining===3&&recovery.source&&!Object.hasOwn(statuses,'map-multi-hit-recovery')?
      {'map-multi-hit-recovery':{...recovery}}:{};
    return {...unit,index,z:start.z,maxHp,hp:clamp(unit.hp,0,maxHp),
      ct:numeric(unit.ct)?Math.max(0,unit.ct):0,
      facing:MAP_FACINGS.includes(unit.facing)?unit.facing:'south',
      status:{...statuses,...initialRecovery,...Object.fromEntries((opening?.openingDamageTriggers??[])
        .filter(mapValidDamageTrigger).map(trigger=>['map-repeat-low-hp:'+trigger.key,{...trigger,remaining:trigger.charges}]))},
      turns:0,lastTick:null,actionCount:0,damageInstancesTaken:0};
  });
  const sides=[...new Set(records.map(unit=>unit.side))];
  const gauge=Object.fromEntries(sides.map(side=>[side,numeric(evocation?.[side])?clamp(evocation[side],0,100):0]));
  return {terrain:[...panels.values()],units:records,rules,carry:carry===true,sides,evocation:gauge,
    tick:0,phase:'advance',activeKey:null,casting:[],nextCastId:1,moved:false,acted:false,statusTouched:[],log:[],winner:null};
}

// Gauge is user-entered for this preview; passive gain and crystals are not
// reproduced without a verified source or observation.
export function setMapEvocationGauge(state,side,percent){
  if(!state.sides.includes(side)||!numeric(percent)||percent<0||percent>100)throw new Error('Enter an Evocation Gauge from 0 to 100%.');
  return {...state,evocation:{...state.evocation,[side]:percent}};
}

const followsCtOrder=(a,b)=>Math.abs(b.ct-a.ct)>CT_EPS?b.ct-a.ct:effectiveAgi(b)-effectiveAgi(a)||a.index-b.index;
const quickenOrder=unit=>unit.status?.['map-quicken']?.order;
const quickened=unit=>unit.status?.['map-quicken']===true||Number.isSafeInteger(quickenOrder(unit));
const naturallyReady=(unit,tick)=>unit.lastTick!==tick&&unit.ct>=CT_THRESHOLD-CT_EPS;
const readyAt=(units,tick)=>units.filter(unit=>alive(unit)&&!petrified(unit)&&!stopTicks(unit)&&(quickened(unit)||naturallyReady(unit,tick)))
  .sort((a,b)=>Number(quickened(b))-Number(quickened(a))||
    (quickened(a)&&quickened(b)?(quickenOrder(a)??0)-(quickenOrder(b)??0):0)||followsCtOrder(a,b))[0];

// Quicken is a one-shot queue entry, not a normal CT Up. Same-tick
// releases queue in resolution order and repeated grants before the turn
// do not add a second entry. A grant during the recipient's own turn does
// not refill that turn; the scheduler grants the new turn after facing.
function queueQuicken(before,units,tick,activeKey=null){
  if(!units.some(unit=>unit.status?.['map-quicken']===true))return units;
  const original=new Map(before.map(unit=>[unit.key,unit]));
  let order=1+Math.max(0,...units.map(unit=>quickenOrder(unit)??0),...before.map(unit=>quickenOrder(unit)??0));
  const readyCt=Math.max(CT_THRESHOLD,...units.filter(unit=>alive(unit)&&!stopTicks(unit)&&unit.key!==activeKey&&
    (quickened(unit)&&unit.status['map-quicken']!==true||naturallyReady(unit,tick))).map(unit=>unit.ct));
  return units.map(unit=>{
    if(petrified(unit)||unit.status?.['map-quicken']!==true)return unit;
    const queued=original.get(unit.key)?.status?.['map-quicken'];
    if(Number.isSafeInteger(queued?.order))return {...unit,status:{...unit.status,'map-quicken':queued}};
    return {...unit,ct:unit.key===activeKey?unit.ct:readyCt,status:{...unit.status,'map-quicken':{order:order++}}};
  });
}

// A same-tick ready unit doesn't act twice. Priority is recalculated if another
// unit changes its CT before it acts. Jump directly to the next readiness tick.
export function advanceBattle(state) {
  requirePhase(state,'advance');
  const winner=matchWinner(state);
  const live=state.units.filter(alive);
  if(winner!==null||!live.length)return {...state,timelineHold:null,phase:'finished',activeKey:null,winner:winner??'draw'};
  let {units,tick}=state;
  units=queueQuicken(units,units,tick);
  const interrupted=cast=>{
    const caster=live.find(unit=>unit.key===cast.casterKey);
    return !caster?'caster was KO’d':stopTicks(caster)?'caster is stopped':activeStatus(caster.status?.disable)?'caster is disabled':'';
  };
  const dropped=state.casting.filter(interrupted);
  const casting=state.casting.filter(cast=>!dropped.includes(cast));
  let log=dropped.length?[...state.log,...dropped.map(cast=>(cast.name||'Cast')+' cancelled: '+interrupted(cast)+'.')]:state.log;
  const pending=[...casting].sort((a,b)=>a.dueTick-b.dueTick||a.id-b.id)[0];
  let next=readyAt(units,tick);
  while(!next&&(!pending||pending.dueTick>tick)){
    // An expiry is a scheduling boundary even if nobody else can move.
    // CT stays unchanged on every tick covered by Stop, including its last.
    const active=units.filter(unit=>alive(unit)&&!petrified(unit));
    if(!active.length&&!pending)return {...state,timelineHold:petrifyTimelineHold};
    const unitTicks=Math.min(...active.map(unit=>stopTicks(unit)||
      Math.max(1,Math.ceil((CT_THRESHOLD-CT_EPS-unit.ct)/tickGain(effectiveAgi(unit),speedState(unit))))));
    const ticks=Math.min(unitTicks,pending?pending.dueTick-tick:Infinity);
    if(!Number.isFinite(ticks)||!Number.isSafeInteger(tick+ticks))throw new Error('Could not determine the next CT tick.');
    tick+=ticks;
    units=units.map(unit=>{
      if(!alive(unit)||petrified(unit))return unit;
      const frozen=stopTicks(unit);
      if(!frozen)return {...unit,ct:unit.ct+ticks*tickGain(effectiveAgi(unit),speedState(unit))};
      const {stop,...rest}=unit.status;
      if(frozen>ticks)return {...unit,status:{...rest,stop:{...stop,turns:frozen-ticks}}};
      log=[...log,(unit.label||unit.key)+' is no longer stopped.'];
      return mapWithHpStatus(unit,trimStatusLinks(rest));
    });
    next=readyAt(units,tick);
  }
  // Fixed preview tie rule: resolve casts due this tick in start order before unit turns.
  if(pending&&pending.dueTick<=tick)return {...state,timelineHold:null,casting,log,units,tick,phase:'cast',activeKey:pending.casterKey,activeCastId:pending.id};
  if(!next)throw new Error('No unit reached the CT threshold.');
  const quickenTurn=quickened(next);
  if(quickenTurn){
    const {'map-quicken':spent,...status}=next.status;
    next={...next,status,ct:Math.max(CT_THRESHOLD,next.ct)};
    const chosen=next;
    units=units.map(unit=>unit.key===chosen.key?chosen:unit);
    log=[...log,(next.label||next.key)+' moves to the front (Quicken).'];
  }
  if(Object.values(next.status).some(row=>row?.expiryPhase==='start')){
    next=mapWithHpStatus(next,trimStatusLinks(tickDown(next.status,[],'start')));
    units=units.map(unit=>unit.key===next.key?next:unit);
  }
  const doomed=startTurnDoom(next);
  if(doomed.unit!==next){
    const prior=units;
    next=doomed.unit;
    units=units.map(unit=>unit.key===next.key?next:unit);
    if(doomed.note)log=[...log,doomed.note];
    if(doomed.ko){
      const post=resolvePostEvents(prior,units,undefined,new Set([next.key]));
      units=queueQuicken(prior,post.units,tick);
      log=[...log,...post.log];
      next=units.find(unit=>unit.key===next.key);
      if(!alive(next))return advanceBattle({...state,casting,units,log,tick,activeKey:null});
    }
  }
  const restore=next.status['map-ap-auto-restore'],cap=next.maxAp??next.maxAP;
  if(!mapApRecoveryBlocked(next.status)&&restore?.turns>0&&Number.isInteger(restore.rate)&&restore.rate>0&&restore.rate<=100&&
    Number.isSafeInteger(cap)&&cap>0&&Number.isSafeInteger(next.ap)&&next.ap>=0&&next.ap<=cap){
    const gain=Math.min(cap-next.ap,Math.floor(cap*restore.rate/100));
    if(gain>0){
      units=units.map(unit=>unit.key===next.key?{...unit,ap:next.ap+gain}:unit);
      log=[...log,(next.label||next.key)+' recovered '+gain+' AP at turn start (AP Auto-Restore).'];
    }
  }
  if(next.chains){
    const keep={type:activeStatus(next.status?.['map-keep-chain:type']),element:activeStatus(next.status?.['map-keep-chain:element'])};
    units=units.map(unit=>unit.key===next.key?{...unit,chains:keep.type||keep.element?
      {type:keep.type?unit.chains.type:null,element:keep.element?unit.chains.element:null}:null}:unit);
  }
  const start={...state,timelineHold:null,casting,log,units,tick,phase:'move',activeKey:next.key,activeCastId:null,turnStartCt:next.ct,moved:false,acted:false,statusTouched:[],quickenTurn};
  const skip=activeStatus(next.status?.stun)?'Stun':activeStatus(next.status?.sleep)?'Sleep':null;
  if(!skip)return start;
  const skipped=finishFacing({...start,phase:'facing',moved:true,acted:true,
    log:[...log,(next.label||next.key)+' skips a turn due to '+skip+'.']},next.facing);
  return skipped.phase==='advance'?advanceBattle(skipped):skipped;
}

export const activeMapCast=state=>state.phase==='cast'?state.casting.find(cast=>cast.id===state.activeCastId):null;

// Snapshot the adjusted per-tick cast gain when the spell is committed.
export function mapCastTicks(speed, delta=0){
  if(!numeric(speed)||speed<=0||!Number.isSafeInteger(delta))return null;
  return Math.max(1,Math.ceil(MAP_CAST_CT/Math.max(1,speed+delta)));
}

export function beginMapCast(state,result) {
  if(state.acted||!['move','action'].includes(state.phase))throw new Error('This turn cannot take another action.');
  const cast=result?.cast;
  if(!result?.used||cast?.casterKey!==state.activeKey||!numeric(cast.castSpeed)||cast.castSpeed<=0)
    throw new Error('This cast does not have a valid charge speed or caster.');
  if(state.casting.some(row=>row.casterKey===cast.casterKey))throw new Error('This unit is already charging an ability.');
  const ticks=mapCastTicks(cast.castSpeed,cast.castTimeDelta);
  if(ticks===null)throw new Error('The cast-time adjustment is not valid.');
  const dueTick=state.tick+ticks;
  const next=applyActionResult(state,result);
  return {...next,nextCastId:state.nextCastId+1,
    casting:[...state.casting,{...cast,id:state.nextCastId,startTick:state.tick,dueTick}],
    log:[...next.log,(cast.name||'Cast')+' is due on tick '+dueTick+' ('+ticks+' ticks).']};
}

export function finishMapCast(state,result) {
  requirePhase(state,'cast');
  const cast=activeMapCast(state);
  if(!cast||result?.error||!result?.used)throw new Error(result?.error||'This cast cannot resolve yet.');
  const next=applyActionResult({...state,phase:'action',acted:false},result,{countAction:false});
  return {...next,casting:next.casting.filter(row=>row.id!==cast.id),phase:'advance',activeKey:null,activeCastId:null,turnStartCt:null,
    moved:false,acted:false,statusTouched:[]};
}

// Mobility boosts affect the normal Move command only, not target range,
// forced movement, or the height limits of a skill.
export function effectiveMobility(unit){
  const base={move:unit.move,jump:unit.jump};
  if(activeStatus(unit.status?.toad))return base;
  for(const [ability,stat] of [['move','mov'],['jump','jmp']]){
    let up=0,down=0,floor=0;
    for(const [key,row] of Object.entries(unit.status??{})){
      if(key!==('map-stat:'+stat)&&!key.startsWith('map-stat:'+stat+':'))continue;
      if(!numeric(row?.delta)||!(row.turns>0||row.turns==null&&(row.requiresStatus||row.requiresCourage))||
        row.requiresStatus&&!linkedStatusActive(unit.status,row.requiresStatus)||
        row.requiresCourage&&!linkedStatusActive(unit.status,'courage')||
        row.minHpPercent!=null&&unit.hp*100<unit.maxHp*row.minHpPercent)continue;
      up=Math.max(up,row.delta);
      if(row.delta<down){down=row.delta;floor=stat==='jmp'&&row.jumpMinimum===1?1:0;}
      else if(row.delta<0&&row.delta===down&&stat==='jmp'&&row.jumpMinimum===1)floor=1;
    }
    base[ability]=Math.max(Math.min(base[ability]+up,floor),base[ability]+up+down);
  }
  return base;
}
export function reachableTiles(state) {
  const unit=getActive(state);
  if(state.phase!=='move'||!unit||!alive(unit)||petrified(unit)||activeStatus(unit.status?.immobilize))return [];
  const {move,jump}=effectiveMobility(unit);
  const key=id(unit.x,unit.y);
  const panels=new Map(state.terrain.map(panel=>[id(panel.x,panel.y),panel]));
  // Collision and traversal are intentionally conservative: no ally pass-through,
  // jump-over-gaps, teleportation, or movement-type exceptions.
  const occupied=new Set(state.units.filter(other=>other.key!==unit.key).map(other=>id(other.x,other.y)));
  const origin={x:unit.x,y:unit.y,z:unit.z};
  const examined=new Set([key]),queue=[{...origin,distance:0,path:[origin]}];
  for(let i=0;i<queue.length;i++){
    const step=queue[i];
    if(step.distance>=move)continue;
    for(const [dx,dy] of orthogonal){
      const aim=id(step.x+dx,step.y+dy),target=panels.get(aim);
      if(examined.has(aim)||occupied.has(aim)||!target||target.blocked||Math.abs(target.z-step.z)>jump)continue;
      examined.add(aim);
      const panel={x:target.x,y:target.y,z:target.z};
      queue.push({...panel,distance:step.distance+1,path:[...step.path,panel]});
    }
  }
  return queue.slice(1);
}

export function moveActiveUnit(state,x,y) {
  requirePhase(state,'move');
  if(petrified(getActive(state)))throw new Error('A petrified unit cannot move.');
  if(x===null&&(y===undefined||y===null))return {...state,phase:state.acted?'facing':'action'};
  const tile=reachableTiles(state).find(tile=>tile.x===x&&tile.y===y);
  if(!tile)throw new Error('That panel is not reachable.');
  const unit=getActive(state);
  const before=tile.path.at(-2)??unit;
  const facing=x>before.x?'east':x<before.x?'west':y>before.y?'south':y<before.y?'north':unit.facing;
  return {...state,phase:state.acted?'facing':'action',moved:true,units:replaceUnit(state,unit.key,current=>({...current,x,y,z:tile.z,facing})),
    log:[...state.log,(unit.label||unit.key)+' moved to '+x+', '+y+'.']};
}

// Observe the committed outcome, not individual preview hits. A single
// event can enqueue several linked children; consume each listener before
// running any payload so it can't fire again as a side effect of its own heal.
function resolvePostEvents(before,committed,damageKeys=new Set(),koKeys=new Set(),hpLossKeys=damageKeys){
  const log=[], pending=[];
  let units=committed.map(unit=>{
    const prior=before.find(row=>row.key===unit.key);
    if(!prior||!alive(prior))return unit;
    const ko=!alive(unit)||koKeys.has(unit.key);
    if(!ko&&unit.hp>=prior.hp)return unit;
    const status={...unit.status};
    for(const [key,rule] of Object.entries(prior.status??{})){
      if(!key.startsWith('map-post-event:')||(!status[key]&&!(ko&&rule?.event==='ko'))||!rule?.mutations?.length||
        !(rule.turns==null||rule.turns>0))continue;
      const applies=rule.event==='ko'?ko:rule.event==='low-hp'&&!ko&&
        (!rule.damageOnly||damageKeys.has(unit.key))&&(!rule.hpLossEvent||hpLossKeys.has(unit.key))&&
        (rule.inclusive===false?unit.hp*100<unit.maxHp*rule.threshold:unit.hp*100<=unit.maxHp*rule.threshold);
      if(!applies)continue;
      delete status[key];
      pending.push({owner:unit,key,rule});
    }
    // Snapshot confirmed KO listeners before clearing their owner’s buffs.
    return alive(unit)?{...unit,status}:{...mapWithHpStatus(unit,mapStatusAfterKo(status)),chains:{type:null,element:null}};
  });
  for(const {owner,rule} of pending){
    const label=owner.label||owner.key;
    log.push(label+' triggered '+rule.source+(rule.event==='ko'?' after being KO’d.':rule.inclusive===false?' below '+rule.threshold+'% HP.':' at '+rule.threshold+'% HP or lower.'));
    units=units.map(unit=>{
      if(!alive(unit)||(rule.side==='self'?unit.key!==owner.key:rule.side==='ally'?unit.side!==owner.side||unit.key===owner.key:unit.side===owner.side))return unit;
      let next={...unit,status:{...unit.status}};
      for(const step of rule.mutations){
        if(step.kind==='heal-percent'&&!activeStatus(next.status.curse))
          next.hp=Math.min(next.maxHp,next.hp+Math.floor(next.maxHp*step.value/100));
        if(step.kind==='resource-restore'){
          const pool=step.pool, cap=pool==='ap'?(next.maxAp??next.maxAP):(next.maxTp??next.maxTP);
          if((pool!=='ap'||!mapApRecoveryBlocked(next.status))&&numeric(cap)&&numeric(next[pool]))next[pool]=Math.min(cap,next[pool]+(step.percent?Math.floor(cap*step.value/100):step.value));
        }
        if(step.kind==='ct'&&!mapCtUpBlocked(next.status))next.ct+=step.value;
        if(step.kind==='quicken'&&!activeStatus(next.status.stop))next.status['map-quicken']=true;
        if(step.kind==='courage'&&!linkedStatusActive(next.status,'courage'))next.status.courage={source:rule.source};
        if(step.kind==='reraise'&&Number.isInteger(step.value)&&step.value>=1&&step.value<=100&&
          !linkedStatusActive(next.status,'reraise'))next.status.reraise={source:rule.source,rate:step.value};
        if(step.kind==='stat'){
          const stat='map-stat:'+step.key+(step.value<0?':down':'');
          const previous=next.status[stat];
          if(Math.abs(previous?.delta??0)<=Math.abs(step.value))
            next.status[stat]={delta:step.value,turns:step.turns,name:step.name,source:rule.source};
        }
      }
      return next;
    });
  }
  return {units,log};
}

// Action resolution owns combat math. These are absolute patches, not deltas.
export function applyActionResult(state,{changes=[],outcomes=[],hpLoss=[],used=false,log=[],evocation=null,evocationCharge=null,refreshedStatuses=[],relocation=null,displacements=[],swap=null,sequenceCast=null}={}, {countAction=true}={}) {
  if(state.acted||!['move','action'].includes(state.phase))throw new Error('This turn cannot take another action.');
  let gauge=state.evocation;
  if(evocation){
    const actor=getActive(state);
    if(!used||!actor||evocation.side!==actor.side||evocation.value!==0||state.evocation?.[actor.side]!==100)
      throw new Error('Evocation requires a full team gauge.');
    gauge={...state.evocation,[actor.side]:0};
  }
  if(evocationCharge){
    const actor=getActive(state),{side,from,value}=evocationCharge;
    if(evocation||!used||!actor||side!==actor.side||!numeric(from)||from<0||from>=100||state.evocation?.[side]!==from||value!==Math.min(100,from+25))
      throw new Error('Direct Evocation Gauge recovery does not match this turn.');
    gauge={...state.evocation,[side]:value};
  }
  let units=state.units;
  if(relocation){
    const actor=getActive(state);
    const {key,x,y,z,facing}=relocation;
    const panel=state.terrain.find(t=>t.x===x&&t.y===y&&!t.blocked&&numeric(t.z));
    if(!used||!actor||!alive(actor)||actor.key!==key||!panel||panel.z!==z||!MAP_FACINGS.includes(facing)||
      state.units.some(unit=>unit.key!==key&&unit.x===x&&unit.y===y))
      throw new Error('Invalid ability landing panel.');
    units=replaceUnit(state,key,unit=>({...unit,x,y,z,facing}));
  }
  if(swap){
    const actor=getActive(state),target=units.find(u=>u.key===swap.targetKey);
    if(!used||relocation||!actor||!target||!alive(actor)||!alive(target)||actor.key===target.key||
      activeStatus(actor.status?.immobilize)||activeStatus(target.status?.immobilize))
      throw new Error('Invalid location swap.');
    units=units.map(u=>u.key===actor.key?{...u,x:target.x,y:target.y,z:target.z}:
      u.key===target.key?{...u,x:actor.x,y:actor.y,z:actor.z}:u);
  }
  const statusTouched=new Set(refreshedStatuses);
  for(const {key,patch} of changes){
    if(!units.some(unit=>unit.key===key))throw new Error('Unknown action recipient '+key+'.');
    if(!patch||typeof patch!=='object')throw new Error('Invalid action patch.');
    const {x,y,z,key:newKey,side,slot,label,index,lastTick,turns,status,...mutable}=patch;
    units=units.map(unit=>{
      if(unit.key!==key)return unit;
      const nextStatus=status===undefined?unit.status:trimStatusLinks(statusObject(status));
      const next=Object.hasOwn(mutable,'maxHp')?{...unit,...mutable,status:nextStatus}:mapWithHpStatus({...unit,...mutable},nextStatus);
      if(status!==undefined&&key===state.activeKey){
        for(const name of Object.keys(next.status))
          if(JSON.stringify(next.status[name])!==JSON.stringify(unit.status[name]))statusTouched.add(name);
      }
      for(const name of ['hp','maxHp','ap','tp','ct','agi','move','jump']){
        if(next[name]!==undefined&&(!numeric(next[name])||next[name]<0))throw new Error('Invalid '+name+' in action patch.');
      }
      if(next.battleBravery!==undefined&&(!Number.isInteger(next.battleBravery)||next.battleBravery<0||next.battleBravery>100))
        throw new Error('Invalid battle Bravery in action patch.');
      if(next.battleHate!==undefined&&!Number.isSafeInteger(next.battleHate))throw new Error('Invalid battle Hate in action patch.');
      if(next.agi<=0||next.maxHp<=0||!Number.isInteger(next.move)||!MAP_FACINGS.includes(next.facing))
        throw new Error('Invalid combat stats in action patch.');
      next.hp=clamp(next.hp,0,next.maxHp);
      return next;
    });
  }
  const landingKeys=new Set(),displacedKeys=new Set();
  for(const row of displacements){
    const {key,x,y,z}=row,unit=units.find(candidate=>candidate.key===key);
    const livePanel=state.terrain.find(tile=>tile.x===x&&tile.y===y&&!tile.blocked&&tile.z===z);
    const pos=id(x,y);
    if(!used||!unit||!alive(unit)||key===state.activeKey||!livePanel||displacedKeys.has(key)||landingKeys.has(pos)||
      units.some(other=>other.key!==key&&other.x===x&&other.y===y))throw new Error('Invalid forced movement panel.');
    landingKeys.add(pos);displacedKeys.add(key);
  }
  if(displacements.length){
    const destinations=new Map(displacements.map(({key,x,y,z})=>[key,{x,y,z}]));
    units=units.map(unit=>destinations.has(unit.key)?{...unit,...destinations.get(unit.key)}:unit);
  }
  if(used&&countAction)units=units.map(unit=>unit.key===state.activeKey?
    {...unit,actionCount:(unit.actionCount??0)+1}:unit);
  const hitKeys=new Set(outcomes.filter(row=>row.hit===true&&row.damage>0&&!row.additionalHit).map(row=>row.key));
  const hpLossKeys=new Set([...hitKeys,...hpLoss.filter(row=>row.kind==='hp-cost').map(row=>row.key),
    ...outcomes.filter(row=>row.damage>0&&(row.additionalHit||row.spikeReturn)).map(row=>row.key)]);
  const post=resolvePostEvents(state.units,units,hitKeys,
    new Set(outcomes.filter(row=>row.survival==='reraise').map(row=>row.key)),hpLossKeys);
  units=queueQuicken(state.units,post.units,state.tick,countAction?state.activeKey:null);
  const interruption=cast=>{
    const status=units.find(unit=>unit.key===cast.casterKey)?.status;
    return activeStatus(status?.sleep)?'Sleep':activeStatus(status?.stun)?'Stun':activeStatus(status?.stop)?'Stop':activeStatus(status?.disable)?'Disable':null;
  };
  const interrupted=(state.casting??[]).filter(interruption);
  const next={...state,units,evocation:gauge,statusTouched:[...statusTouched],acted:Boolean(used),
    casting:(state.casting??[]).filter(cast=>!interrupted.includes(cast)),
    log:[...state.log,...log,...post.log,...interrupted.map(cast=>(cast.name||'Cast')+' canceled by '+interruption(cast)+'.')]};
  if(sequenceCast&&used&&sequenceCast.casterKey===state.activeKey&&sequenceCast.sequence===true&&
    alive(units.find(unit=>unit.key===sequenceCast.casterKey))&&!interruption(sequenceCast)&&
    !next.casting.some(cast=>cast.casterKey===sequenceCast.casterKey&&cast.id!==state.activeCastId)){
    const ticks=mapCastTicks(sequenceCast.castSpeed,sequenceCast.castTimeDelta);
    if(ticks===null)throw new Error('The linked cast-time adjustment is not valid.');
    const dueTick=state.tick+ticks;
    next.casting=[...next.casting,{...sequenceCast,id:state.nextCastId,startTick:state.tick,dueTick}];
    next.nextCastId=state.nextCastId+1;
    next.log.push(sequenceCast.name+' is queued on tick '+dueTick+' ('+ticks+' ticks), tracking the selected unit.');
  }
  return {...next,phase:state.phase==='move'&&used&&matchWinner(next)===null?'move':'facing'};
}

function tickDown(status,touched,phase='end'){
  return Object.fromEntries(Object.entries(status).flatMap(([key,value])=>{
    const remaining=duration(value);
    if(key==='doom'||key==='stop'&&value?.clock==='ticks'||!numeric(remaining)||touched.includes(key)||(value?.expiryPhase??'end')!==phase)return [[key,value]];
    if(remaining<=1)return [];
    return [[key,typeof value==='number'?remaining-1:{...value,turns:remaining-1}]];
  }));
}

function endTurnFrostbite(unit,touched){
  const effect=unit.status?.frostbite,cap=unit.maxAp??unit.maxAP;
  if(!alive(unit)||touched.includes('frostbite')||!(effect?.turns>0)||effect.potency!==10||
    !Number.isSafeInteger(cap)||cap<0||!Number.isSafeInteger(unit.ap)||unit.ap<0)return {unit,note:null};
  const loss=Math.min(unit.ap,Math.floor(cap*effect.potency/100));
  return loss?{unit:{...unit,ap:unit.ap-loss},note:(unit.label||unit.key)+' lost '+loss+' AP at turn end (Frostbite).'}:{unit,note:null};
}

function endTurnPoison(unit,touched){
  const poison=unit.status?.poison;
  if(!alive(unit)||touched.includes('poison')||!(poison?.turns>0)||!Number.isInteger(poison.potency)||poison.potency<1||poison.potency>100)
    return {unit,note:null};
  const damage=Math.floor(unit.maxHp*poison.potency/100);
  const status={...unit.status}, uses={...(unit.survivalUses??{})};
  let hp=Math.max(0,unit.hp-damage), ct=unit.ct, apGain=0, survival='';
  const valid=effect=>effect===true||numeric(effect)&&effect>0||effect&&typeof effect==='object'&&(effect.turns==null||effect.turns>0);
  let revivedStatus=status, refreshed=[],ko=false;
  if(!hp){
    const courage=valid(status.courage),reraise=valid(status.reraise)&&!activeStatus(status.curse);
    ko=!courage;
    if(courage||reraise){
      const key=courage?'courage':'reraise',source=status[key];
      if(!courage&&reraise&&(!Number.isInteger(source?.rate)||source.rate<1||source.rate>100))throw new Error('Reraise HP recovery is unknown.');
      hp=courage?1:mapReraiseRecovery(mapUnbuffedMaxHp(unit),source.rate,status);
      if(source?.oncePerBattleKey)uses[source.oncePerBattleKey]=true;
      status[key]=false;
      if(!courage){
        const cleared={...mapStatusAfterKo(status),reraise:false};
        ct+=mapReraiseCtGain(source,cleared);apGain=mapReraiseApGain(source,unit);
        ({status:revivedStatus,refreshed}=mapReraiseTimedStatus(source,cleared,unit));
      }
      survival=courage?' Courage left 1 HP.':' Reraise restored '+hp+' HP.';
    }
  }
  return {unit:{...mapWithHpStatus({...unit,hp},revivedStatus),ct,survivalUses:uses,...(survival&&!survival.includes('Courage')?{chains:{type:null,element:null}}:{}),...(apGain?{ap:unit.ap+apGain}:{})},refreshed,ko,note:(unit.label||unit.key)+' took '+damage+' Poison damage at turn end.'+survival};
}
// Square Enix's Count N text resolves on the start of the Nth action.
function startTurnDoom(unit){
  const doom=unit.status?.doom;
  if(!alive(unit)||!Number.isInteger(doom?.turns)||doom.turns<1)return {unit,note:null};
  if(doom.turns>1)return {unit:{...unit,status:{...unit.status,doom:{...doom,turns:doom.turns-1}}},note:null};
  const {doom:expired,...status}=unit.status;
  const prefix=(unit.label||unit.key)+' was KO’d at turn start when Doom expired.';
  // Doom is a KO effect, not a lethal damage instance. Courage and
  // barriers do not spend a charge; the user's confirmed Reraise still fires.
  if(!linkedStatusActive(status,'reraise')||activeStatus(status.curse))
    return {unit:{...unit,hp:0,status},ko:true,note:prefix};
  const {rate,oncePerBattleKey}=status.reraise;
  if(!Number.isInteger(rate)||rate<1||rate>100)throw new Error('Reraise HP recovery is unknown.');
  const hp=mapReraiseRecovery(mapUnbuffedMaxHp(unit),rate,status),survivalUses={...unit.survivalUses};
  if(oncePerBattleKey)survivalUses[oncePerBattleKey]=true;
  const cleared={...mapStatusAfterKo(status),reraise:false}, apGain=mapReraiseApGain(status.reraise,unit);
  return {unit:{...mapWithHpStatus({...unit,hp},mapReraiseTimedStatus(status.reraise,cleared,unit).status),ct:unit.ct+mapReraiseCtGain(status.reraise,cleared),chains:{type:null,element:null},survivalUses,
    ...(apGain?{ap:unit.ap+apGain}:{})},
    ko:true,note:prefix+' Reraise restored '+hp+' HP.'};
}
function endTurnRegen(unit,touched){
  const regen=unit.status?.regen;
  if(!alive(unit)||!activeStatus(regen)||touched.includes('regen')||activeStatus(unit.status?.curse)||
    !Number.isInteger(regen.rate)||regen.rate<1||regen.rate>100||!numeric(unit.maxHp)||unit.maxHp<=0)return {unit,note:null};
  const amount=Math.min(unit.maxHp-unit.hp,Math.floor(unit.maxHp*regen.rate/100));
  if(amount<=0)return {unit,note:null};
  return {unit:{...unit,hp:unit.hp+amount},note:(unit.label||unit.key)+' recovered '+amount+' HP from Regen at turn end.'};
}
export function finishFacing(state,facing) {
  requirePhase(state,'facing');
  if(!MAP_FACINGS.includes(facing))throw new Error('Choose a valid facing.');
  const unit=getActive(state);
  if(petrified(unit))throw new Error('A petrified unit cannot end a turn.');
  const spent=state.moved&&state.acted?100:state.moved||state.acted?80:60;
  // Live default carries any overflow. Explicit legacy capped scenarios
  // remove only the overflow present when the turn began.
  const started=state.turnStartCt??unit.ct;
  const overflow=state.carry?0:Math.max(0,started-CT_THRESHOLD);
  const poison=endTurnPoison(unit,state.statusTouched);
  const post=resolvePostEvents(state.units,replaceUnit(state,unit.key,()=>poison.unit),poison.unit.hp<unit.hp?new Set([unit.key]):undefined,poison.ko?new Set([unit.key]):undefined);
  const frostbite=endTurnFrostbite(post.units.find(row=>row.key===unit.key),state.statusTouched);
  const regen=endTurnRegen(frostbite.unit,state.statusTouched);
  const settled=replaceUnit({...state,units:post.units},unit.key,()=>mapWithHpStatus({...regen.unit,
    ct:Math.max(0,regen.unit.ct-overflow-spent),facing,turns:regen.unit.turns+1,lastTick:state.tick,
    actionCount:(regen.unit.actionCount??0)+(state.acted?0:1)},
    trimStatusLinks(tickDown(regen.unit.status,[...state.statusTouched,...(poison.refreshed??[])]))));
  const units=queueQuicken(state.units,settled,state.tick);
  const result={...state,units,phase:'advance',activeKey:null,turnStartCt:null,
    log:[...state.log,...(poison.note?[poison.note]:[]),...post.log,...(frostbite.note?[frostbite.note]:[]),...(regen.note?[regen.note]:[]),(unit.label||unit.key)+' ended facing '+facing+' ('+spent+' CT).']};
  const winner=matchWinner(result);
  return winner===null?result:{...result,phase:'finished',winner};
}

// Project upcoming turns assuming no further actions or moves. Actual CT changes,
// buffs or KOs may change this order.
export function upcomingTurns(state,limit=5,{proposedCast=null,resolveProjectedCast=null}={}) {
  // Run the exact scheduling and turn-cost paths on a copy. Proposals never
  // spend resources in the real battle or change the real cast queue.
  let cursor=proposedCast?beginMapCast(state,proposedCast):state;
  const proposedId=proposedCast?state.nextCastId:null;
  const rows=[];
  const n=Number.isInteger(limit)?clamp(limit,0,30):5;
  if(!n)return rows;
  for(let i=0;i<n;i++){
    if(cursor.phase==='advance'){
      try{cursor=advanceBattle(cursor);}
      catch(error){if(!/Reraise HP recovery is unknown/.test(error?.message??''))throw error; break;}
    }
    if(cursor.phase==='finished'||cursor.timelineHold)break;
    const unit=getActive(cursor);
    if(cursor.phase==='cast'){
      const cast=activeMapCast(cursor);
      rows.push({key:unit.key,label:unit.label||unit.key,tick:cursor.tick,cast:cast.name||cast.moveId,castId:cast.id,...(cast.id===proposedId?{proposed:true}:{})});
      cursor=finishMapCast(cursor,resolveProjectedCast?.(cursor,cast)??{used:true});
      continue;
    }
    const row={key:unit.key,label:unit.label||unit.key,tick:cursor.tick,ct:unit.ct,agi:effectiveAgi(unit),...(cursor.quickenTurn?{quickened:true}:{})};
    const beforeStatuses=Object.keys(unit.status);
    if(cursor.phase==='move')cursor=moveActiveUnit(cursor,null);
    if(cursor.phase==='action')cursor=applyActionResult(cursor);
    try{cursor=finishFacing(cursor,unit.facing);}
    catch(error){
      if(!/Reraise HP recovery is unknown/.test(error?.message??''))throw error;
      rows.push({...row,warning:error.message});break;
    }
    const after=cursor.units.find(current=>current.key===unit.key);
    const expires=beforeStatuses.filter(key=>!Object.hasOwn(after.status,key));
    if(expires.length)row.expires=expires;
    rows.push(row);
  }
  return rows;
}
