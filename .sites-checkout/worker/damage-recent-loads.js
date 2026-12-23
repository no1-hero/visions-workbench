// Explicit Formation loads cross pages without replacing a calculator scenario.
export const damageRecentLoadsKey='visions-workshop:damage-formation-loads:v1';
export function readDamageFormationLoads(storage){
  try{
    const rows=JSON.parse(storage?.getItem(damageRecentLoadsKey)||'[]');
    return Array.isArray(rows)?rows.filter(row=>typeof row?.id==='string'&&typeof row.search==='string'&&
      row.search.startsWith('?')&&row.search.length<=16000).slice(-10):[];
  }catch{return [];}
}
export function queueDamageFormationLoad(storage,search){
  if(typeof search!=='string'||!search.startsWith('?')||search.length>16000)return false;
  const params=new URLSearchParams(search);
  if(![1,2,3,4,5].some(slot=>params.get(slot===1?'unit':'p'+slot+'-unit')))return false;
  try{
    const id=globalThis.crypto?.randomUUID?.()??Date.now()+':'+Math.random();
    storage.setItem(damageRecentLoadsKey,JSON.stringify([...readDamageFormationLoads(storage).filter(row=>row.search!==search),{id,search}].slice(-10)));
    return true;
  }catch{return false;}
}
export function removeDamageFormationLoad(storage,id){
  if(!id)return false;
  try{
    const rows=readDamageFormationLoads(storage);
    if(!rows.some(row=>row.id===id))return true;
    storage.setItem(damageRecentLoadsKey,JSON.stringify(rows.filter(row=>row.id!==id)));
    return true;
  }catch{return false;}
}
export function clearDamageFormationLoads(storage){
  try{storage.setItem(damageRecentLoadsKey,'[]');return true;}catch{return false;}
}
