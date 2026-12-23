function mapApRecoveryBlocked(status){
  const value=status?.frostbite;
  return value===true||(typeof value==='number'?value:value?.turns)>0;
}

// Explicit CT Up is different from the natural gauge, CT Down, and Quicken.
// A linked prevention lives only while its own prerequisite is still active.
function mapStatusNullified(status,key){
  const row=status?.['map-null:'+key];
  return Number.isInteger(row?.turns)&&row.turns>0;
}
function mapCtUpBlocked(status){
  return mapStatusNullified(status,'ct-up')|| Object.entries(status??{}).some(([key,row])=>{
    if(!key.startsWith('map-ct-up-block:')||!row?.requiresStatus)return false;
    const gate=status[row.requiresStatus];
    return gate===true||(typeof gate==='number'?gate:gate?.turns)>0;
  });
}

// Called only by successful automatic Reraise, never by Courage or a Raise spell.
function mapReraiseCtGain(grant,status){
  const amount=grant?.afterReraiseCt;
  return Number.isFinite(amount)&&amount>0&&amount<=100&&!mapCtUpBlocked(status)?amount:0;
}

function mapReraiseApGain(grant,unit){
  const amount=grant?.afterReraiseAp, cap=unit?.maxAp??unit?.maxAP, ap=unit?.ap;
  return Number.isSafeInteger(amount)&&amount>0&&amount<=100&&Number.isFinite(ap)&&
    Number.isFinite(cap)&&ap>=0&&cap>=ap?Math.min(amount,cap-ap):0;
}

// Only declared opposites share a lane. Call after successful application so
// misses, immunity and resisted rolls cannot clear the active opposite.
const mapStatusOpposite=Object.freeze({haste:'slow',slow:'haste',regen:'poison',poison:'regen',charm:'confusion',confusion:'charm'});
const mapControlKeys=['charm','confusion','berserk'];
const mapControlOrder=row=>Number.isSafeInteger(row?.controlOrder)&&row.controlOrder>=1?row.controlOrder:0;
function withAppliedMapStatus(status,key,value){
  if(key==='doom'&&Number.isInteger(value?.turns)&&value.turns>0){
    const remaining=status?.doom?.turns;
    if(Number.isInteger(remaining)&&remaining>0)value={...value,turns:Math.min(value.turns,remaining)};
  }
  if(['poison','sleep'].includes(key)&&value&&typeof value==='object'&&Number.isInteger(value.turns)){
    const previous=status?.[key];
    if(previous?.turns>0&&previous.clock===value.clock){
      if(key==='poison'&&Number.isFinite(previous.potency)&&Number.isFinite(value.potency)&&previous.potency>value.potency)
        return {...status};
      if(key==='sleep'||previous.potency===value.potency)value={...value,turns:Math.max(previous.turns,value.turns)};
    }
  }
  if(key==='disable'&&value&&typeof value==='object'&&Number.isInteger(value.turns)){
    const previous=status?.[key],remaining=Number.isInteger(previous)?previous:previous?.turns;
    if(Number.isInteger(remaining)&&remaining>value.turns)return {...status};
  }
  if(mapControlKeys.includes(key)&&value&&typeof value==='object')
    value={...value,controlOrder:1+Math.max(0,...mapControlKeys.map(name=>mapControlOrder(status?.[name])))};
  const next={...status,[key]:value};
  if(Object.hasOwn(mapStatusOpposite,key))delete next[mapStatusOpposite[key]];
  return next;
}

function mapStatusAfterKo(status){
  // Preserve intrinsic Float, not bestowed Float. Healing-power exceptions
  // still need exact source-level confirmation; keep that lane unchanged.
  return Object.fromEntries(Object.entries(status??{}).filter(([key,row])=>
    key==='floatInnate'||/^map-(?:stat|boost):healing-power(?::|$)/.test(key)||
    key==='map-repeat-low-hp:'+row?.key&&row.event==='damage-max-hp-share'&&mapValidDamageTrigger(row)));
}

// The confirmed Healing Power Down lane is evaluated on the recipient at
// the instant of KO. Follow the existing Workshop max-HP healing multiplier;
// do not apply MAG, Faith, caster Healing Power, or this rule to ordinary Raise.
function mapReraiseRecovery(maxHp,rate,status){
  let penalty=0;
  for(const [key,row] of Object.entries(status??{})){
    if(!/^map-stat:healing-power(?::|$)/.test(key)||!Number.isFinite(row?.delta)||row.delta>=0||
      !(row.turns>0)||row.requiresStatus||row.requiresCourage||row.minHpPercent!=null)continue;
    penalty=Math.max(penalty,-row.delta);
  }
  const fraction=Math.max(0,100-penalty);
  return Math.max(1,Math.min(maxHp,Math.floor(maxHp*rate*fraction/10000)));
}

