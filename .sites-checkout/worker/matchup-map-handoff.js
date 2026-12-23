// Same-tab link: send only the resolved roster identity needed by Map Browser.
export const matchupMapHandoffKey='visions-workshop:matchup-map-handoff:v1';
const sides=['a','b'];
export const mapTurnReferenceKey='visions-workshop:map-turn-sources:v1';
export const mapTurnFingerprint=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(36);};
export const mapTurnSourceOk=row=>label(row?.name,48)&&typeof row?.search==='string'&&row.search.startsWith('?')&&row.search.length<=16000;
// Practice lineups carry only base unit IDs, never equipped builds or saves.
const practiceSlots=['unit','p2-unit','p3-unit','p4-unit','p5-unit'];
export function mapPracticeSlots(search,mode){
  if(typeof search!=='string'||!search.startsWith('?')||search.length>512||!['1','4'].includes(mode))return null;
  const slots=practiceSlots.slice(0,mode==='1'?5:3),params=new URLSearchParams(search);
  if(params.getAll('vision-mastery').length!==1||params.get('vision-mastery')!=='0'||
    [...params.keys()].some(k=>k!=='vision-mastery'&&!slots.includes(k)))return null;
  const rows=[];
  for(const [i,key] of slots.entries()){
    const ids=params.getAll(key);
    if(ids.length>1||ids.length&&!/^UN_[A-Z0-9_]{3,90}$/.test(ids[0]))return null;
    if(ids.length)rows.push({slot:i+1,id:ids[0]});
  }
  return rows.length?rows:null;
}
export function mapPracticeSourceMatches(row,side,mode){
  const slots=mapPracticeSlots(row?.search,mode);
  return !!(row?.practice===true&&row.name===side?.name&&slots&&slots.length===side.units?.length&&
    slots.every(({slot,id})=>side.units.some(u=>u.slot===slot&&u.id===id)));
}
const exactSource=row=>({name:row.name,search:row.search,...(row.practice===true?{practice:true}:{})});
const placementSignature=scenario=>JSON.stringify([scenario.mode,...scenario.pair.map(row=>row.search)]);
// Preserve starts only for the exact prior scenario. Map Browser still
// checks side legality, occupancy and terrain before using the migrated starts.
export function carryPracticeMapPlacements(storage,before,oldRoster,after,newRoster){
  const old=normalizeMatchupScenario(before), next=normalizeMatchupScenario(after);
  const prior=normalizeMatchupMapHandoff(oldRoster), roster=normalizeMatchupMapHandoff(newRoster);
  if(!old?.map||!next||!prior||!roster||old.map!==next.map||old.mode!==next.mode||
    prior.mode!==old.mode||roster.mode!==next.mode||!old.pair.some(row=>row.practice))return false;
  for(const [i,side] of sides.entries()){
    const a=old.pair[i],b=next.pair[i];
    if(a.name!==prior.sides[side].name||b.name!==roster.sides[side].name||
      a.practice&&!mapPracticeSourceMatches(a,prior.sides[side],old.mode)||
      b.practice&&!mapPracticeSourceMatches(b,roster.sides[side],next.mode))return false;
  }
  const key='visions-workshop:map-placements:v1';
  try{
    const raw=storage.getItem(key), saved=raw&&raw.length<20000&&JSON.parse(raw);
    if(!saved||saved.signature!==placementSignature(old)||!saved.maps?.[old.map])return false;
    const placements={};
    for(const [i,side] of sides.entries()){
      const a=old.pair[i],b=next.pair[i];
      if(!(a.practice&&b.practice)&&(a.practice!==b.practice||a.name!==b.name||a.search!==b.search))continue;
      for(const unit of roster.sides[side].units){
        if(!prior.sides[side].units.some(oldUnit=>oldUnit.slot===unit.slot&&oldUnit.id===unit.id))continue;
        const unitKey=side+unit.slot,spawn=saved.maps[old.map][unitKey];
        if(typeof spawn==='string'&&(side==='a'?/^P[1-9]\d*$/:/^E[1-9]\d*$/).test(spawn))placements[unitKey]=spawn;
      }
    }
    // Do not drop starts on other maps if the lineup itself has not changed.
    if(placementSignature(old)!==placementSignature(next))
      storage.setItem(key,JSON.stringify({signature:placementSignature(next),maps:{[next.map]:placements}}));
    return true;
  }catch{return false;}
}
// Reference the exact saved snapshots within this browser, never copy build data to the map token.
export function writeMapTurnSources(storage,pair,mode){
  if(!['1','4'].includes(mode)||!Array.isArray(pair)||pair.length!==2||!pair.every(mapTurnSourceOk))return false;
  const practice=pair.some(row=>row.practice===true);
  if(practice&&pair.some(row=>row.practice===true&&!mapPracticeSlots(row.search,mode)))return false;
  // Only a practice handoff needs a same-tab frozen pair. Saved-only
  // handoffs still carry names and fingerprints, not query strings.
  try{storage.setItem(mapTurnReferenceKey,JSON.stringify({mode,pair:pair.map(row=>({
    name:row.name,version:mapTurnFingerprint(row.search),...(practice?exactSource(row):{})
  })),...(practice?{practice:true}:{})}));return true;}catch{return false;}
}
const label=(value,max)=>typeof value==='string'&&value.trim()&&value.length<=max?value.trim():null;
function portraitPath(value){
  if(typeof value!=='string'||!value.startsWith('/art/')||value.length>220)return null;
  let leaf;
  try{leaf=decodeURIComponent(value.slice(5));}catch{return null;}
  if(!/^[a-z0-9_-][a-z0-9_.-]*\.(?:png|webp|jpe?g|avif)$/i.test(leaf))return null;
  return '/art/'+encodeURIComponent(leaf);
}
export function normalizeMatchupMapHandoff(data){
  if(data?.v!==1||!['1','4'].includes(data.mode))return null;
  const limit=data.mode==='1'?5:3;
  const clean={v:1,mode:data.mode,sides:{}};
  for(const side of sides){
    const entry=data.sides?.[side], name=label(entry?.name,48);
    if(!name||!Array.isArray(entry.units)||!entry.units.length||entry.units.length>limit)return null;
    const used=new Set(),units=[];
    for(const row of entry.units){
      const slot=row?.slot,id=row?.id,name=label(row?.name,128);
      if(!Number.isInteger(slot)||slot<1||slot>limit||used.has(slot)||!name||
        typeof id!=='string'||!/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(id))return null;
      const portrait=portraitPath(row.portrait);
      used.add(slot);units.push({id,name,slot,...(portrait?{portrait}:{})});
    }
    clean.sides[side]={name,units:units.sort((a,b)=>a.slot-b.slot)};
  }
  return clean;
}
export function writeMatchupMapHandoff(storage,pair,units,mode){
  const payload=normalizeMatchupMapHandoff({v:1,mode,sides:{
    a:{name:pair?.[0]?.name,units:units?.a},
    b:{name:pair?.[1]?.name,units:units?.b}
  }});
  if(!payload)return false;
  try{storage.setItem(matchupMapHandoffKey,JSON.stringify(payload));return true;}catch{return false;}
}
export function readMatchupMapHandoff(storage){
  try{
    const raw=storage.getItem(matchupMapHandoffKey);
    if(typeof raw!=='string'||raw.length>8192)return null;
    return normalizeMatchupMapHandoff(JSON.parse(raw));
  }catch{return null;}
}
export function clearMatchupMapHandoff(storage){
  try{storage.removeItem(matchupMapHandoffKey);storage.removeItem(mapTurnReferenceKey);storage.removeItem(matchupScenarioKey);storage.removeItem(startsKey);return true;}catch{return false;}
}

