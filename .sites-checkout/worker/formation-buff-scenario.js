// Local, exact formation scenario namespace. Excludes navigation/inspection
// keys; includes mode and the full resolved roster/loadout. No old slot keys
// are migrated: their originating formation cannot be determined.
function formationBuffScope(search){
  const params=new URLSearchParams(search);
  for(const key of ['view','inspect','style','battle','trial-field'])params.delete(key);
  if(!params.has('mode'))params.set('mode','4');
  params.sort();
  return params.toString();
}
function formationBuffStorageKey(search,slot=''){
  return 'visions-workshop:active-buffs:v2:'+formationBuffScope(search)+'#'+slot;
}
function formationBuffScenarioSnapshot(storage,search,rows){
  try{
    const key=formationBuffStorageKey(search,'forecast');
    if(rows.length)storage.setItem(key,JSON.stringify(rows));else storage.removeItem(key);
  }catch{}
}
function formationBuffReadForecast(storage,search,unit){
  if(!unit||!search)return null;
  try{
    const raw=storage?.getItem(formationBuffStorageKey(search,'forecast'));
    if(!raw||raw.length>100000)return null;
    const data=JSON.parse(raw);
    const matched=Array.isArray(data)&&data.find(row=>row.unit===unit.id&&row.slot===unit.slot);
    if(!matched||!Array.isArray(matched.rows)||!Array.isArray(matched.abilities))return null;
    const rows=matched.rows.slice(0,60).filter(row=>typeof row?.key==='string'&&typeof row.label==='string'&&
      (row.delta===null||Number.isSafeInteger(row.delta)&&Math.abs(row.delta)<=100000))
      .map(({key,label,delta,skills})=>({key,label,delta,...(Array.isArray(skills)?{
        skills:skills.filter(id=>typeof id==='string').slice(0,30)
      }:{})}));
    const effects=Array.isArray(matched.effects)?matched.effects.slice(0,100)
      .filter(row=>typeof row?.label==='string'&&typeof row.source==='string').map(row=>({
        label:row.label.slice(0,240),source:row.source.slice(0,160),scope:typeof row.scope==='string'?row.scope.slice(0,120):'',
        key:typeof row.key==='string'?row.key.slice(0,60):undefined,amount:Number.isFinite(row.amount)?row.amount:undefined,
        unit:row.unit==='%'?'%':'flat',applies:row.applies===true,hypothetical:row.hypothetical===true
      })):undefined;
    return {rows,abilities:matched.abilities.filter(x=>typeof x==='string').slice(0,20),limited:matched.limited===true,
      ...(effects?.length?{effects}:{})};
  }catch{return null;}
}
