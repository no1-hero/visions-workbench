import assert from 'node:assert/strict';
import {projectMapTerrain} from '../worker/map-terrain-projection.js';
const map={
  elevations:[[2,0,null],[1,4,3]],width:3,
  blockedTiles:[{x:2,y:2}],starts:[{x:1,y:1,label:'P1'},{x:3,y:2,label:'E1'},
    {x:3,y:2,label:'P2'},{x:3,y:1,label:'P3'},{x:1,y:1,label:'other'}]
};
const first=projectMapTerrain(map);
const canonical=({cells})=>cells.map(({x,y,z,blocked,starts,sides,tier})=>({x,y,z,blocked,starts,sides,tier}))
  .sort((a,b)=>a.y-b.y||a.x-b.x);
const views=Array.from({length:4},(_,q)=>projectMapTerrain(map,q));
assert.equal(new Set(views.map(view=>JSON.stringify(view.cells.map(cell=>cell.center)))).size,4);
assert.deepEqual(first.cells[0].top,[[0,-26.77],[22,-14.77],[0,-2.77],[-22,-14.77]]);
assert.deepEqual(first.cells[0].walls.map(wall=>wall.side),['x','y']);
assert.deepEqual(first.cells.find(cell=>cell.z===3).sides,['p','e']);
assert.equal(first.cells.find(cell=>cell.z===4).blocked,true);
assert.equal(first.starts.length,3);
for(const view of views){
  assert.deepEqual(canonical(view),canonical(first));
  assert.deepEqual(view.cells.map(cell=>cell.cameraX+cell.cameraY),view.cells.map(cell=>cell.cameraX+cell.cameraY).sort((a,b)=>a-b));
  const [left,top,width,height]=view.bounds;
  for(const cell of view.cells)for(const [x,y] of [cell.center,...cell.top,...cell.walls.flatMap(w=>w.points)])
    assert.ok(x>=left&&x<=left+width&&y>=top&&y<=top+height);
  // Every visible wall must face a lower neighbor or the map's edge.
  for(const cell of view.cells)for(const wall of cell.walls){
    const neighbor=view.cells.find(other=>other.cameraX===cell.cameraX+(wall.side==='x'?1:0)&&
      other.cameraY===cell.cameraY+(wall.side==='y'?1:0));
    assert.ok(!neighbor||neighbor.z<cell.z);
  }
}
assert.deepEqual(projectMapTerrain(map,4),first);
assert.deepEqual(projectMapTerrain(map,-1),views[3]);
assert.deepEqual(projectMapTerrain({elevations:[[null]],width:1}).cells,[]);
const {readFileSync}=await import('node:fs');
const archive=JSON.parse(readFileSync(new URL('../worker/friend-pvp-maps.json',import.meta.url)));
const terrain=new Map(archive.terrain.map(row=>[row.terrain_id,row]));
for(const grid of archive.grids){
  const map=terrain.get(grid.terrain_id);
  const request={elevations:map.elevations,width:map.width,blockedTiles:map.blocked_tiles,starts:grid.spawn_markers};
  const original=projectMapTerrain(request);
  assert.equal(original.cells.length,map.elevations.flat().filter(Number.isFinite).length,grid.grid_id);
  for(const quarter of [0,1,2,3]){
    assert.deepEqual(canonical(projectMapTerrain(request,quarter)),canonical(original),grid.grid_id);
    const topDown=projectMapTerrain(request,quarter,{topDown:true});
    assert.deepEqual(canonical(topDown),canonical(original),grid.grid_id);
    assert.ok(topDown.cells.every(cell=>cell.walls.length===0&&cell.top[0][1]===cell.top[1][1]&&cell.top[1][0]===cell.top[2][0]));
  }
}
console.log('Terrain rotation preserves canonical coordinates, starts, blockage and heights across four angles for all '+archive.grids.length+' archived grids.');
