import {canonicalMapTerrain} from './map-terrain-projection.v2.js';
import {readMatchupMapHandoff,clearMatchupMapHandoff,readMatchupScenario,writeMatchupScenario,writeMatchupScenarioStarts} from './matchup-map-handoff.v1.js';

const sideTypes={a:'P',b:'E'};
export function mapUnitFirstName(name){
  const clean=String(name??'').trim().replace(/^Dark\s+(?=Fina(?:\b|$))/i,'').replace(/^(?:(?:Little|Young|King|Queen|Prince|Princess|Lord|Lady|Sir|Dame|The)\s+(?=\p{L}))+/iu,'');
  return clean.match(/^[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/u)?.[0]||'Unit';
}
export function mapPlacementTarget(key,starts,places,available,tileFor=spawn=>spawn){
  const allowed=available[key?.[0]]??[];
  const occupied=new Set(Object.entries(places).filter(([owner])=>owner!==key).map(([,spawn])=>tileFor(spawn)));
  return starts.find(spawn=>allowed.includes(spawn)&&!occupied.has(tileFor(spawn)))??null;
}
export function cleanMapPlacements(saved,roster,available,tileFor){
  const output={};
  for(const side of ['a','b'])for(const unit of roster.sides[side].units){
    const key=side+unit.slot, spawn=saved?.[key];
    if(typeof spawn==='string'&&mapPlacementTarget(key,[spawn],output,available,tileFor))output[key]=spawn;
  }
  return output;
}
function attachMapPlacements(container,storage){
  const roster=readMatchupMapHandoff(storage);
  if(!roster)return;
  const map=container.dataset.friendMapPlacement;
  const exact=new URLSearchParams(location.search).get('from')==='map-scenario';
  if(exact&&!readMatchupScenario(storage,map)){
    const previous=readMatchupScenario(storage);
    if(!previous||previous.mode!==roster.mode||!previous.pair.every((row,i)=>row.name===roster.sides[i?'b':'a'].name)||
      !writeMatchupScenario(storage,{...previous,map}))return;
  }
  const terrainRoot=document.querySelector('[data-friend-map-terrain-model]');
  if(!terrainRoot)return;
  const {spawns:bySpawn,coords}=canonicalMapTerrain(JSON.parse(terrainRoot.dataset.friendMapTerrainModel));
  const tiles=new Map();
  for(const [label,cell] of bySpawn){
    const starts=tiles.get(cell)??[];starts.push(label);tiles.set(cell,starts);
  }
  const cellForTerrain=tile=>tile&&coords.get(tile.dataset.terrainTile);
  const terrainTiles=()=>[...terrainRoot.querySelectorAll('[data-terrain-tile]')];
  const tileFor=spawn=>bySpawn.get(spawn)??spawn;
  const available=Object.fromEntries(Object.entries(sideTypes).map(([side,prefix])=>[side,
    [...bySpawn.keys()].filter(label=>label.startsWith(prefix)).sort((a,b)=>Number(a.slice(1))-Number(b.slice(1)))
  ]));
  const storageKey='visions-workshop:map-placements:v1';
  const scenario=readMatchupScenario(storage,map);
  const signature=JSON.stringify(scenario?[scenario.mode,...scenario.pair.map(row=>row.search)]:['a','b'].map(side=>roster.sides[side].units.map(u=>[u.slot,u.id])));
  let store={};
  try{
    const raw=storage.getItem(storageKey);
    if(raw&&raw.length<20000){
      const parsed=JSON.parse(raw);
      if(parsed?.signature===signature&&parsed.maps&&typeof parsed.maps==='object')store=parsed.maps;
    }
  }catch{}
  let placements=cleanMapPlacements(store[map],roster,available,tileFor);
  const create=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  const selects=new Map(), annotations=new Map(), counts=new Map();
  for(const side of ['a','b'])for(const unit of roster.sides[side].units){
    const first=mapUnitFirstName(unit.name);
    counts.set(first,(counts.get(first)||0)+1);
    annotations.set(side+unit.slot,{...unit,first,side});
  }
  let selectedKey=null,pointer=null;
  const primaryFeedback=document.querySelector('[data-map-placement-feedback]');
  const feedback=primaryFeedback??create('p',null,'friend-map-placement-feedback');
  const trays=new Map(['a','b'].map(side=>[side,document.querySelector('[data-friend-map-side-tray="'+side+'"]')]).filter(([,tray])=>tray));
  feedback.hidden=false;
  feedback.setAttribute('role','status');
  const targetFor=(cell,key=selectedKey)=>key&&tiles.has(cell)?mapPlacementTarget(key,tiles.get(cell),placements,available,tileFor):null;
  const updateHighlights=()=>{
    for(const tile of terrainTiles()){
      tile.classList.toggle('friend-map-can-drop',Boolean(targetFor(cellForTerrain(tile))));
      tile.classList.remove('friend-map-drop-hover');
    }
    for(const badge of [container,...trays.values(),terrainRoot].filter(Boolean).flatMap(root=>[...root.querySelectorAll('.friend-map-draggable')])){
      badge.setAttribute('aria-pressed',String(badge.dataset.placementUnit===selectedKey));
      if(badge.classList.contains?.('friend-map-tray-unit'))badge.classList.toggle('is-placed',Boolean(placements[badge.dataset.placementUnit]));
    }
  };
  const idleMessage='Drag a portrait to a highlighted start, or select the portrait and then tap a start. You can also use its menu.';
  const selectUnit=key=>{
    selectedKey=annotations.has(key)?key:null;
    updateHighlights();
    feedback.textContent=selectedKey?annotations.get(selectedKey).first+' selected. Choose a highlighted start.':idleMessage;
  };
  const hoverDrop=cell=>{
    for(const tile of terrainTiles())tile.classList.toggle('friend-map-drop-hover',cellForTerrain(tile)===cell&&Boolean(targetFor(cell)));
  };
  const tileAt=element=>cellForTerrain(element?.closest?.('[data-terrain-tile]'));
  const cellAt=event=>tileAt(document.elementFromPoint(event.clientX,event.clientY));
  function setPlacement(key,spawn){
    if(!annotations.has(key)||spawn&&!mapPlacementTarget(key,[spawn],placements,available,tileFor))return false;
    placements=cleanMapPlacements({...placements,[key]:spawn},roster,available,tileFor);
    store=Object.fromEntries([...Object.entries(store).filter(([id])=>id!==map).slice(-49),[map,placements]]);
    try{storage.setItem(storageKey,JSON.stringify({signature,maps:store}));}catch{}
    selectedKey=null;
    sync();
    const point=spawn&&bySpawn.get(spawn);
    feedback.textContent=annotations.get(key).first+(point?.y?' placed at row '+point.y+', column '+point.x+'.':spawn?' placed.':' unassigned.');
    return true;
  }
  const placeAt=cell=>{
    const key=selectedKey,spawn=targetFor(cell);
    if(spawn)return setPlacement(key,spawn);
    if(key){
      hoverDrop(null);
      feedback.textContent='That tile cannot accept '+annotations.get(key).first+'. Choose a highlighted start.';
    }
    return false;
  };
  terrainRoot?.addEventListener('click',event=>placeAt(tileAt(event.target)));
  function bindBadge(badge,unit){
    if(badge.dataset.mapPlacementBound)return badge;
    badge.dataset.mapPlacementBound='true';
    const key=unit.side+unit.slot;
    badge.dataset.placementUnit=key;
    badge.classList.add('friend-map-draggable');
    badge.title=unit.name;
    badge.setAttribute('aria-label','Place '+unit.name+' ('+(unit.side==='a'?'player':'opponent')+', slot '+unit.slot+')');
    badge.setAttribute('aria-pressed','false');
    let suppressClick=false;
    badge.addEventListener('click',event=>{
      event.stopPropagation();
      if(suppressClick&&event.detail!==0){suppressClick=false;return;}
      selectUnit(selectedKey===key?null:key);
    });
    badge.addEventListener('keydown',event=>{
      if(event.key==='Escape')selectUnit(null);
      else if(badge.dataset.terrainPawn&&(event.key==='Enter'||event.key===' ')){
        event.preventDefault();event.stopPropagation();selectUnit(selectedKey===key?null:key);
      }
    });
    badge.addEventListener('dragstart',event=>event.preventDefault());
    badge.addEventListener('pointerdown',event=>{
      if(!event.isPrimary||event.button!==0||pointer)return;
      suppressClick=false;
      pointer={id:event.pointerId,x:event.clientX,y:event.clientY,badge,dragging:false};
      try{badge.setPointerCapture(event.pointerId);}catch{}
    });
    badge.addEventListener('pointermove',event=>{
      if(pointer?.id!==event.pointerId||pointer.badge!==badge)return;
      if(!pointer.dragging&&Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>=6){
        pointer.dragging=true;
        selectUnit(key);
      }
      if(pointer.dragging)hoverDrop(cellAt(event));
    });
    badge.addEventListener('pointerup',event=>{
      if(pointer?.id!==event.pointerId||pointer.badge!==badge)return;
      const dragging=pointer.dragging||Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>=6;
      pointer=null;
      if(dragging){
        selectUnit(key);suppressClick=true;
        event.preventDefault();
        placeAt(cellAt(event));
      }
    });
    const cancel=event=>{
      if(pointer?.id!==event.pointerId||pointer.badge!==badge)return;
      const {dragging}=pointer;
      pointer=null;
      if(dragging)selectUnit(null);
    };
    badge.addEventListener('pointercancel',cancel);
    badge.addEventListener('lostpointercapture',cancel);
    return badge;
  }
  function unitBadge(unit,cls){
    const badge=bindBadge(create('button',null,cls),unit);
    badge.type='button';
    if(unit.portrait){
      const img=create('img',null,'friend-map-unit-portrait');
      img.src=unit.portrait;img.alt='';img.width=28;img.height=28;img.draggable=false;
      img.addEventListener('error',()=>img.remove(),{once:true});
      badge.append(img);
    }
    badge.append(create('span',unit.first));
    if(counts.get(unit.first)>1){
      const slot=create('small',(unit.side==='a'?'A':'B')+unit.slot,'friend-map-unit-slot');
      slot.title='Formation '+slot.textContent[0]+', slot '+unit.slot;
      badge.append(slot);
    }
    return badge;
  }
  const bindTerrainPawns=()=>{
    for(const pawn of terrainRoot?.querySelectorAll('[data-terrain-pawn]')??[]){
      const unit=annotations.get(pawn.dataset.placementUnit);
      if(unit)bindBadge(pawn,unit);
    }
    updateHighlights();
  };
  terrainRoot?.addEventListener('friend-map-terrain-rendered',bindTerrainPawns);
  const publishPlacement=()=>container.dispatchEvent(new CustomEvent('friend-map-placements-change',{bubbles:true,detail:{roster,placements:{...placements}}}));
  document.addEventListener?.('friend-map-terrain-request-state',publishPlacement);
  const sync=()=>{
    for(const [key,select] of selects){
      select.value=placements[key]??'';
      for(const option of select.options)option.disabled=Boolean(option.value&&!mapPlacementTarget(key,[option.value],placements,available,tileFor));
    }
    if(exact)writeMatchupScenarioStarts(storage,map,roster,placements,bySpawn);
    updateHighlights();
    publishPlacement();
  };
  feedback.textContent=idleMessage;
  container.append(create('h3','Matchup starting positions'));
  if(!primaryFeedback)container.append(feedback);
  for(const [side,tray] of trays){
    const rosterSide=roster.sides[side], list=create('div',null,'friend-map-side-portraits');
    for(const unit of rosterSide.units)list.append(unitBadge(annotations.get(side+unit.slot),'friend-map-tray-unit'));
    tray.append(create('h4',side==='a'?'Player':'Opponent'),list);tray.hidden=false;
  }
  const groups=create('div',null,'friend-map-placement-groups');
  for(const side of ['a','b']){
    const team=roster.sides[side], group=create('fieldset');
    group.append(create('legend',team.name+' · '+(side==='a'?'Player':'Opponent')));
    if(!available[side].length)group.append(create('p','No starting tiles are listed for this side of the map.'));
    else for(const unit of team.units){
      const key=side+unit.slot, row=create('div',null,'friend-map-placement-row'), select=create('select');
      select.setAttribute('aria-label',unit.name+' starting position');
      row.append(unitBadge(annotations.get(key),'friend-map-row-unit'));
      select.append(create('option','Unassigned'));
      select.options[0].value='';
      for(const spawn of available[side]){
        const point=bySpawn.get(spawn);
        const opt=create('option',point?'Row '+point.y+', col '+point.x:'Starting tile');
        opt.value=spawn;select.append(opt);
      }
      selects.set(key,select);
      select.addEventListener('change',()=>setPlacement(key,select.value));
      row.append(select);group.append(row);
    }
    groups.append(group);
  }
  container.append(groups);
  const clear=create('button','Clear matchup from map','button client-enamel');
  clear.type='button';
  clear.addEventListener('click',()=>{
    clearMatchupMapHandoff(storage);
    try{storage.removeItem(storageKey);}catch{}
    placements={};selectUnit(null);sync();
    for(const tray of trays.values()){tray.replaceChildren();tray.hidden=true;}
    if(primaryFeedback)primaryFeedback.hidden=true;
    document.removeEventListener?.('friend-map-terrain-request-state',publishPlacement);
    container.replaceChildren();container.hidden=true;
  });
  container.append(clear);
  container.hidden=false;
  sync();
}
const container=typeof document==='undefined'?null:document.querySelector('[data-friend-map-placement]');
if(container){
  try{attachMapPlacements(container,window.sessionStorage);}catch{}
}