// Ordinary buff lanes granted only by a successful stored Reraise effect.
function mapReraiseTimedStatus(grant,status,unit){
  let next={...status};const refreshed=[];
  for(const effect of grant?.afterReraiseTimed??[]){
    if(!Number.isSafeInteger(effect.turns)||effect.turns<1||effect.turns>6)continue;
    const {turns}=effect, source=grant.source;
    if(['protect','shell'].includes(effect.status)){
      const key=effect.status, prior=next[key], rate=effect.rate, current=prior?.rate??next[key+'Rate'];
      if(!Number.isFinite(rate)||rate<=0||rate>100||prior&&current>rate)continue;
      next[key]={rate,turns:prior&&current===rate?Math.max(prior.turns??0,turns):turns,source};
      refreshed.push(key);
    }else if(effect.status==='haste'&&!mapStatusNullified(next,'haste')){
      const prior=next.haste;
      next=withAppliedMapStatus(next,'haste',prior===true?true:Math.max(Number(prior)||0,turns));
      refreshed.push('haste');
    }else if(effect.status==='nullifyGuaranteed'){
      const key=effect.status;
      next[key]={turns:Math.max(next[key]?.turns??0,turns),source};
      refreshed.push(key);
    }else if(effect.status==='stat'&&['mag','spd','hit','aar','all-element-res'].includes(effect.key)){
      const key='map-stat:'+effect.key, prior=next[key];
      const base=(unit.report?.attacker??unit.report)?.basicStats?.[effect.key];
      const delta=effect.percent?Math.floor(base*effect.amount/100):effect.amount;
      if(!Number.isFinite(delta)||delta<=0||prior?.delta>delta)continue;
      next[key]={delta,turns:prior?.delta===delta?Math.max(prior.turns??0,turns):turns,name:effect.name,source};
      refreshed.push(key);
    }
  }
  return {status:refreshed.length?next:status,refreshed};
}


// Max HP is a battle resource cap, not only a row in the stat report.
// A grant remembers its cap contribution; removing it never subtracts HP
// beyond the amount necessary to clamp current HP to the new cap.
const mapMaxHpEffect='map-max-hp';
const mapMaxHpBonus=status=>status?.[mapMaxHpEffect]?.turns>0?status[mapMaxHpEffect].amount:0;
const mapMaxHpDown='map-stat:max-hp:down';
const mapMaxHpPenalty=status=>status?.[mapMaxHpDown]?.turns>0?status[mapMaxHpDown].delta:0;
const mapNetMaxHp=status=>mapMaxHpBonus(status)+mapMaxHpPenalty(status);
const mapUnbuffedMaxHp=unit=>(unit.maxHp??unit.maxHP)-mapNetMaxHp(unit.status);
function mapWithHpStatus(unit,status){
  const previous=mapNetMaxHp(unit.status), next=mapNetMaxHp(status);
  if(previous===next)return {...unit,status};
  const maxHp=Math.max(1,(unit.maxHp??unit.maxHP)-previous+next);
  return {...unit,status,maxHp,hp:Math.min(unit.hp,maxHp)};
}


// These bounded listeners are exact, archive-linked Battle Map effects.
function mapValidDamageTrigger(row){
  return ['damage-low-hp','damage-max-hp-share'].includes(row?.event)&&
    (row.event==='damage-low-hp'||row.payload?.kind==='heal-percent'&&row.inclusive===true)&&typeof row.key==='string'&&/^[A-Za-z0-9_]+$/.test(row.key)&&
    Number.isInteger(row.charges)&&row.charges>=(['heal-haste','armed-effects'].includes(row.payload?.kind)?1:2)&&row.charges<=8&&
    Number.isInteger(row.threshold)&&row.threshold>=10&&row.threshold<=90&&
    (row.payload?.kind==='courage'||row.event==='damage-low-hp'&&row.payload?.kind==='armed-effects'&&row.charges===1&&
      (row.turns==null||Number.isInteger(row.turns)&&row.turns>=1&&row.turns<=6)&&
      Array.isArray(row.payload.mutations)&&row.payload.mutations.length>=1&&row.payload.mutations.length<=2&&
      row.payload.mutations.every(m=>Number.isInteger(m.amount)&&(m.kind==='hate'?m.amount<0&&m.amount>=-20:
        ['ap','heal-percent','agi-percent'].includes(m.kind)&&m.amount>0&&m.amount<=100&&
        (m.kind!=='agi-percent'||Number.isInteger(m.turns)&&m.turns>=1&&m.turns<=6)))||
      row.event==='damage-low-hp'&&row.payload?.kind==='heal-haste' &&row.charges===1&&
      row.payload.hasteTurns===3&&row.payload.amount===40&&row.threshold===50&&row.inclusive===true||
      ({ap:999,ct:100,'heal-percent':100})[row.payload?.kind]>=row.payload?.amount&&
      Number.isFinite(row.payload.amount)&&row.payload.amount>0);
}

// Timed operation prevention refreshes only equal or shorter casts. It
// does not strip the current buff, aura, or reaction that it prevents.
function mapSealApplicationNullified(status,lane){
  return Object.entries(status??{}).some(([key,row])=>{
    if(!key.startsWith('map-seal-immunity:')||row?.lane!==lane)return false;
    if(!row.requiresStatus)return Number.isSafeInteger(row.turns)&&row.turns>0;
    return [].concat(row.requiresStatus).some(gate=>{
      const value=status[gate];
      return value===true||(typeof value==='number'?value:value?.turns)>0||
        (gate==='courage'||gate==='reraise')&&value&&typeof value==='object'&&value.turns==null;
    });
  });
}
function withMapTimedOperationSeal(status,lane,turns,source){
  if(mapSealApplicationNullified(status,lane))return status;
  const key='map-remove-seal:'+lane;
  return status[key]?.turns>turns?status:{...status,[key]:{turns,source}};
}
