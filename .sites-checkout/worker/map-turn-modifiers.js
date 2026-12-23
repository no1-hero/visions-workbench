const definitions={
  ACCURACY:['Accuracy','hit'],AOE_RES:['Area Attack Resistance','aar'],UNIT_RES:['Unit Attack Resistance','uar'],
  DEF:['Defense','def'],SPR:['Spirit','mnd'],DEFENSE_PENETRATION:['Defense Piercing Rate','def-pen'],SPIRIT_PENETRATION:['Spirit Piercing Rate','spr-pen'],
  SLASH_RES:['Slash Resistance','asl'],PIERCE_RES:['Pierce Resistance','api'],STRIKE_RES:['Strike Resistance','abl'],
  MISSILE_RES:['Missile Resistance','ash'],MAGIC_RES:['Magic Resistance','ama'],
  FIRE_RES:['Fire Resistance','efi'],ICE_RES:['Ice Resistance','eic'],WIND_RES:['Wind Resistance','ewi'],EARTH_RES:['Earth Resistance','eea'],
  LIGHTNING_RES:['Lightning Resistance','eth'],WATER_RES:['Water Resistance','ewa'],LIGHT_RES:['Light Resistance','esh'],DARK_RES:['Dark Resistance','eda'],
  PHYSICAL_DR:['Physical Damage Reduction','physical-dr'],MAGIC_DR:['Magic Damage Reduction','magic-dr'],HEAL_POWER:['Healing Power','Healing Power','offense']
};
export const mapScenarioEffects=Object.freeze(Object.entries(definitions).map(([id,[name,key,layer='stats']])=>Object.freeze({id,name,key,layer})));
const lookup=new Map(mapScenarioEffects.map(effect=>[effect.id,effect]));
export function readMapScenarioEffects(rows=[]){
  const values={},unsupported=[];
  for(const row of Array.isArray(rows)?rows:[]){
    const raw=String(row?.description??'').trim();
    if(lookup.has(row?.id)&&/^[+-]\d+$/.test(raw)&&Math.abs(Number(raw))<=300)values[row.id]=(values[row.id]??0)+Number(raw);
    else unsupported.push([row?.name??row?.id,row?.description].filter(Boolean).join(' '));
  }
  return {values,unsupported:[...new Set(unsupported)]};
}
export function normalizeMapScenarioEffects(source){
  const values={};
  for(const [id,value] of Object.entries(source??{}))if(lookup.has(id)&&Number.isInteger(value)&&value>=-300&&value<=300&&value!==0)values[id]=value;
  return values;
}
export function mapScenarioReport(report,values={}){
  if(!report)return report;
  const mapBaseStats=report.mapBaseStats??report.stats??{};
  const mapBaseOffense=report.mapBaseOffense??report.offense??{};
  const stats={...mapBaseStats},offense={...mapBaseOffense};
  for(const [id,value] of Object.entries(normalizeMapScenarioEffects(values))){
    const {key,layer}=lookup.get(id);
    const output=layer==='offense'?offense:stats;
    output[key]=(output[key]??0)+value;
  }
  return {...report,stats,offense,mapBaseStats,mapBaseOffense};
}
export function mapScenarioDescriptions(values){
  return mapScenarioEffects.flatMap(({id,name})=>values?.[id]?[name+' '+(values[id]>0?'+':'')+values[id]]:[]);
}
export function applyMapScenarioEffects(state,values){
  const active=normalizeMapScenarioEffects(values);
  const units=state.units.map(unit=>({...unit,report:mapScenarioReport(unit.report,active)}));
  return {...state,units,rules:{...state.rules,active,areaRes:active.AOE_RES??0,applied:mapScenarioDescriptions(active)}};
}
