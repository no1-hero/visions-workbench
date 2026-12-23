// Presentation only: the simulator owns legality, outcomes, and all state changes.
const fmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const finite=Number.isFinite;
const hpText=n=>finite(n)?fmt.format(n):'—';
const teamLabel=side=>/^(a|p|player)$/i.test(side)?'Player':/^(b|o|opponent)$/i.test(side)?'Opponent':String(side??'Team');
const statusActive=value=>value===true||(finite(value)&&value>0)||
  (value!==null&&typeof value==='object'&&(Object.hasOwn(value,'turns')?finite(value.turns)&&value.turns>0:true));
function defenseLabels(status={}){
  const list=[];
  if(statusActive(status?.barrier)){
    const {hits,reduction}=status.barrier;
    const details=[
      finite(reduction)&&reduction>0&&reduction<=100?fmt.format(reduction)+'% reduction':null,
      Number.isInteger(hits)&&hits>0?hits+' '+(hits===1?'hit':'hits'):null,
    ].filter(Boolean);
    list.push('Barrier'+(details.length?' · '+details.join(' · '):''));
  }
  for(const [key,label] of [['protect','Protect'],['shell','Shell']])if(statusActive(status?.[key]))list.push(label+(finite(status[key]?.rate)?' '+fmt.format(status[key].rate)+'%':''));
  if(statusActive(status?.courage))list.push('Courage');
  if(statusActive(status?.reraise))list.push('Reraise');
  return list;
}
export function mapTurnInsightModel(state={},active=null,targets=[]){
  const units=Array.isArray(state?.units)?state.units:[];
  const activeKey=active?.key??state?.activeKey;
  const byKey=new Map();
  const groups=new Map();
  for(const unit of units){
    const row={
      key:unit.key,name:unit.label||unit.name||'Unit',side:unit.side,slot:unit.slot,
      hp:finite(unit.hp)?unit.hp:null,maxHp:finite(unit.maxHp)&&unit.maxHp>0?unit.maxHp:null,
      active:unit.key===activeKey,defenses:defenseLabels(unit.status)
    };
    byKey.set(row.key,row);
    if(!groups.has(row.side))groups.set(row.side,[]);
    groups.get(row.side).push(row);
  }
  const teams=[...groups].map(([side,members])=>{
    const hpKnown=members.every(u=>u.hp!==null&&u.maxHp!==null);
    return {side,name:teamLabel(side),members,standing:members.every(u=>u.hp!==null)?members.filter(u=>u.hp>0).length:null,
      hp:hpKnown?members.reduce((sum,u)=>sum+u.hp,0):null,maxHp:hpKnown?members.reduce((sum,u)=>sum+u.maxHp,0):null};
  }).sort((a,b)=>Number(b.name==='Player')-Number(a.name==='Player'));
  const forecasts=[];
  for(const preview of Array.isArray(targets)?targets:[]){
    const unit=byKey.get(preview?.key);
    if(!unit)continue;
    const error=typeof preview.forecastError==='string'&&preview.forecastError.trim()?preview.forecastError:null;
    const hit=finite(preview.hitChance)&&preview.hitChance>=0&&preview.hitChance<=100?preview.hitChance:null;
    const guaranteed=hit===100&&preview.requiresOutcome===false;
    const damage=finite(preview.damage)&&preview.damage>=0?preview.damage:null;
    const healed=finite(preview.healed)&&preview.healed>=0?preview.healed:null;
    const after=finite(preview.endingHp)&&preview.endingHp>=0?preview.endingHp:null;
    const lethal=!error&&damage!==null&&after===0&&unit.hp>0;
    const hadSurvival=unit.defenses.some(label=>label==='Courage'||label==='Reraise');
    const resolved=Object.hasOwn(preview,'survival');
    const pendingSurvival=hadSurvival&&!resolved;
    const suffix=guaranteed?'':' if it hits';
    const outcome=error?(hadSurvival?'Survival effect unresolved':'Forecast unavailable'):
      preview.survival==='courage'?'Courage: survives at 1 HP'+suffix:
      preview.survival==='reraise'?'Reraise: returns at '+hpText(after)+' HP'+suffix:
      lethal&&pendingSurvival?'Survival effect unresolved':lethal&&guaranteed?'Modeled KO':
      lethal&&hit===0?'Lethal on hit · 0% estimated':lethal?'KO if it hits':
      after!==null&&damage!==null&&unit.hp>0?'Survives this hit':null;
    forecasts.push({unit,error,hit,guaranteed,damage,criticalDamage:finite(preview.criticalDamage)?preview.criticalDamage:null,criticalEndingHp:finite(preview.criticalEndingHp)?preview.criticalEndingHp:null,healed,after,buffEffects:preview.buffEffects,lethal:lethal&&!pendingSurvival,outcome});
  }
  return {teams,forecasts};
}

