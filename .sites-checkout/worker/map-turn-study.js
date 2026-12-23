/** Browser-session studies carry only mutable battle state. The loaded formation
 * and archive are the authority for roster, abilities, art, and original rules. */
export const STUDY_VERSION=1;
const root='visions-workshop:battle-study:v'+STUDY_VERSION+':';
const maxText=450000;
const unitFields=['x','y','z','hp','ap','tp','ct','battleBravery','battleHate','facing','turns','lastTick','status','uses','chains','survivalUses','damageInstancesTaken','autoDisabledMoves'];
const stateFields=['tick','phase','activeKey','activeCastId','turnStartCt','moved','acted','statusTouched','casting','nextCastId','evocation','winner','log'];
const phases=new Set(['advance','move','action','cast','facing','finished']);
const facings=new Set(['north','east','south','west']);
const safeKey=k=>k!=='__proto__'&&k!=='prototype'&&k!=='constructor'&&k.length<=160;
const select=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const integer=(v,min,max)=>finite(v,min,max)&&Number.isInteger(v);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const allowedModes=['map','custom','off'];
function safeTree(value,depth=0){
  if(value==null||typeof value==='boolean')return true;
  if(typeof value==='string')return value.length<=1600;
  if(typeof value==='number')return finite(value,-1e12,1e12);
  if(depth>=8)return false;
  if(Array.isArray(value))return value.length<=3600&&value.every(v=>safeTree(v,depth+1));
  return plain(value)&&Object.keys(value).length<=128&&Object.entries(value).every(([k,v])=>safeKey(k)&&safeTree(v,depth+1));
}
export function studyIdentity(config){
  const input=[config.mapName,config.carry===true,config.terrain,config.rules,config.units];
  if(config.benchmarkOptions){
    const {name,settings}=config.benchmarkOptions;
    input.push([name,settings?.mode,settings?.manualFacing===true,Object.entries(settings?.customEffects??{}).sort(([a],[b])=>a.localeCompare(b))]);
  }
  const source=JSON.stringify(input,(key,value)=>key==='components'&&Array.isArray(value)&&value.every(x=>x?.phase&&x?.coverage)?undefined:value);
  let a=0x811c9dc5,b=0x9e3779b9;
  for(let i=0;i<source.length;i++){
    a=Math.imul(a^source.charCodeAt(i),0x01000193);b=Math.imul(b^source.charCodeAt(i),0x85ebca77);
  }
  return root+(a>>>0).toString(36)+'-'+(b>>>0).toString(36)+'-'+source.length;
}
export function snapshotStudyState(state){
  return {...select(state,stateFields),units:state.units.map(u=>({key:u.key,...select(u,unitFields)})),
    rulesActive:state.rules?.active??{}};
}
export function restoreStudyState(seed,snapshot){
  const reject=()=>{throw new Error('This checkpoint no longer matches the current battle.');};
  if(!plain(snapshot)||!safeTree(snapshot)||!phases.has(snapshot.phase)||!integer(snapshot.tick,0,1e9)||
    !Array.isArray(snapshot.units)||snapshot.units.length!==seed.units.length||
    !Array.isArray(snapshot.log)||snapshot.log.some(s=>typeof s!=='string')||
    !Array.isArray(snapshot.casting)||snapshot.casting.length>seed.units.length||
    !Array.isArray(snapshot.statusTouched)||snapshot.statusTouched.some(k=>typeof k!=='string'||!safeKey(k))||
    !integer(snapshot.nextCastId,1,1e9)||typeof snapshot.moved!=='boolean'||typeof snapshot.acted!=='boolean'||
    !plain(snapshot.evocation)||seed.sides.some(s=>!finite(snapshot.evocation[s],0,100))||
    !plain(snapshot.rulesActive))reject();
  const byKey=new Map(seed.units.map(u=>[u.key,u]));
  if((snapshot.activeKey!=null&&!byKey.has(snapshot.activeKey))||
     (['move','action','cast','facing'].includes(snapshot.phase)&&!byKey.has(snapshot.activeKey))||
     (snapshot.winner!=null&&snapshot.winner!=='draw'&&!seed.sides.includes(snapshot.winner)))reject();
  const panels=new Map(seed.terrain.map(p=>[p.x+','+p.y,p]));
  const seen=new Set(),stand=new Set();
  const units=snapshot.units.map(row=>{
    if(!plain(row)||!byKey.has(row.key)||seen.has(row.key))reject();
    seen.add(row.key);
    const base=byKey.get(row.key),xy=row.x+','+row.y,tile=panels.get(xy);
    if(row.battleBravery!==undefined&&!integer(row.battleBravery,0,100))reject();
    if(row.battleHate!==undefined&&!Number.isSafeInteger(row.battleHate))reject();
    if(row.autoDisabledMoves!==undefined){
      const validMoves=new Set(((base.report?.attacker??base.report)?.moves??[]).map(move=>move.id));
      if(!Array.isArray(row.autoDisabledMoves)||row.autoDisabledMoves.length>validMoves.size||
        new Set(row.autoDisabledMoves).size!==row.autoDisabledMoves.length||
        row.autoDisabledMoves.some(id=>typeof id!=='string'||!validMoves.has(id)))reject();
    }
    for(const key of ['charm','confusion','berserk']){
      const order=row.status?.[key]?.controlOrder;
      if(order!=null&&!integer(order,1,Number.MAX_SAFE_INTEGER-1))reject();
    }
    const hpGrant=row.status?.['map-max-hp'];
    if(hpGrant!=null&&(!plain(hpGrant)||!integer(hpGrant.amount,1,base.maxHp)||!integer(hpGrant.turns,1,6)))reject();
    const hpDown=row.status?.['map-stat:max-hp:down'];
    if(hpDown!=null&&(!plain(hpDown)||!integer(hpDown.delta,1-base.maxHp,-1)||!integer(hpDown.turns,1,4)))reject();
    const maxHp=base.maxHp+(hpGrant?.amount??0)+(hpDown?.delta??0);
    if(!tile||tile.blocked||row.z!==tile.z||!integer(row.x,-127,127)||!integer(row.y,-127,127)||
      !finite(row.hp,0,maxHp)||!finite(row.ct,0,1e9)||!facings.has(row.facing)||!integer(row.turns,0,1e9)||
      !(row.lastTick===null||integer(row.lastTick,0,snapshot.tick))||!plain(row.status))reject();
    if(row.hp>0&&stand.has(xy))reject();
    if(row.hp>0)stand.add(xy);
    for(const [k,m] of [['ap','maxAp'],['tp','maxTp']])
      if(row[k]!=null&&!finite(row[k],0,base[m]??1e8))reject();
    return {...base,...select(row,unitFields),maxHp};
  });
  const castIds=new Set();
  for(const cast of snapshot.casting){
    if(!plain(cast)||!integer(cast.id,1,snapshot.nextCastId-1)||castIds.has(cast.id)||
       !byKey.has(cast.casterKey)||(cast.commandSide!=null&&!seed.sides.includes(cast.commandSide))||!plain(cast.action)||cast.action.moveId!==cast.moveId||
       (cast.action.targetKey!=null&&!byKey.has(cast.action.targetKey))||
       (cast.action.targetKeys!=null&&(!Array.isArray(cast.action.targetKeys)||cast.action.targetKeys.some(k=>!byKey.has(k))))||!integer(cast.startTick,0,snapshot.tick)||
       !integer(cast.dueTick,cast.startTick+1,1e9)||
       !byKey.get(cast.casterKey).report?.moves?.some(m=>m.id===cast.moveId&&(cast.sequence===true?
         m.battle?.sequence?.length===1&&m.battle.sequence[0].executable&&
         m.battle.sequence[0].plan?.castSpeed===cast.castSpeed&&Boolean(cast.action.targetKey)&&
         cast.action.targetKeys==null&&cast.action.tile==null&&cast.independentAim==null&&cast.areaReleaseAim==null:
         cast.sequence==null&&m.battle?.castSpeed===cast.castSpeed&&Boolean(m.battle?.holdChangedArea)===(cast.areaReleaseAim!=null))))reject();
    if(cast.independentAim!=null&&(!Array.isArray(cast.independentAim)||cast.independentAim.length<2||cast.independentAim.length>6||
      cast.independentAim[0]?.key!==cast.casterKey||new Set(cast.independentAim.slice(1).map(row=>row?.key)).size!==cast.independentAim.length-1||
      cast.independentAim.some(row=>!plain(row)||!byKey.has(row.key)||!integer(row.x,-127,127)||!integer(row.y,-127,127)||
        !finite(row.z,-127,127)||panels.get(row.x+','+row.y)?.blocked||row.z!==panels.get(row.x+','+row.y)?.z)||cast.independentAim.slice(1).some((row,i)=>row.key!==(cast.action.targetKeys??[cast.action.targetKey])[i])||
      cast.independentAim.length!==(cast.action.targetKeys??[cast.action.targetKey]).length+1))reject();
    const selfArea=cast.action.targetKey===cast.casterKey&&byKey.get(cast.casterKey).report.moves.some(m=>
      m.id===cast.moveId&&m.battle?.allowSelf===true&&m.battle?.holdChangedArea===true);
    if(cast.areaReleaseAim!=null&&(!Array.isArray(cast.areaReleaseAim)||cast.areaReleaseAim.length<(selfArea?1:2)||
      cast.areaReleaseAim.length>byKey.size||cast.independentAim!=null||cast.action.targetKeys!=null||cast.action.tile!=null||
      cast.areaReleaseAim[0]?.key!==cast.casterKey||
      new Set(cast.areaReleaseAim.map(row=>row?.key)).size!==cast.areaReleaseAim.length||
      !cast.areaReleaseAim.slice(selfArea?0:1).some(row=>row?.key===cast.action.targetKey)||
      cast.areaReleaseAim.some(row=>!plain(row)||!byKey.has(row.key)||!integer(row.x,-127,127)||!integer(row.y,-127,127)||
        !finite(row.z,-127,127)||panels.get(row.x+','+row.y)?.blocked||row.z!==panels.get(row.x+','+row.y)?.z)))reject();
    castIds.add(cast.id);
  }
  if(snapshot.phase==='cast'&&!snapshot.casting.some(c=>c.id===snapshot.activeCastId&&c.casterKey===snapshot.activeKey))reject();
  return {...seed,...select(snapshot,stateFields),units};
}
export const PRACTICE_WINDOW_LIMIT=24;
export function practiceWindow(before,after,move,detail,result,stage){
  const actor=before.units.find(unit=>unit.key===before.activeKey);
  if(!actor||!move)return null;
  const modeledStates=new Set(['haste','slow','protect','shell','courage','reraise','barrier','pre-reraise-removal','map-max-hp','dispelGuard']);
  const effects=unit=>Object.entries(unit.status??{}).filter(([id,value])=>{
    if(!modeledStates.has(id)&&!id.startsWith('map-stat:')||!value)return false;
    if(typeof value!=='object')return value===true||value>0;
    if(value.turns!=null&&value.turns<=0)return false;
    if(value.minHpPercent!=null&&(!unit.maxHp||unit.hp*100<unit.maxHp*value.minHpPercent))return false;
    if(value.requiresCourage&&!unit.status.courage)return false;
    return true;
  }).map(([id,value])=>{
    if(id==='dispelGuard')return 'Nullify Remove All Buffs · '+value.charges+' left';
    const name=value.name??({'pre-reraise-removal':'Pre-hit Remove Reraise'})[id]??(id.startsWith('map-stat:')?id.split(':')[1]:id[0].toUpperCase()+id.slice(1));
    const turns=typeof value==='number'?value:value.turns;
    return name+(id==='map-max-hp'?' +'+value.amount:Number.isFinite(value.delta)?' '+(value.delta>0?'+':'')+value.delta:'')+(turns!=null?' ('+turns+'T)':'');
  }).slice(0,10);
  const end=after.units.find(unit=>unit.key===actor.key)??actor;
  const resources=Object.fromEntries(['ap','tp'].filter(key=>Number.isFinite(actor[key])&&Number.isFinite(end[key])).map(key=>[key,[actor[key],end[key]]]));
  const max=move.maxUses??move.battle?.uses;
  if(Number.isInteger(max))resources.uses=[Math.max(0,max-(actor.uses?.[move.id]??0)),Math.max(0,max-(end.uses?.[move.id]??0))];
  const outcomes=(result?.outcomes??[]).map(row=>{
    const target=before.units.find(unit=>unit.key===row.key);
    return {target:target?.label??row.key,hit:row.hit??null,damage:row.damage??null,healed:row.healed??null,hits:row.hits??[],
      active:target&&row.hit===true?effects(target):[],applied:row.appliedEffects??[],
      penetration:row.impact?.penetration??[],removed:row.impact?.removed??[],unmodeledSeals:row.impact?.unmodeledSeals===true};
  });
  return {tick:before.tick,actor:actor.label??actor.key,detail,stage,resources,outcomes,active:effects(actor),
    unsupported:[...(result?.unsupported??[])]};
}
const validWindows=windows=>{
  const short=value=>typeof value==='string'&&value.length<=1600;
  const list=(value,valid,max=24)=>Array.isArray(value)&&value.length<=max&&value.every(valid);
  const n=value=>finite(value,-1e9,1e9);
  return list(windows,row=>plain(row)&&integer(row.tick,0,1e9)&&short(row.actor)&&short(row.detail)&&
    ['reserved','resolved','released','fizzled'].includes(row.stage)&&plain(row.resources)&&
    Object.entries(row.resources).every(([key,value])=>['ap','tp','uses'].includes(key)&&list(value,n,2)&&value.length===2)&&
    list(row.active,short,10)&&list(row.unsupported,short)&&list(row.outcomes,hit=>plain(hit)&&
      short(hit.target)&&[null,true,false].includes(hit.hit)&&(hit.damage===null||n(hit.damage))&&(hit.healed===null||n(hit.healed))&&
      list(hit.hits,n)&&list(hit.active,short,10)&&list(hit.applied,short)&&list(hit.penetration,pen=>plain(pen)&&short(pen.name)&&n(pen.value),4)&&
      list(hit.removed,removed=>plain(removed)&&short(removed.name)&&['before','after'].includes(removed.timing))&&
      typeof hit.unmodeledSeals==='boolean',12),PRACTICE_WINDOW_LIMIT);
};
function validateStudy(study,seed){
  if(study?.version!==STUDY_VERSION||!Array.isArray(study.lines)||study.lines.length>4||
    !allowedModes.includes(study.settings?.mode)||typeof study.settings.manualFacing!=='boolean'||
    !plain(study.settings.customEffects)||!safeTree(study.settings))throw new Error('Invalid battle study.');
  restoreStudyState(seed,study.checkpoint);
  for(const line of study.lines){
    if(typeof line?.name!=='string'||!line.name.trim()||line.name.length>60||
      typeof line.note!=='string'||line.note.length>280||!isStudyContinuation(study.checkpoint,line.state))
      throw new Error('Invalid saved line.');
    restoreStudyState(seed,line.state);
    if(line.windows!=null&&(!validWindows(line.windows)||!safeTree(line.windows)))throw new Error('Invalid practice window history.');
  }
  if(study.script!=null)validatePracticeScript(study.script,seed);
  return study;
}
export function readBattleStudy(storage,key,seed){
  try{
    const raw=storage?.getItem(key);
    return raw&&raw.length<=maxText?validateStudy(JSON.parse(raw),seed):null;
  }catch{return null;}
}
export function persistBattleStudy(storage,key,study){
  try{
    if(!storage)return false;
    if(!study){storage.removeItem(key);return true;}
    const raw=JSON.stringify(study);
    if(raw.length>maxText)return false;
    storage.setItem(key,raw);return true;
  }catch{return false;}
}
export function isStudyContinuation(checkpoint,state){
  return Number.isFinite(state?.tick)&&state.tick>=checkpoint.tick&&Array.isArray(state.log)&&Array.isArray(checkpoint.log)&&
    JSON.stringify(checkpoint.rulesActive??{})===JSON.stringify(state.rulesActive??{})&&
    checkpoint.log.length<=state.log.length&&checkpoint.log.every((step,i)=>state.log[i]===step);
}
export function studyUnitDelta(checkpoint,line,key){
  const base=checkpoint.units.find(unit=>unit.key===key),end=line.units.find(unit=>unit.key===key);
  if(!base||!end)return null;
  return {...Object.fromEntries(['hp','ap','tp','ct'].map(k=>[k,Number.isFinite(base[k])&&Number.isFinite(end[k])?end[k]-base[k]:null])),
    moved:base.x!==end.x||base.y!==end.y,
    effects:Object.keys(end.status??{}).filter(k=>JSON.stringify(end.status[k])!==JSON.stringify(base.status?.[k])),
    removed:Object.keys(base.status??{}).filter(k=>!Object.hasOwn(end.status??{},k))};
}

