import {mapScenarioDescriptions,mapScenarioReport,readMapScenarioEffects} from './map-turn-modifiers.v1.js';
import {canonicalMapTerrain} from './map-terrain-projection.v3.js';
import {mapTurnReferenceKey,mapTurnFingerprint,mapTurnSourceOk,mapPracticeSourceMatches,normalizeMatchupMapHandoff,readMatchupScenario} from './matchup-map-handoff.v1.js';
import {MAX_SCENARIO_BYTES,parseBattleSetupFile,applyOpeningBenchmark,readOpeningBenchmarks,removeOpeningBenchmark,benchmarkStorageKey} from './map-turn-study.v15.js';
const scenarioTransferKey='visions-workshop:portable-scenario:v1';
const saveKey='visions-workshop:formation-templates:v1';
const sides=['a','b'];
const modeOk=mode=>['1','4'].includes(mode);
const mapBattleModeLabel=mode=>mode==='1'?'Quest':'Guild War / Arena';
export function readMapTurnSources(session,local,roster){
  if(!roster||!modeOk(roster.mode))return null;
  try{
    const raw=session.getItem(mapTurnReferenceKey);
    if(typeof raw!=='string'||raw.length>33000)return null;
    const reference=JSON.parse(raw);
    if(reference?.mode!==roster.mode||!Array.isArray(reference?.pair)||reference.pair.length!==2)return null;
    if(reference.practice===true){
      if(!reference.pair.some(row=>row?.practice===true))return null;
      const rows=sides.map((side,i)=>{
        const row=reference.pair[i], entry=roster.sides[side];
        if(!mapTurnSourceOk(row)||row.name!==entry?.name||mapTurnFingerprint(row.search)!==row.version||
          row.practice===true&&!mapPracticeSourceMatches(row,entry,roster.mode))return null;
        return row;
      });
      return rows.every(Boolean)?rows:null;
    }
    const saves=JSON.parse(local.getItem(saveKey)||'[]');
    if(!Array.isArray(saves))return null;
    const rows=sides.map((side,i)=>{
      const ref=reference.pair[i];
      return ref?.name===roster.sides[side]?.name?saves.find(row=>mapTurnSourceOk(row)&&row.name===ref.name&&mapTurnFingerprint(row.search)===ref.version):null;
    });
    return rows.every(Boolean)?rows:null;
  }catch{return null;}
}
export function buildMapTurnInput({roster,placements,terrain,spawns,reports,mapRules,mapEffectCatalog=[]}){
  const cells=new Map(terrain.map(tile=>[tile.x+','+tile.y,tile]));
  const {values:defaults,unsupported:unmodeled}=readMapScenarioEffects(mapRules?.modifiers);
  const applied=mapScenarioDescriptions(defaults),areaRes=defaults.AOE_RES??0;
  if(mapRules?.other?.length)unmodeled.push(...mapRules.other);
  if(mapRules?.victory?.some(x=>x!=='All enemies annihilated')||mapRules?.defeat?.some(x=>x!=='All allies annihilated'))
    unmodeled.push('Alternate victory or defeat conditions');
  const occupied=new Set();
  const units=sides.flatMap((side,i)=>roster.sides[side].units.map(unit=>{
    const key=side+unit.slot, spawn=placements[key], start=spawns.get(spawn), xy=start&&start.x+','+start.y;
    const report=reports[i]?.attackers?.find(x=>x.slot===unit.slot&&x.id===unit.id);
    const stats=report?.stats, startAp=report?.battle?.initialAp;
    if(!start||!cells.has(xy)||cells.get(xy).blocked||occupied.has(xy)||!(side==='a'?/^P\d+$/:/^E\d+$/).test(spawn))
      throw Error('Place each unit on its own legal starting tile.');
    if(!report||report.approximateLoadout)throw Error('A formation changed or has invalid gear. Reopen the saved teams in Matchup Lab.');
    if(!stats||!['hp','ap','mp','spd','mov','jmp'].every(key=>Number.isFinite(stats[key]))||!Number.isFinite(startAp))
      throw Error('Starting HP, AP, TP, AGI, Move or Jump is not available for '+firstName(unit.name)+'.');
    occupied.add(xy);
    return {...unit,key,side,label:firstName(unit.name),name:firstName(unit.name),x:start.x,y:start.y,
      ...(report.battle?.startsFloating?{status:{floatInnate:true}}:{}),
      move:stats.mov,jump:stats.jmp,agi:stats.spd,hp:stats.hp,maxHp:stats.hp,ap:startAp,maxAp:stats.ap,tp:stats.mp,maxTp:stats.mp,
      report:mapScenarioReport({...report,name:firstName(unit.name),moves:report.mapMoves??report.moves??[]}, defaults)
    };
  }));
  if(reports.some(x=>x.unresolvedSlots?.length))throw Error('Resolve every occupied saved-formation slot before simulating.');
  const forecastOmissions=[...new Set(units.flatMap(unit=>unit.report.forecastOmissions??[]))];
  return {units,terrain,modeLabel:mapBattleModeLabel(roster.mode),forecastOmissions,
    rules:{areaRes,applied,defaults,active:defaults,catalog:mapEffectCatalog,hasUnmodeled:unmodeled.length>0,unmodeled:[...new Set(unmodeled)]}};
}
const firstName=name=>String(name??'').trim().replace(/^Dark\s+(?=Fina(?:\b|$))/i,'').replace(/^(?:(?:Little|Young|King|Queen|Prince|Princess|Lord|Lady|Sir|Dame|The)\s+(?=\p{L}))+/iu,'')
  .match(/^[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/u)?.[0]||'Unit';
export function mapTurnReadiness(detail,hasSources,busy=false){
  if(!detail?.roster)return {ready:false,showButton:false,showLink:true,
    message:'Open two saved formations in Matchup Lab, then choose Open in Map Browser.'};
  const keys=sides.flatMap(side=>detail.roster.sides[side].units.map(unit=>side+unit.slot));
  const placed=keys.filter(key=>detail.placements?.[key]).length;
  const complete=keys.length>0&&placed===keys.length;
  return {ready:complete&&hasSources&&!busy,showButton:true,showLink:!hasSources,
    message:busy?'Loading the exact saved formations…':!hasSources
      ?'Reconnect both saved teams in Matchup Lab. Your placements stay here for the same teams.'
      :complete?`All ${keys.length} units placed. Choose Simulate turns to start.`
      :`${placed}/${keys.length} units placed. Drag the remaining portraits onto their starting tiles.`};
}
function wireLauncher(){
  const panel=document.querySelector('[data-map-turn-panel]'),launch=document.querySelector('[data-map-turn-launch]'),work=document.querySelector('.friend-map-workspace');
  if(!panel||!launch||!work)return;
  const button=launch.querySelector('[data-map-turn-start]'),hint=launch.querySelector('[role=status]');
  const modeLine=launch.querySelector('[data-map-turn-mode]');
  const link=launch.querySelector('a');
  const benchmarks=launch.querySelector('[data-map-benchmarks]'),benchmarkList=benchmarks?.querySelector('[data-map-benchmark-list]');
  const localBenchmarks=()=>{try{return localStorage;}catch{return null;}};
  let current=null,busy=false;
  const benchmarkButton=(label,fn)=>{
    const b=document.createElement('button');b.type='button';b.className='button client-enamel';b.textContent=label;
    b.addEventListener('click',fn);return b;
  };
  function refreshBenchmarks(){
    if(!benchmarks||!benchmarkList)return;
    const saved=readOpeningBenchmarks(localBenchmarks());
    benchmarks.hidden=!saved.length;
    benchmarkList.replaceChildren(...saved.map(item=>{
      const row=document.createElement('div');row.className='map-turn-study-buttons';
      const open=benchmarkButton(item.name,()=>start(()=>importScenario(JSON.stringify(item))));
      open.disabled=busy||item.release!==panel.dataset.mapRelease;
      const version=document.createElement('small');version.textContent='v'+item.release+(item.release!==panel.dataset.mapRelease?' · Different rules version':'');
      const remove=benchmarkButton('Remove',()=>{
        row.replaceChildren('Remove '+item.name+' from this browser?',
          benchmarkButton('Cancel',refreshBenchmarks),benchmarkButton('Remove benchmark',()=>{
            try{removeOpeningBenchmark(localBenchmarks(),item.name);refreshBenchmarks();}
            catch(e){hint.textContent=e?.message||'Could not remove this benchmark.';}
          }));
      });remove.setAttribute('aria-label','Remove '+item.name);
      row.append(open,version,remove);return row;
    }));
  }
  const sourcesFor=detail=>{
    if(!detail?.roster)return null;
    if(new URLSearchParams(location.search).get('from')==='map-scenario'){
      const exact=readMatchupScenario(sessionStorage,panel.dataset.mapKey);
      return exact?.mode===detail.roster.mode&&exact.pair.every((row,i)=>{
        const side=detail.roster.sides[sides[i]];
        return row.name===side?.name&&(!row.practice||mapPracticeSourceMatches(row,side,exact.mode));
      })?exact.pair:null;
    }
    return readMapTurnSources(sessionStorage,localStorage,detail.roster);
  };
  const sync=()=>{
    const state=mapTurnReadiness(current,Boolean(sourcesFor(current)),busy);
    button.hidden=!state.showButton;
    button.disabled=!state.ready;
    hint.textContent=state.message;
    if(modeLine){
      modeLine.hidden=!current?.roster;
      modeLine.textContent=current?.roster?'Battle mode · '+mapBattleModeLabel(current.roster.mode):'';
    }
    link.hidden=!state.showLink&&new URLSearchParams(location.search).get('from')!=='map-scenario';
    refreshBenchmarks();return state;
  };
  document.addEventListener('friend-map-placements-change',event=>{
    current=event.detail?.roster?event.detail:null;
    if(!panel.hidden){panel.hidden=true;work.hidden=false;panel.replaceChildren();}
    sync();
  });
  window.addEventListener('storage',event=>{if(!event.key||event.key===saveKey||event.key===benchmarkStorageKey)sync();});
  window.addEventListener('pageshow',sync);
  sync();
  async function open(snapshot,selectors,{study:portableScenario=null,benchmark=null}={}){
    const [{mountMapTurnSimulator},reports]=await Promise.all([import('./map-turn-ui.v90.js?forecast-context=2'),Promise.all(selectors.map(selector=>{
      const params=new URLSearchParams(selector);
      params.set('mode',snapshot.roster.mode);params.set('view','damage-inputs');params.set('battle','map');params.set('coverage','gaps');params.delete('style');
      return fetch('/party-formation?'+params).then(response=>{
        if(!response.ok)throw Error('The formation stats could not be loaded.');
        return response.json();
      });
    }))]);
    if(!portableScenario&&!benchmark&&snapshot!==current)return;
    const camera=work.querySelector('[data-friend-map-terrain-model]')?.dataset;
    const model=camera?.friendMapTerrainModel;
    if(!model)throw Error('Terrain data is unavailable for this map.');
    const terrainModel=JSON.parse(model),{terrain,spawns}=canonicalMapTerrain(terrainModel);
    const terrainQuarter=Number(camera?.mapTerrainQuarter)||0;
    const config=buildMapTurnInput({...snapshot,terrain,spawns,reports,mapRules:JSON.parse(panel.dataset.mapRules||'{}'),mapEffectCatalog:JSON.parse(panel.dataset.mapEffectCatalog||'[]')});
    const source={mapKey:panel.dataset.mapKey,roster:snapshot.roster,placements:snapshot.placements,selectors};
    const baseline={...config,mapName:panel.dataset.mapName};
    const definition=benchmark??portableScenario?.source?.benchmark;
    const active=definition?applyOpeningBenchmark(baseline,definition):baseline;
    const benchmarkOptions=definition?{name:definition.name,identity:definition.identity,settings:definition.settings,overrides:definition.overrides}:null;
    mountMapTurnSimulator(panel,{...active,terrainModel,terrainQuarter,baseline,benchmarkOptions,
      terrainTopDown:camera?.mapTerrainTopDown==='true',scenarioRelease:panel.dataset.mapRelease,scenarioSource:source,portableScenario,onBenchmarkSaved:refreshBenchmarks,onBack:()=>{
        panel.hidden=true;panel.replaceChildren();work.hidden=false;(portableScenario||benchmark?launch.querySelector('[data-map-scenario-open]'):button)?.focus();
      }});
    work.hidden=true;panel.hidden=false;panel.focus();panel.scrollIntoView({block:'start'});
  }
  async function start(run){
    if(busy)return;
    busy=true;sync();
    try{await run();busy=false;sync();}
    catch(error){
      work.hidden=false;panel.hidden=true;panel.replaceChildren();
      busy=false;sync();hint.textContent=error?.message||'Unable to start this simulation.';link.hidden=false;
    }
  }
  button.addEventListener('click',()=>{
    if(!sync().ready)return;
    const snapshot=current;
    start(async()=>{
      const sources=sourcesFor(snapshot);
      if(!sources)throw Error('Reopen both saved teams in Matchup Lab to connect their full builds. The placements are unchanged.');
      await open(snapshot,sources.map(source=>source.search));
    });
  });
  const file=launch.querySelector('[data-map-scenario-file]');
  launch.querySelector('[data-map-scenario-open]')?.addEventListener('click',()=>file?.click());
  async function importScenario(raw,allowMapChange=true){
    const file=parseBattleSetupFile(raw,panel.dataset.mapRelease);
    const value=file.benchmark??file.study;
    if(value.source.mapKey!==panel.dataset.mapKey){
      if(!allowMapChange)throw Error('The exact map variant in this scenario is unavailable.');
      try{sessionStorage.setItem(scenarioTransferKey,raw);}catch{throw Error('Open the saved map variant first, then import this file there.');}
      location.assign('/map-browser?'+new URLSearchParams({map:value.source.mapKey})+'#friend-map-board');return;
    }
    const roster=normalizeMatchupMapHandoff(value.source.roster);
    if(!roster)throw Error('This scenario has invalid formation slots.');
    await open({roster,placements:value.source.placements},value.source.selectors,file);
  }
  file?.addEventListener('change',()=>{
    const chosen=file.files?.[0];file.value='';
    if(!chosen)return;
    return start(async()=>{
      if(chosen.size>MAX_SCENARIO_BYTES)throw Error('Choose a scenario JSON file under 512 KiB.');
      await importScenario(await chosen.text());
    });
  });
  try{
    const pending=sessionStorage.getItem(scenarioTransferKey);
    if(pending){sessionStorage.removeItem(scenarioTransferKey);start(()=>importScenario(pending,false));}
  }catch{}

}
if(typeof document!=='undefined')wireLauncher();