// Browser-local exact comparison snapshot. Never serializes saved build data to a URL.
const startsKey='visions-workshop:matchup-scenario-starts:v1';
export const matchupScenarioKey='visions-workshop:matchup-scenario:v1';
export function normalizeMatchupScenario(data){
  if(data?.v!==1||(data.map!==null&&!/^QE_[A-Z0-9_]{1,95}$/i.test(data.map??''))||!['1','4'].includes(data.mode)||
    !Array.isArray(data.pair)||data.pair.length!==2||!data.pair.every(mapTurnSourceOk)||
    data.pair.some(row=>row.practice===true&&!mapPracticeSlots(row.search,data.mode)))return null;
  return {v:1,map:data.map,mode:data.mode,pair:data.pair.map(exactSource)};
}
export function writeMatchupScenario(storage,data){
  const scenario=normalizeMatchupScenario(data);
  if(!scenario)return false;
  try{storage.setItem(matchupScenarioKey,JSON.stringify(scenario));return true;}catch{return false;}
}
export function readMatchupScenario(storage,exactMap){
  try{
    const raw=storage.getItem(matchupScenarioKey);
    const value=raw&&raw.length<=33000&&normalizeMatchupScenario(JSON.parse(raw));
    return value&&(exactMap===undefined||value.map===exactMap)?value:null;
  }catch{return null;}
}