// Detached file format. Only build selectors and mutable state travel; trusted
// terrain, reports, effects, and portraits always come from this Site.
export const MAX_SCENARIO_BYTES=512*1024;
const scenarioFormat='visions-workshop-battle-scenario';
const scenarioVersion=1;
const scriptLimit=120;
const size=s=>new TextEncoder().encode(s).length;
const unitKey=k=>typeof k==='string'&&/^[ab][1-5]$/.test(k);
const ailmentKey=k=>k==='shared-ct'||unitKey(k)||/^[ab][1-5]:[a-z][a-z-]{0,30}$/.test(k);
const ailmentOutcome=v=>['landed','resisted'].includes(v);
const point=p=>plain(p)&&integer(p.x,-127,127)&&integer(p.y,-127,127);
const actionId=id=>typeof id==='string'&&/^[a-z0-9_:+.-]{1,128}$/i.test(id);
const keysOnly=(o,list)=>Object.keys(o).every(k=>list.includes(k));
const outcome=v=>v==='hit'||v==='miss'||v==='critical'||finite(v,0,100)||
  typeof v==='string'&&/^critical:(?:[1-9]|1[0-9]|20)(?:,(?:[1-9]|1[0-9]|20)){0,19}$/.test(v)&&
  new Set(v.slice(9).split(',')).size===v.slice(9).split(',').length;
