// Local playback of recorded sandbox outcomes. Never import moves, builds, or
// a rules-engine state; a replay is data to display, not a match to resume.
const format='visions-workshop-sandbox-replay';
const version=1;
export const MAX_SANDBOX_REPLAY_BYTES=4*1024*1024;
const frameLimit=256,tileLimit=4096,unitLimit=10,logLimit=2048;
const phaseSet=new Set(['advance','move','action','cast','facing','finished']);
const directionSet=new Set(['north','east','south','west']);
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:undefined;
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null);
const freshText=(o,n)=>typeof o==='string'?o.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,' ').trim().slice(0,n):'';
const finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const coordinate=n=>integer(n,-127,127);
const xy=(x,y)=>x+','+y;
const keyValid=key=>typeof key==='string'&&/^[a-z0-9][a-z0-9_-]{0,31}$/i.test(key);
const portraitSafe=portrait=>typeof portrait==='string'&&portrait.length<=128&&
  /^\/art\/[a-z0-9_-][a-z0-9_.-]*\.(?:webp|png|jpe?g|avif)$/i.test(portrait)&&!portrait.includes('..')?portrait:null;
const namedStatuses={haste:'Haste',slow:'Slow',protect:'Protect',shell:'Shell',barrier:'Barrier',courage:'Courage',reraise:'Reraise'};
const bytes=text=>new TextEncoder().encode(text).byteLength;

function projectEffects(unit){
  const preset=own(unit,'effects');
  if(Array.isArray(preset))return preset.slice(0,24).map(x=>freshText(x,120)).filter(Boolean);
  const status=own(unit,'status');
  if(!plain(status))return [];
  return Object.keys(status).slice(0,64).flatMap(key=>{
    const row=status[key];
    const turns=plain(row)?own(row,'turns'):row;
    const suffix=integer(turns,1,100)?' ('+turns+'T)':'';
    const delta=plain(row)?own(row,'delta'):null;
    const threshold=plain(row)?own(row,'minHpPercent'):null;
    if(key.startsWith('map-stat:')&&finite(delta,-1e8,1e8)){
      const label=freshText(own(row,'name'),64)||freshText(key.slice(9),64);
      const gate=finite(threshold,0,100)?' · HP ≥'+threshold+'%'+(unit.hp*100<unit.maxHp*threshold?' (inactive)':''):'';
      return [label+' '+(delta>0?'+':'')+delta+suffix+gate];
    }
    if(key==='dispelGuard'&&integer(own(row,'charges'),1,2))return ['Nullify Remove All Buffs · '+row.charges+' left'];
    if(key==='map-max-hp'&&plain(row)&&integer(own(row,'amount'),1,1e8))return ['Max HP +'+row.amount+suffix];
    if(key.startsWith('map-repeat-low-hp:')&&plain(row)&&integer(own(row,'remaining'),1,8))
      return [(freshText(own(row,'source'),64)||'Low-HP trigger')+' · '+row.remaining+' left'];
    const label=own(namedStatuses,key);
    if(label&&(row===true||plain(row)||integer(row,1,100))){
      const rate=plain(row)?own(row,'rate'):null;
      return [label+(finite(rate,0,100)?' '+rate+'%':'')+suffix];
    }
    return [];
  }).slice(0,24).map(x=>freshText(x,120));
}

function projectUnit(unit,tiles,frameNumber){
  const err=()=>new Error('Replay frame '+frameNumber+' contains invalid unit data.');
  if(!plain(unit))throw err();
  const key=own(unit,'key'),side=own(unit,'side'),slot=own(unit,'slot');
  const x=own(unit,'x'),y=own(unit,'y'),z=own(unit,'z'),facing=own(unit,'facing');
  const tile=coordinate(x)&&coordinate(y)?tiles.get(xy(x,y)):null;
  const hp=own(unit,'hp'),maxHp=own(unit,'maxHp'),ct=own(unit,'ct');
  if(!keyValid(key)||!['a','b'].includes(side)||!(slot==null||integer(slot,1,5))||
    !coordinate(x)||!coordinate(y)||!tile||tile.blocked||z!==tile.z||!directionSet.has(facing)||
    !finite(maxHp,1,1e8)||!finite(hp,0,maxHp)||!finite(ct,0,1e8))throw err();
  const label=freshText(own(unit,'label'),80)||'Unit';
  const resources={};
  for(const [current,max] of [['ap','maxAp'],['tp','maxTp']]){
    const value=own(unit,current),limit=own(unit,max);
    if(value!=null&&!finite(value,0,1e8)||limit!=null&&!finite(limit,0,1e8)||value!=null&&limit!=null&&value>limit)throw err();
    resources[current]=value??null;resources[max]=limit??null;
  }
  return {key,side,slot:slot??null,label,x,y,z,hp,maxHp,...resources,ct,facing,
    portrait:portraitSafe(own(unit,'portrait')),effects:projectEffects(unit)};
}