// Coordinates come from the chosen map's validated, side-legal spawn cells.
export function writeMatchupScenarioStarts(storage,map,roster,selected,spawns){
  const scenario=readMatchupScenario(storage,map),clean=normalizeMatchupMapHandoff(roster);
  if(!scenario||!clean||scenario.mode!==clean.mode||!scenario.pair.every((row,i)=>row.name===clean.sides[sides[i]].name))return false;
  const expected=sides.flatMap(side=>clean.sides[side].units.map(unit=>[side,unit]));
  const occupied=new Set(), placements=[];
  for(const [side,{id,name,slot}] of expected){
    const key=side+slot,start=selected[key],point=spawns.get(start);
    if(!point||point.blocked||!(side==='a'?/^P[1-9]\d*$/:/^E[1-9]\d*$/).test(start)||
      !Number.isInteger(point.x)||!Number.isInteger(point.y)||!Number.isFinite(point.z))continue;
    const tile=point.x+','+point.y;
    if(occupied.has(tile))continue;
    occupied.add(tile);placements.push({key,id,name,x:point.x,y:point.y,z:point.z});
  }
  try{storage.setItem(startsKey,JSON.stringify({scenario,expected:expected.length,placements}));return true;}catch{return false;}
}
export function readMatchupScenarioStarts(storage,map){
  const scenario=readMatchupScenario(storage,map);
  if(!scenario)return null;
  try{
    const raw=storage.getItem(startsKey);
    const data=raw&&raw.length<=38000&&JSON.parse(raw);
    const roster=readMatchupMapHandoff(storage);
    if(!data||!roster||roster.mode!==scenario.mode||JSON.stringify(data.scenario)!==JSON.stringify(scenario))return null;
    const expected=sides.flatMap(side=>roster.sides[side].units.map(unit=>({...unit,key:side+unit.slot})));
    if(data.expected!==expected.length||!Array.isArray(data.placements)||data.placements.length>expected.length)return null;
    const keys=new Set(), occupied=new Set();
    const placements=data.placements.map(row=>{
      const match=expected.find(unit=>unit.key===row?.key&&unit.id===row.id);
      const tile=row?.x+','+row?.y;
      if(!match||keys.has(row.key)||occupied.has(tile)||!Number.isInteger(row.x)||!Number.isInteger(row.y)||
        row.x<1||row.y<1||!Number.isFinite(row.z))throw Error('Invalid start');
      keys.add(row.key);occupied.add(tile);
      return {key:row.key,id:match.id,name:match.name,x:row.x,y:row.y,z:row.z,row:row.y,column:row.x};
    });
    return {map,expected:expected.length,count:placements.length,placements};
  }catch{return null;}
}