function goodChoice(choice){
  return plain(choice)&&keysOnly(choice,['moveId','targetKey','targetKeys','tile','hitOutcome','hitOutcomes','statusOutcomes','sequenceTargetKey','sequenceTile'])&&actionId(choice.moveId)&&
    (choice.targetKey==null||choice.targetKey===''||unitKey(choice.targetKey))&&
    (choice.sequenceTargetKey==null||unitKey(choice.sequenceTargetKey))&&(choice.sequenceTile==null||point(choice.sequenceTile))&&
    (choice.targetKeys==null||Array.isArray(choice.targetKeys)&&choice.targetKeys.length<=10&&choice.targetKeys.every(unitKey))&&
    (choice.tile==null||point(choice.tile))&&(choice.hitOutcome==null||outcome(choice.hitOutcome))&&
    (choice.hitOutcomes==null||plain(choice.hitOutcomes)&&Object.entries(choice.hitOutcomes).every(([k,v])=>unitKey(k)&&outcome(v)))&&
    (choice.statusOutcomes==null||plain(choice.statusOutcomes)&&Object.entries(choice.statusOutcomes).every(([k,v])=>ailmentKey(k)&&ailmentOutcome(v)));
}
export function validatePracticeScript(script,seed){
  if(!Array.isArray(script)||script.length>scriptLimit)throw new Error('Invalid opponent script.');
  for(const step of script){
    if(!plain(step)||!unitKey(step.actor)||!step.actor.startsWith('b')||
      !seed.units.some(u=>u.key===step.actor&&u.side==='b'))throw new Error('Invalid scripted unit.');
    const ok=step.kind==='move'&&(step.tile===null||point(step.tile))||
      step.kind==='action'&&(step.choice===null||goodChoice(step.choice))&&(step.origin==null||point(step.origin))||
      step.kind==='facing'&&facings.has(step.direction)||
      step.kind==='cast'&&actionId(step.moveId)&&(step.sequenceTargetKey==null||unitKey(step.sequenceTargetKey))&&(step.sequenceTile==null||point(step.sequenceTile))&&plain(step.outcomes)&&Object.entries(step.outcomes).every(([k,v])=>unitKey(k)&&outcome(v)||k.startsWith('ailment:')&&ailmentKey(k.slice(8))&&ailmentOutcome(v));
    if(!ok||!safeTree(step))throw new Error('Invalid opponent step.');
  }
  return script;
}
export function createPortableScenario(source,identity,study,release){
  const value={format:scenarioFormat,version:scenarioVersion,release,source,identity,study};
  return parsePortableScenario(JSON.stringify(value),release);
}
export function parsePortableScenario(input,release){
  if(typeof input!=='string'||input.length>MAX_SCENARIO_BYTES||size(input)>MAX_SCENARIO_BYTES)
    throw new Error('Choose a scenario JSON file under 512 KiB.');
  let v;
  try{v=JSON.parse(input);}catch{throw new Error('This file does not contain valid JSON.');}
  if(!plain(v)||v.format!==scenarioFormat||v.version!==scenarioVersion)throw new Error('Choose a Workshop battle scenario, not a playback replay.');
  if(typeof v.release!=='string'||!/^\d+\.\d+(?:\.\d+)?$/.test(v.release)||v.release!==release)
    throw new Error('This scenario requires Workshop v'+(typeof v.release==='string'&&/^\d+\.\d+(?:\.\d+)?$/.test(v.release)?v.release:' (unknown)')+'. Current: v'+release+'.');
  if(!validScenarioSource(v.source)||!isIdentity(v.identity)||!plain(v.study)||!Array.isArray(v.study.lines)||v.study.lines.length>4)
    throw new Error('This scenario contains invalid maps, builds, or checkpoints.');
  return v;
}
function validScenarioSource(source){
  if(!plain(source)||typeof source.mapKey!=='string'||!/^[a-z0-9_-]{1,100}$/i.test(source.mapKey)||
    !['1','4'].includes(source.roster?.mode)||!Array.isArray(source.selectors)||source.selectors.length!==2||
    source.selectors.some(x=>typeof x!=='string'||!x.startsWith('?')||x.length>16000||/[#\x00-\x1f]/.test(x))||
    !plain(source.placements)||Object.entries(source.placements).some(([k,x])=>!unitKey(k)||typeof x!=='string'||!(k[0]==='a'?/^P\d{1,3}$/:/^E\d{1,3}$/).test(x))||
    !safeTree(source.roster))return false;
  if(source.benchmark!=null)validatedBenchmarkOptions(source.benchmark);
  return true;
}
export function verifyPortableStudy(scenario,config,seed){
  if(scenario.identity!==studyIdentity(config))
    throw new Error('This scenario no longer matches the archived builds or map.');
  return validateStudy(scenario.study,seed);
}

// A benchmark is a definition of the opening, not a saved turn or a replay.
// Its fingerprint is taken BEFORE applying overrides so changed builds never
// silently become the baseline for an older result.
const benchmarkFormat='visions-workshop-opening-benchmark';
export const benchmarkStorageKey='visions-workshop:opening-benchmarks:v1';
const benchmarkLimit=20;
const benchmarkName=v=>typeof v==='string'?v.trim().replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,''):'';
const isIdentity=v=>typeof v==='string'&&v.length<=110&&v.startsWith(root);
const benchmarkRelease=v=>typeof v==='string'&&/^\d+\.\d+(?:\.\d+)?$/.test(v);
function validatedBenchmarkOptions(raw){
  const label=benchmarkName(raw?.name);
  if(!plain(raw)||!label||label.length>60||!isIdentity(raw.identity)||!plain(raw.overrides)||
    Object.entries(raw.overrides).some(([key,value])=>!unitKey(key)||!plain(value)||!keysOnly(value,['maxHp','hp'])||
      Object.keys(value).length===0||value.maxHp!=null&&!integer(value.maxHp,1,1e8)||value.hp!=null&&!integer(value.hp,0,1e8)||
      Object.values(value).some(v=>v==null)||value.maxHp!=null&&value.hp>value.maxHp))
    throw new Error('Enter a benchmark name and valid opening HP values.');
  const settings=raw.settings;
  if(!plain(settings)||!keysOnly(settings,['mode','customEffects','manualFacing'])||!allowedModes.includes(settings.mode)||
    typeof settings.manualFacing!=='boolean'||!plain(settings.customEffects)||
    Object.entries(settings.customEffects).some(([k,v])=>!safeKey(k)||!integer(v,-300,300)))
    throw new Error('This benchmark has invalid map settings.');
  return {name:label,identity:raw.identity,overrides:raw.overrides,settings};
}
export function createOpeningBenchmark(source,config,release,name,overrides,settings){
  return parseOpeningBenchmark(JSON.stringify({format:benchmarkFormat,version:1,release,source,
    name,identity:studyIdentity(config),overrides,settings}),release);
}
export function parseOpeningBenchmark(raw,release=null){
  if(typeof raw!=='string'||raw.length>MAX_SCENARIO_BYTES||size(raw)>MAX_SCENARIO_BYTES)
    throw new Error('Choose a benchmark JSON file under 512 KiB.');
  let value;
  try{value=JSON.parse(raw);}catch{throw new Error('This file does not contain valid JSON.');}
  if(!plain(value)||value.format!==benchmarkFormat||value.version!==1||!benchmarkRelease(value.release))
    throw new Error('Choose a Workshop opening benchmark file.');
  if(release!==null&&value.release!==release)
    throw new Error('This benchmark requires Workshop v'+value.release+'. Current: v'+release+'.');
  if(!validScenarioSource(value.source)||value.source.benchmark!=null)
    throw new Error('This benchmark contains an invalid map or formation.');
  return {format:benchmarkFormat,version:1,release:value.release,source:value.source,...validatedBenchmarkOptions(value)};
}
export function parseBattleSetupFile(raw,release){
  if(typeof raw!=='string'||raw.length>MAX_SCENARIO_BYTES||size(raw)>MAX_SCENARIO_BYTES)
    throw new Error('Choose a setup JSON file under 512 KiB.');
  let type;
  try{type=JSON.parse(raw)?.format;}catch{throw new Error('This file does not contain valid JSON.');}
  return type===benchmarkFormat?{benchmark:parseOpeningBenchmark(raw,release)}:{study:parsePortableScenario(raw,release)};
}
export function applyOpeningBenchmark(config,raw){
  const benchmark=validatedBenchmarkOptions(raw);
  if(studyIdentity(config)!==benchmark.identity)throw new Error('This benchmark no longer matches the archived builds or map.');
  const unitsByKey=new Map(config.units.map(unit=>[unit.key,unit]));
  const overrides=Object.entries(benchmark.overrides);
  for(const [key,value] of overrides){
    const unit=unitsByKey.get(key);
    if(!unit)throw Error('A benchmark HP override references a missing unit.');
    if(value.hp!=null&&value.hp>(value.maxHp??unit.maxHp))throw Error('Starting HP cannot exceed Max HP.');
  }
  return {...config,units:config.units.map(unit=>{
    const change=benchmark.overrides[unit.key];
    if(!change)return unit;
    const maxHp=change.maxHp??unit.maxHp,hp=change.hp??(change.maxHp==null?unit.hp:maxHp);
    const report=unit.report&&change.maxHp!=null?{...unit.report,stats:{...unit.report.stats,hp:maxHp},
      mapBaseStats:{...(unit.report.mapBaseStats??unit.report.stats),hp:maxHp}}:unit.report;
    return {...unit,hp,maxHp,report};
  })};
}
function benchmarkList(storage){
  const raw=storage?.getItem(benchmarkStorageKey);
  if(!raw)return [];
  if(raw.length>MAX_SCENARIO_BYTES)throw Error('Saved benchmark storage exceeds its limit.');
  const items=JSON.parse(raw);
  if(!Array.isArray(items)||items.length>benchmarkLimit)throw Error('Saved benchmarks are unreadable.');
  return items.map(x=>parseOpeningBenchmark(JSON.stringify(x)));
}
export function readOpeningBenchmarks(storage){
  try{return benchmarkList(storage);}catch{return [];}
}
export function saveOpeningBenchmark(storage,value){
  if(!storage)throw Error('This browser cannot save benchmarks. Download the JSON instead.');
  const item=parseOpeningBenchmark(JSON.stringify(value)),items=benchmarkList(storage);
  if(items.some(other=>other.name.toLowerCase()===item.name.toLowerCase()))
    throw Error('That benchmark name is already saved. Choose a different name.');
  if(items.length>=benchmarkLimit)throw Error('Twenty benchmarks are saved. Download this one or remove an old benchmark first.');
  const raw=JSON.stringify([...items,item]);
  if(size(raw)>MAX_SCENARIO_BYTES)throw Error('Benchmark storage is full. Download the JSON instead.');
  storage.setItem(benchmarkStorageKey,raw);
}
export function removeOpeningBenchmark(storage,name){
  if(!storage)throw Error('This browser cannot change saved benchmarks.');
  storage.setItem(benchmarkStorageKey,JSON.stringify(benchmarkList(storage).filter(item=>item.name!==name)));
}
