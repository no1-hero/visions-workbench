// A queued cast is an observed simulator event, not a prediction of enemy AI.
// Read the battle engine's current preview; never expand effects into unverified tiles.
const tileKey=({x,y})=>x+','+y;
const position=value=>Number.isInteger(value?.x)&&Number.isInteger(value?.y);
export function mapQueuedThreats(state,preview){
  const units=new Map((state?.units??[]).map(unit=>[unit.key,unit]));
  const terrain=new Set((state?.terrain??[]).filter(tile=>position(tile)&&!tile.blocked&&Number.isFinite(tile.z)).map(tileKey));
  const tiles=new Map(),casts=[],byId=new Map();
  const queue=[...(state?.casting??[])].filter(cast=>Number.isInteger(cast.id)&&Number.isFinite(cast.dueTick))
    .sort((a,b)=>a.dueTick-b.dueTick||a.id-b.id);
  for(const cast of queue){
    const actor=units.get(cast.casterKey);
    if(!actor||actor.hp<=0)continue;
    const action=cast.action??{}, details=preview(state,cast)??{};
    const row={id:cast.id,marker:casts.length+1,name:cast.name||cast.moveId||'Cast',caster:actor.label||actor.name||actor.key,
      kind:details.kind??null,
      dueTick:cast.dueTick,followsUnit:!cast.independentAim&&!cast.areaReleaseAim&&!action.tile&&Boolean(action.targetKey||action.targetKeys?.length),held:details.held===true,
      error:details.fizzle||details.error||null,active:state.phase==='cast'&&state.activeCastId===cast.id};
    casts.push(row);byId.set(row.id,row);
    if(row.error)continue;
    const mark=(tile,role)=>{
      if(!position(tile))return;
      const key=tileKey(tile);
      if(!terrain.has(key))return;
      const marks=tiles.get(key)??new Map();
      const previous=marks.get(row.id);
      if(!previous||role==='center'||role==='affected'&&previous.role==='area')marks.set(row.id,{...row,role});
      tiles.set(key,marks);
    };
    const targetKeys=action.targetKeys??(action.targetKey?[action.targetKey]:[]);
    if(action.tile)mark(action.tile,'center');
    else if(targetKeys.length)for(const key of targetKeys)mark(units.get(key),'center');
    else mark(actor,'center');
    for(const tile of details.footprint??[])mark(tile,'area');
    for(const target of details.targets??[])mark(units.get(target.key)??target,'affected');
  }
  return {casts,byId,tiles:new Map([...tiles].map(([key,marks])=>[key,[...marks.values()]]))};
}
export function queuedCastLabel(row){
  return 'Cast '+row.marker+' · '+row.name+' · Tick '+row.dueTick+(row.followsUnit?' · Follows target':'')+
    (row.error?(row.held?' · Retargeting unverified: ':' · Would fizzle from current positions: ')+row.error:'');
}
