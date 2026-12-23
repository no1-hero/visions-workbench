// Preserve solved combat rows and the exact formation request. An ID here is
// a slot in a particular formation, never a name or bare roster-unit ID.
const damageRecentBuildsKey='visions-workshop:damage-recent-builds:v1';
const damageRecentBuildLimit=10;
const damageRecentRetention=damageRecentBuildLimit+5; // Current Formation can occupy five slots.
const damageRecentEmpty=()=>({version:1,next:1,teams:{},recent:[],pinned:[],clearedSearch:''});
const damageRecentId=(team,slot)=>'recent:'+team+':'+slot;

export function damageRecentQuery(search,mode){
  if(typeof search!=='string'||search.length>16000)return '';
  const query=new URLSearchParams(search);
  if(![1,2,3,4,5].some(slot=>query.get(slot===1?'unit':'p'+slot+'-unit')))return '';
  for(const key of ['inspect','style','view','battle','trial-field'])query.delete(key);
  const chosen=Number(mode??query.get('mode'));
  query.set('mode',String(chosen===1||chosen===2||chosen===3?chosen:4));
  query.sort();
  return '?'+query;
}

export function damageRecentResolve(state,id){
  const match=/^recent:(\d+):([1-5])$/.exec(id??'');
  if(!match)return null;
  const team=state.teams[match[1]],slot=Number(match[2]);
  if(!team||!Array.isArray(team.roster))return null;
  const row=team.roster.find(row=>row?.slot===slot);
  if(!row)return null;
  return {id,team:match[1],row,search:team.search,roster:team.roster,
    label:team.roster.filter(ally=>ally?.slot!==slot).map(ally=>ally.name).filter(Boolean).join(' · '),
    mode:team.mode??Number(new URLSearchParams(team.search).get('mode'))};
}

export function damageRecentList(state,{excludeSearch=null,includeIds=[]}={}){
  const kept=new Set(includeIds);
  return state.recent.flatMap(id=>{
    const source=damageRecentResolve(state,id);
    return source&&(source.search!==excludeSearch||kept.has(id))?[source]:[];
  }).slice(0,damageRecentBuildLimit);
}

export function loadDamageRecentBuilds(storage){
  try{
    const result=JSON.parse(storage?.getItem(damageRecentBuildsKey)||'null');
    if(result?.version!==1||!Number.isInteger(result.next)||result.next<1||
      !result.teams||typeof result.teams!=='object'||!Array.isArray(result.recent))return damageRecentEmpty();
    const recent=[...new Set(result.recent)].slice(0,damageRecentRetention).filter(id=>damageRecentResolve(result,id));
    const pinned=Array.isArray(result.pinned)?[...new Set(result.pinned)].slice(0,7).filter(id=>damageRecentResolve(result,id)):[];
    const teams=Object.fromEntries([...new Set([...recent,...pinned].map(id=>id.split(':')[1]))].map(key=>[key,result.teams[key]]));
    const clearedSearch=damageRecentQuery(result.clearedSearch);
    return {version:1,next:result.next,recent,pinned,clearedSearch,teams};
  }catch{return damageRecentEmpty();}
}

export function saveDamageRecentBuilds(storage,state){
  try{if(!storage)return false;storage.setItem(damageRecentBuildsKey,JSON.stringify(state));return true;}
  catch{return false;}
}

export function clearDamageRecentBuilds(state,search,{pin=[]}={}){
  const pinned=[...new Set(pin)].filter(id=>damageRecentResolve(state,id)).slice(0,2);
  const teams=Object.fromEntries([...new Set(pinned.map(id=>id.split(':')[1]))].map(key=>[key,state.teams[key]]));
  return {...damageRecentEmpty(),next:state.next,pinned,teams,clearedSearch:damageRecentQuery(search)};
}

export function damageRecentArchive(state,search,rows,{mode,pin=[],legacy=false,record=true,preserveExisting=false}={}){
  const query=damageRecentQuery(search,mode);
  const roster=Array.isArray(rows)?rows.filter((row,i)=>row&&typeof row.id==='string'&&Number.isInteger(row.slot)&&
    row.slot>0&&row.slot<=5&&row.stats&&rows.findIndex(other=>other?.slot===row.slot)===i).slice(0,5):[];
  if(!roster.length||!query&&!legacy)return {state,slots:{}};
  let next=state.next;
  // Do not attach a new URL to an old projection when it lacks provenance.
  // Keep its exact numerical rows without promising an inspectable loadout.
  const existing=!preserveExisting&&query&&Object.entries(state.teams).find(([,team])=>team.search===query);
  if(!existing)while(Object.hasOwn(state.teams,next))next++;
  const team=existing?.[0]??String(next++);
  const slots=Object.fromEntries(roster.map(row=>[row.slot,damageRecentId(team,row.slot)]));
  const teams={...state.teams,[team]:{search:query,roster,mode:query?Number(new URLSearchParams(query).get('mode')):mode}};
  const full={...state,teams};
  const added=Object.values(slots),hidden=new Set(state.pinned??[]);
  const ordered=[...new Set([...(record?added:[]),...pin.filter(id=>!hidden.has(id)),...state.recent])].filter(id=>damageRecentResolve(full,id)).slice(0,damageRecentRetention);
  const pinned=[...new Set([...pin,...(record?[]:added)])].filter(id=>!ordered.includes(id)&&damageRecentResolve(full,id)).slice(0,7);
  const retain=new Set([...ordered,...pinned].map(id=>id.split(':')[1]));
  for(const key of Object.keys(teams))if(!retain.has(key))delete teams[key];
  return {state:{version:1,next,teams,recent:ordered,pinned,clearedSearch:record&&query===state.clearedSearch?'':state.clearedSearch??''},slots};
}
