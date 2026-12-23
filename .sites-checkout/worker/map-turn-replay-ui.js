import {makeTerrain} from './map-terrain-view.v5.js';
import {parseSandboxReplay,MAX_SANDBOX_REPLAY_BYTES} from './map-turn-replay.v1.js';

const form=document.querySelector('[data-workshop-replay]');
if(form){
  const file=form.querySelector('input[type=file]');
  const status=form.querySelector('[data-replay-status]');
  const output=form.querySelector('[data-replay-output]');
  const title=output.querySelector('h2');
  const board=output.querySelector('[data-replay-board]');
  const stats=output.querySelector('[data-replay-units]');
  const log=output.querySelector('[data-replay-events]');
  const moment=output.querySelector('[data-replay-moment]');
  const position=output.querySelector('input[type=range]');
  const previous=output.querySelector('[data-replay-prev]');
  const next=output.querySelector('[data-replay-next]');
  let replay=null,model=null,index=0,quarter=0,topDown=false,load=0,xOffset=0,yOffset=0;
  const node=(tag,text)=>{
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    return el;
  };
  const say=value=>value==null?'—':String(value);
  const coords=(x,y)=>(x+xOffset)+','+(y+yOffset);
  function draw(){
    const {state,detail}=replay.frames[index];
    title.textContent=replay.mapName||'Saved sandbox replay';
    moment.textContent='Step '+(index+1)+' of '+replay.frames.length+' · Tick '+state.tick+' · '+detail;
    position.value=String(index);
    previous.disabled=index===0;next.disabled=index===replay.frames.length-1;
    const pawns=new Map(state.units.filter(unit=>unit.hp>0).map(unit=>[
      coords(unit.x,unit.y),{unit:{name:unit.label,portrait:unit.portrait,slot:unit.slot},side:unit.side}
    ]));
    const scene=makeTerrain(model,quarter,null,{idPrefix:'workshop-replay-terrain',pawns,topDown,decorateTile:({group,tile})=>{
      const actor=state.units.find(unit=>unit.key===state.activeKey&&unit.hp>0);
      if(actor&&coords(actor.x,actor.y)===tile.x+','+tile.y)group.classList.add('friend-map-preview-target');
    }});
    if(scene)board.replaceChildren(scene);
    stats.replaceChildren();
    for(const [side,label] of [['a','Player'],['b','Opponent']]){
      const group=node('section');group.append(node('h3',label));
      const units=node('ul');
      for(const unit of state.units.filter(unit=>unit.side===side)){
        const entry=node('li'),name=node('strong',unit.label+(unit.key===state.activeKey?' · Acting':'')+(!unit.hp?' · KO':''));
        entry.append(name,node('span','HP '+unit.hp+' / '+unit.maxHp+' · AP '+say(unit.ap)+' · TP '+say(unit.tp)+' · CT '+say(unit.ct)));
        if(unit.effects?.length)entry.append(node('small',unit.effects.join(' · ')));
        units.append(entry);
      }
      group.append(units);stats.append(group);
    }
    log.replaceChildren(...state.log.map(line=>node('li',line)));
    if(!state.log.length)log.append(node('li','No events recorded yet.'));
  }
  const seek=value=>{
    if(!replay)return;
    index=Math.max(0,Math.min(replay.frames.length-1,value));draw();
  };
  position.addEventListener('input',()=>seek(Number(position.value)));
  previous.addEventListener('click',()=>seek(index-1));
  next.addEventListener('click',()=>seek(index+1));
  output.querySelector('[data-replay-left]').addEventListener('click',()=>{quarter--;draw();});
  output.querySelector('[data-replay-right]').addEventListener('click',()=>{quarter++;draw();});
  const overhead=output.querySelector('[data-replay-overhead]');
  overhead.addEventListener('click',()=>{topDown=!topDown;overhead.setAttribute('aria-pressed',String(topDown));draw();});
  file.addEventListener('change',async()=>{
    const picked=file.files?.[0],revision=++load;
    if(!picked)return;
    try{
      if(picked.size>MAX_SANDBOX_REPLAY_BYTES)throw Error('This replay is larger than the viewer allows.');
      const candidate=parseSandboxReplay(await picked.text());
      if(revision!==load)return;
      const minX=Math.min(...candidate.terrain.map(tile=>tile.x)),minY=Math.min(...candidate.terrain.map(tile=>tile.y));
      const maxX=Math.max(...candidate.terrain.map(tile=>tile.x)),maxY=Math.max(...candidate.terrain.map(tile=>tile.y));
      xOffset=1-minX;yOffset=1-minY;
      const width=maxX-minX+1;
      const elevations=Array.from({length:maxY-minY+1},()=>Array(width).fill(null));
      const blockedTiles=[];
      for(const tile of candidate.terrain){
        elevations[tile.y-minY][tile.x-minX]=tile.z;
        if(tile.blocked)blockedTiles.push({x:tile.x+xOffset,y:tile.y+yOffset});
      }
      model={width,elevations,blockedTiles,starts:[]};replay=candidate;quarter=0;topDown=false;overhead.setAttribute('aria-pressed','false');
      position.max=String(candidate.frames.length-1);output.hidden=false;seek(0);
      status.textContent='Replay loaded locally. Choose Previous, Next, or drag the step slider.';
      title.focus();
    }catch(error){
      if(revision!==load)return;
      status.textContent=error?.message||'Could not open the replay.';
    }finally{if(revision===load)file.value='';}
  });
}