function normalize(payload){
  if(!plain(payload))throw new Error('Choose a valid Workshop sandbox replay JSON file.');
  const inputTerrain=own(payload,'terrain'),frames=own(payload,'frames');
  if(!Array.isArray(inputTerrain)||!inputTerrain.length||inputTerrain.length>tileLimit)throw new Error('Replay terrain is missing or exceeds the tile limit.');
  const tiles=new Map();
  for(const tile of inputTerrain){
    if(!plain(tile))throw new Error('Replay contains an invalid terrain tile.');
    const x=own(tile,'x'),y=own(tile,'y'),z=own(tile,'z'),blocked=own(tile,'blocked');
    if(!coordinate(x)||!coordinate(y)||!finite(z,-127,127)||!(blocked==null||typeof blocked==='boolean')||tiles.has(xy(x,y)))
      throw new Error('Replay terrain contains invalid or duplicate tiles.');
    tiles.set(xy(x,y),{x,y,z,blocked:blocked===true});
  }
  if(!Array.isArray(frames)||!frames.length||frames.length>frameLimit)
    throw new Error('A sandbox replay must contain 1 to '+frameLimit+' recorded frames.');
  let previousTick=-1,firstUnits=null,frameBytes=0;
  const out=frames.map((entry,index)=>{
    const n=index+1,state=plain(entry)?own(entry,'state'):null;
    if(!plain(state))throw new Error('Replay frame '+n+' is missing its state.');
    const tick=own(state,'tick'),phase=own(state,'phase'),activeKey=own(state,'activeKey')??null;
    const inputUnits=own(state,'units'),inputLog=own(state,'log');
    if(!integer(tick,0,1e9)||tick<previousTick||!phaseSet.has(phase)||
       !Array.isArray(inputUnits)||!inputUnits.length||inputUnits.length>unitLimit||
       !Array.isArray(inputLog)||inputLog.length>logLimit||inputLog.some(line=>typeof line!=='string'))
      throw new Error('Replay frame '+n+' has an invalid clock, unit roster, or event log.');
    previousTick=tick;
    const units=inputUnits.map(unit=>projectUnit(unit,tiles,n));
    const living=units.filter(u=>u.hp>0);
    const keys=new Set(units.map(u=>u.key)),positions=new Set(living.map(u=>xy(u.x,u.y)));
    const slots=units.filter(u=>u.slot!==null).map(u=>u.side+u.slot);
    if(keys.size!==units.length||positions.size!==living.length||new Set(slots).size!==slots.length||
       activeKey!==null&&!keys.has(activeKey))
      throw new Error('Replay frame '+n+' has duplicate units, occupied tiles, or an unknown active unit.');
    if(firstUnits===null)firstUnits=new Map(units.map(u=>[u.key,u.side+'|'+u.slot]));
    else if(firstUnits.size!==units.length||units.some(u=>firstUnits.get(u.key)!==u.side+'|'+u.slot))
      throw new Error('Replay frame '+n+' changes the unit roster.');
    const frame={detail:freshText(own(entry,'detail'),180)||'Recorded frame',
      state:{tick,phase,activeKey,units,log:inputLog.map(line=>freshText(line,400))}};
    frameBytes+=bytes(JSON.stringify(frame));
    if(frameBytes>MAX_SANDBOX_REPLAY_BYTES)throw new Error('The recorded replay exceeds the 4 MiB file limit.');
    return frame;
  });
  return {format,version,mapName:freshText(own(payload,'mapName'),120)||'Custom battlefield',terrain:[...tiles.values()],frames:out};
}

export function createSandboxReplay(data){
  const replay=normalize(data);
  if(bytes(JSON.stringify(replay))>MAX_SANDBOX_REPLAY_BYTES)throw new Error('The recorded replay exceeds the 4 MiB file limit.');
  return replay;
}

export function parseSandboxReplay(text){
  if(typeof text!=='string'||text.length>MAX_SANDBOX_REPLAY_BYTES||bytes(text)>MAX_SANDBOX_REPLAY_BYTES)
    throw new Error('Choose a sandbox replay JSON file no larger than 4 MiB.');
  let data;
  try{data=JSON.parse(text);}catch{throw new Error('This file does not contain valid JSON.');}
  if(!plain(data)||own(data,'format')!==format||own(data,'version')!==version)
    throw new Error('This file is not a supported version of a Workshop sandbox replay.');
  return createSandboxReplay(data);
}
