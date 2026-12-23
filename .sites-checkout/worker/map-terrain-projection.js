// View geometry only. Battle coordinates, marker labels and tile heights never rotate.
export function projectMapTerrain({elevations=[],width,blockedTiles=[],starts=[]}={},quarter=0,{topDown=false}={}){
  const angle=Number(quarter);
  const rotation=Number.isFinite(angle)?((Math.trunc(angle)%4)+4)%4:0;
  const rows=Array.isArray(elevations)?elevations:[];
  const height=rows.length;
  const columns=Math.max(0,Number.isFinite(Number(width))?Math.trunc(Number(width)):0,
    ...rows.map(row=>Array.isArray(row)?row.length:0));
  const key=(x,y)=>x+','+y;
  const round=n=>Number(n.toFixed(2))||0;
  // Rotate the center of the original rectangular arena, including blank tiles.
  const rotate=(x,y)=>rotation===1?[height-1-y,x]:rotation===2?[columns-1-x,height-1-y]:
    rotation===3?[y,columns-1-x]:[x,y];
  const tiles=[],heights=new Map();
  let low=Infinity,high=-Infinity;
  for(const [y,row] of rows.entries()){
    if(!Array.isArray(row))continue;
    for(const [x,z] of row.entries()){
      if(!Number.isFinite(z))continue;
      const [cameraX,cameraY]=rotate(x,y);
      const tile={x:x+1,y:y+1,z,cameraX,cameraY};
      heights.set(key(cameraX,cameraY),z);tiles.push(tile);
      low=Math.min(low,z);high=Math.max(high,z);
    }
  }
  if(!tiles.length)return {viewBox:'0 0 0 0',bounds:[0,0,0,0],cells:[],starts:[],width:columns,height,quarter:rotation};
  const base=low-1.15;
  const project=topDown?(x,y)=>[32*x,32*y]:(x,y,z)=>[22*(x-y),12*(x+y)-(z-base)*8.5];
  const blocked=new Set((Array.isArray(blockedTiles)?blockedTiles:[]).filter(Boolean).map(tile=>key(Number(tile.x),Number(tile.y))));
  const markers=new Map();
  for(const start of Array.isArray(starts)?starts:[]){
    const x=Number(start?.x),y=Number(start?.y),label=String(start?.label??'');
    if(!Number.isInteger(x)||!Number.isInteger(y)||!Number.isFinite(rows[y-1]?.[x-1])||!/^[PE][1-9]\d*$/.test(label))continue;
    const at=key(x,y);
    if(!markers.has(at))markers.set(at,[]);
    markers.get(at).push({x,y,label});
  }
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  const extent=points=>{
    for(const [x,y] of points){
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);
      minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    }
    return points.map(point=>point.map(round));
  };
  const cells=tiles.sort((a,b)=>a.cameraX+a.cameraY-b.cameraX-b.cameraY||a.cameraX-b.cameraX)
    .map(tile=>{
      const {x,y,z,cameraX:u,cameraY:v}=tile;
      const east=heights.get(key(u+1,v))??base,south=heights.get(key(u,v+1))??base;
      const a=project(u,v,z),b=project(u+1,v,z),c=project(u+1,v+1,z),d=project(u,v+1,z);
      const walls=[];
      if(!topDown&&east<z)walls.push({side:'x',points:extent([b,c,project(u+1,v+1,east),project(u+1,v,east)])});
      if(!topDown&&south<z)walls.push({side:'y',points:extent([d,c,project(u+1,v+1,south),project(u,v+1,south)])});
      const at=key(x,y),ownStarts=markers.get(at)??[];
      const sides=['p','e'].filter(side=>ownStarts.some(({label})=>label[0]===side.toUpperCase()));
      return {...tile,blocked:blocked.has(at),sides,starts:ownStarts,top:extent([a,b,c,d]),walls,
        center:project(u+.5,v+.5,z).map(round),tier:high>low?Math.round((z-low)*4/(high-low)):0};
    });
  const bounds=[minX-14,minY-14,maxX-minX+28,maxY-minY+28].map(round);
  return {viewBox:bounds.join(' '),bounds,cells,starts:[...markers.values()].flat(),width:columns,height,quarter:rotation};
}

// Canonical records shared by terrain placement and simulator launch.
// Camera rotation never changes these positions or the spawn identifiers.
export function canonicalMapTerrain(model={}){
  const key=(x,y)=>x+','+y;
  const terrain=[],coords=new Map(),spawns=new Map();
  const blocked=new Set((model.blockedTiles??[]).map(tile=>key(Number(tile.x),Number(tile.y))));
  for(const [j,row] of (model.elevations??[]).entries()){
    if(!Array.isArray(row))continue;
    for(const [i,z] of row.entries()){
      if(!Number.isFinite(z))continue;
      const x=i+1,y=j+1,coord=key(x,y),tile={x,y,z,blocked:blocked.has(coord)};
      terrain.push(tile);coords.set(coord,tile);
    }
  }
  for(const start of model.starts??[]){
    const label=String(start?.label??''),tile=coords.get(key(Number(start?.x),Number(start?.y)));
    if(/^[PE][1-9]\d*$/.test(label)&&tile&&!tile.blocked)spawns.set(label,tile);
  }
  return {terrain,coords,spawns};
}
