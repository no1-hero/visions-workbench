import {projectMapTerrain} from './map-terrain-projection.v3.js';
const NS='http://www.w3.org/2000/svg';
const pointKey=(x,y)=>x+','+y;
const cameraKeys=new Map([
  ['-','left'],['Subtract','left'],['ArrowLeft','left'],['ArrowDown','left'],['a','left'],['s','left'],
  ['+','right'],['=','right'],['Add','right'],['ArrowRight','right'],['ArrowUp','right'],['d','right'],['w','right']
]);
export function mapRotationKey(event){
  if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.isComposing||
    event.target?.closest?.('input, select, textarea, [contenteditable]:not([contenteditable="false"])'))return 0;
  const key=event.key?.length===1?event.key.toLowerCase():event.key;
  const direction=cameraKeys.get(key);
  if(!direction)return 0;
  event.preventDefault();
  return direction==='left'?-1:1;
}
const terrainColor=['#526e7d','#63816b','#968765','#b68b5f','#d3ae68'];
const wallColor={x:['#30444e','#405447','#62533e','#795239','#896a3d'],y:['#3c535d','#4d6550','#766346','#8e6847','#9f7a43']};
const svgNode=(tag,attrs={},text='')=>{
  const el=document.createElementNS(NS,tag);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));
  if(text)el.textContent=text;
  return el;
};
const polygon=(points,cls,fill='none')=>svgNode('polygon',{class:cls,points:points.map(point=>point.join(',')).join(' '),fill});
const portraitURL=value=>typeof value==='string'&&/^\/art\/[a-z0-9_-][a-z0-9_.-]*\.(?:webp|png|jpe?g|avif)$/i.test(value)?value:null;
function terrainPawn(unit,side,start,{headId='friend-map-chibi-head',placement=true,topDown=false}={}){
  const token=svgNode('g',{'data-terrain-pawn':'true','data-placement-unit':side+unit.slot,...(placement?{role:'button',tabindex:0,'aria-label':'Place '+unit.name}:{}),transform:topDown?'translate('+start[0]+' '+(start[1]+9)+') scale(.57)':'translate('+start.join(' ')+')',class:'friend-map-chibi friend-map-chibi-'+side});
  token.append(svgNode('title',{},unit.name),
    svgNode('ellipse',{cx:0,cy:1,rx:10,ry:3.5,class:'friend-map-chibi-shadow'}),
    svgNode('path',{d:'M-6-17Q0-19 6-17L12-4Q8-3 4-5L0-3-4-5Q-8-2-12-4Z',class:'friend-map-chibi-cape'}),
    svgNode('path',{d:'M-5-7H-1L-1-3-2 0H-7L-6-2ZM1-7H5L6-2 7 0H2L1-3Z',class:'friend-map-chibi-boots'}),
    svgNode('path',{d:'M-5-17L0-14 5-17 7-13 5-10 6-6 0-4-6-6-5-10-7-13Z',class:'friend-map-chibi-coat'}),
    svgNode('path',{d:'M-7-16L-11-14-12-11-7-10-5-12-4-15ZM7-16L11-14 12-11 7-10 5-12 4-15Z',class:'friend-map-chibi-plate'}),
    svgNode('path',{d:'M-8-10L-7-7-9-5-11-6-10-10ZM8-10L7-7 9-5 11-6 10-10Z',class:'friend-map-chibi-plate'}),
    svgNode('path',{d:'M-5-15L0-11 5-15M-4-8H4M-5-4H-2M2-4H5',class:'friend-map-chibi-trim'}),
    svgNode('circle',{cx:0,cy:-23,r:11,class:'friend-map-chibi-frame'}));
  const portrait=portraitURL(unit.portrait);
  const initial=String(unit.name??'?').trim().charAt(0).toUpperCase()||'?';
  const fallback=()=>token.append(svgNode('text',{x:0,y:-19,class:'friend-map-chibi-initial'},initial));
  if(portrait){
    const img=svgNode('image',{x:-9.5,y:-32.5,width:19,height:19,href:portrait,'clip-path':'url(#'+headId+')',
      preserveAspectRatio:'xMidYMid slice'});
    img.addEventListener('error',()=>{img.remove();fallback();},{once:true});
    token.append(img);
  }else fallback();
  token.append(svgNode('path',{d:'M-10-18L-7-15-3-14M10-18L7-15 3-14',class:'friend-map-chibi-collar'}));
  return token;
}
function pawnsByTile(model,detail){
  const starts=new Map((model.starts??[]).map(start=>[start.label,pointKey(start.x,start.y)]));
  const pawns=new Map();
  for(const side of ['a','b'])for(const unit of detail?.roster?.sides?.[side]?.units??[]){
    const at=starts.get(detail.placements?.[side+unit.slot]);
    if(at&&!pawns.has(at))pawns.set(at,{unit,side});
  }
  return pawns;
}
export function makeTerrain(model,quarter,detail,{idPrefix='friend-map',pawns=pawnsByTile(model,detail),decorateTile,topDown=false}={}){
  const scene=projectMapTerrain(model,quarter,{topDown});
  if(!scene.cells.length)return null;
  const [x,y,w,h]=scene.bounds;
  const [titleId,descId,hatchId,headId]=['iso-title','iso-desc','terrain-blocked','chibi-head'].map(name=>idPrefix+'-'+name);
  const terrain=svgNode('svg',{class:'friend-map-iso','data-camera-view':topDown?'top-down':'angled',role:'group','aria-labelledby':titleId+' '+descId,
    viewBox:(topDown?[x,y,w,h]:[x,y-25,w,h+25]).join(' ')});
  terrain.append(svgNode('title',{id:titleId},topDown?'Top-down battlefield terrain':'Rotatable battlefield terrain'),
    svgNode('desc',{id:descId},decorateTile?'Select move or target tiles. Portrait tokens show current unit positions.':'Tile colors show elevation and outlines mark starting tiles. Portrait tokens show the current placement.'));
  const defs=svgNode('defs');
  const hatch=svgNode('pattern',{id:hatchId,width:5,height:5,patternUnits:'userSpaceOnUse',patternTransform:'rotate(40)'});
  hatch.append(svgNode('rect',{width:5,height:5,fill:'#363e49'}),svgNode('path',{d:'M0 0V5',stroke:'#ad7e7a','stroke-width':1.7}));
  const circle=svgNode('clipPath',{id:headId});
  circle.append(svgNode('circle',{cx:0,cy:-23,r:9.5}));defs.append(hatch,circle);terrain.append(defs);
  for(const tile of scene.cells){
    const key=pointKey(tile.x,tile.y);
    const sideNames=tile.sides.map(side=>side==='p'?'player start':'opponent start').join(' / ');
    const desc='Column '+tile.x+', row '+tile.y+' · elevation '+tile.z+(tile.blocked?' · blocked':sideNames?' · '+sideNames:'');
    const group=svgNode('g',{'data-terrain-tile':key,class:'friend-map-iso-cell'});
    group.append(svgNode('title',{},desc));
    for(const wall of tile.walls)group.append(polygon(wall.points,'friend-map-iso-wall',wallColor[wall.side][tile.tier]));
    const top=polygon(tile.top,'friend-map-iso-top',tile.blocked?'url(#'+hatchId+')':terrainColor[tile.tier]);group.append(top);
    let pawnNode=null;
    if(!tile.blocked){
      const inset=ratio=>tile.top.map(([px,py])=>[tile.center[0]+(px-tile.center[0])*ratio,tile.center[1]+(py-tile.center[1])*ratio]);
      for(const [i,side] of tile.sides.entries()){
        group.append(polygon(inset(i ? .68 : .94),'friend-map-iso-spawn-'+side+' friend-map-iso-start-outer'));
        group.append(polygon(inset(i ? .54 : .8),'friend-map-iso-spawn-'+side+' friend-map-iso-start-inner'));
      }
      const pawn=pawns.get(key);
      if(pawn){pawnNode=terrainPawn(pawn.unit,pawn.side,tile.center,{headId,placement:!decorateTile,topDown});group.append(pawnNode);}
    }
    decorateTile?.({group,tile,top,pawn:pawnNode,svgNode});
    terrain.append(group);
  }
  return terrain;
}
const panel=typeof document!=='undefined'?document.querySelector('[data-friend-map-terrain-model]'):null;
if(panel){
  try{
    const model=JSON.parse(panel.dataset.friendMapTerrainModel),surface=panel.querySelector('[data-map-terrain-surface]');
    const note=panel.querySelector('[data-map-terrain-angle]'), perspective=panel.querySelector('[data-map-terrain-overhead]');
    let detail=null,quarter=0,topDown=false;
    function draw(){
      const terrain=makeTerrain(model,quarter,detail,{topDown});
      if(!terrain||!surface)return;
      surface.replaceChildren(terrain);
      panel.dataset.mapTerrainQuarter=String(quarter);
      panel.dataset.mapTerrainTopDown=String(topDown);
      perspective?.setAttribute('aria-pressed',String(topDown));
      if(note)note.textContent='View '+(quarter+1)+' of 4';
      panel.dispatchEvent(new CustomEvent('friend-map-terrain-rendered',{bubbles:true,detail:{quarter}}));
    }
    for(const control of panel.querySelectorAll('[data-map-terrain-rotate]'))control.addEventListener('click',()=>{
      quarter=(quarter+Number(control.dataset.mapTerrainRotate)+4)%4;draw();
    });
    perspective?.addEventListener('click',()=>{topDown=!topDown;draw();});
    panel.querySelector('[data-map-terrain-reset]')?.addEventListener('click',()=>{quarter=0;topDown=false;draw();});
    panel.addEventListener('keydown',event=>{
      const delta=mapRotationKey(event);if(!delta)return;
      quarter=(quarter+delta+4)%4;draw();surface?.focus({preventScroll:true});
    });
    document.addEventListener('friend-map-placements-change',event=>{detail=event.detail;draw();});
    draw();
    document.dispatchEvent(new CustomEvent('friend-map-terrain-request-state'));
  }catch{/* The original server-rendered terrain remains visible. */}
}