export function renderMapTurnInsights(state,active,targets=[],onFocus=null,{showTeams=true,showForecast=true,showTeamUnits=true}={}){
  const model=mapTurnInsightModel(state,active,targets);
  const block=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  const add=(el,...children)=>{el.append(...children.filter(Boolean));return el;};
  const group=block('div',null,'map-turn-insights');
  if(showTeams)group.dataset.mapTurnInsightsTeams='true';
  if(showForecast)group.dataset.mapTurnInsightsForecast='true';
  function meter(value,max,label){
    if(value===null||max===null)return null;
    const bar=block('progress',null,'map-turn-insight-bar');
    bar.max=max;bar.value=Math.min(max,Math.max(0,value));
    bar.setAttribute('aria-label',label+' HP');
    return bar;
  }
  function identity(u){
    const label=u.name+(u.active?' · Active':'');
    const name=block(typeof onFocus==='function'?'button':'strong',label,'map-turn-insight-unit-name');
    name.dataset.mapInsightUnit=u.key;
    if(typeof onFocus==='function'){
      name.type='button';
      name.setAttribute('aria-label','Focus '+u.name+', '+teamLabel(u.side)+(u.slot?' slot '+u.slot:''));
      name.addEventListener('click',()=>onFocus(u.key,name));
    }
    return name;
  }
  function chips(u){
    if(!u.defenses.length)return null;
    return add(block('div',null,'map-turn-insight-chips'),...u.defenses.map(v=>block('span',v,'map-turn-insight-chip')));
  }
  if(showTeams&&model.teams.length){
    const teams=add(block('section',null,'map-turn-insight-overview'),block('h4','Team health'));
    const grid=block('div',null,'map-turn-insight-grid');
    for(const team of model.teams){
      const teamBox=add(block('section',null,'map-turn-insight-team'),
        block('h5',team.name+(team.standing!==null?' · '+team.standing+'/'+team.members.length+' standing':'')),
        team.hp!==null?block('small',hpText(team.hp)+' / '+hpText(team.maxHp)+' HP'):null,
        meter(team.hp,team.maxHp,team.name+' team'));
      teamBox.dataset.mapInsightSide=team.side;
      if(showTeamUnits){
        const list=block('ul',null,'map-turn-insight-list');
        for(const u of team.members)list.append(add(block('li',null,'map-turn-insight-roster-unit'),identity(u),
          block('small',u.hp===0?'KO':hpText(u.hp)+(u.maxHp!==null?' / '+hpText(u.maxHp):'')+' HP'),chips(u)));
        teamBox.append(list);
      }
      grid.append(teamBox);
    }
    teams.append(grid);group.append(teams);
  }
  if(showForecast&&model.forecasts.length){
    const section=add(block('section',null,'map-turn-insight-forecasts'),block('h4','Battle forecast'));
    if(active){
      const resources=[['HP',active.hp],['AP',active.ap],['TP',active.tp]]
        .filter(([,v])=>finite(v)).map(([name,v])=>name+' '+hpText(v));
      section.append(block('p','Active unit: '+(active.label||active.name||'Unit')+
        (resources.length?' · '+resources.join(' · '):''),'map-turn-insight-source'));
    }
    const targetList=block('ul',null,'map-turn-insight-list');
    for(const f of model.forecasts){
      const u=f.unit;
      const box=add(block('li',null,'map-turn-insight-target'),identity(u),chips(u));
      if(f.outcome)box.append(block('strong',f.outcome,'map-turn-insight-result'));
      const values=[];
      if(!f.error&&f.damage!==null)values.push(hpText(f.damage)+' damage on hit');
      if(!f.error&&f.healed!==null)values.push(hpText(f.healed)+' HP restored');
      if(f.guaranteed)values.push('Guaranteed Hit');
      else if(f.hit!==null)values.push(hpText(f.hit)+'% estimated hit');
      else if(f.damage!==null||f.error)values.push('Hit chance unknown');
      if(f.criticalDamage!==null)values.push('Critical '+hpText(f.criticalDamage)+(f.criticalEndingHp===0&&!f.lethal?' · KO on crit':''));
      if(values.length)box.append(block('span',values.join(' · '),'map-turn-insight-metrics'));
      if(Array.isArray(f.buffEffects)){
        if(f.buffEffects.length)box.append(add(block('div',null,'map-turn-projected-buffs'),
          ...f.buffEffects.map(text=>block('span',text,'map-turn-projected-buff'))));
        else box.append(block('small','No new buff at current stats.','map-turn-insight-caveat'));
      }
      if(!f.error&&f.after!==null&&u.hp!==null){
        box.append(block('small',(f.healed!==null?'HP after healing: ':'HP on hit: ')+hpText(u.hp)+' → '+hpText(f.after)),meter(f.after,u.maxHp,u.name+' projected HP'));
      }
      if(f.error)box.append(block('small',f.error,'map-turn-alert'));
      targetList.append(box);
    }
    section.append(targetList);
    if(model.forecasts.some(f=>f.damage!==null||f.error))section.append(block('small','Preview only. Critical hits, reactions and follow-ups are not included.','map-turn-insight-caveat'));
    group.append(section);
  }
  return group;
}
