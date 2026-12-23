import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync,gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {buildMechanicInventory,compareMechanicInventories,indexSkillExceptions} from './map-action-gap-inventory.mjs';
const started=performance.now();
const args=process.argv.slice(2);
function removeOption(flag){
 const index=args.indexOf(flag);
 if(index<0)return null;
 const value=args[index+1];
 if(!value||value.startsWith('--'))throw Error(flag+' requires a JSON file');
 args.splice(index,2);
 return value;
}
const actionLibraryPath=removeOption('--action-library');
const previous=removeOption('--compare'), skillExcPath=removeOption('--skill-exc'), coveragePageLabel=removeOption('--coverage-page');
const focusArg=removeOption('--focus-units');
const focus=focusArg?[...new Set(focusArg.split(',').map(id=>id.trim()))]:null;
if(focus&&(!focus.length||focus.some(id=>!/^UN_[A-Z0-9_]+$/.test(id))))throw Error('--focus-units requires comma-separated archive unit IDs');
const timings=args.includes('--timings');
if(timings)args.splice(args.indexOf('--timings'),1);
const components=args.includes('--components');
if(components)args.splice(args.indexOf('--components'),1);
const [outPath='/tmp/workshop-action-coverage.json',...equippedPaths]=args;
if(focus&&(!args[0]||previous||coveragePageLabel||actionLibraryPath||equippedPaths.length))
 throw Error('Focused audits require an explicit output path and cannot update full coverage, compare audits, export the action library, or combine equipped inputs.');
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(pathToFileURL(resolve('dist/server/index.js')).href)).default;
const loaded=performance.now();
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=(path,options)=>w.fetch(new Request('https://workshop.test'+path,options),{DB});
const asset=async p=>(await (await get('/'+p)).text());
const calc=data(await asset('damage-calc.map-parity-v4.js'));
const healing=data((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(data(await asset('calculator-inputs.js')))));
const workerBuild=await readFile('worker/build.mjs','utf8');
const publicActions=workerBuild.match(/'\/(map-turn-actions\.v\d+\.js)'/)?.[1];
if(!publicActions)throw Error('Could not resolve the built Turn Simulator action asset');
const {battleActionOptions,previewMapAction,resolveMapAction,prepareMapCast,resolvePendingMapCast,previewPendingMapCast,mapActionEntry}=await import(data((await asset(publicActions)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc)).replace("'./battle-calculators.js'",JSON.stringify(healing))));
const archived=Object.values(JSON.parse(gunzipSync(await readFile('worker/api-data/units.json.gz'))));
const units=focus?archived.filter(unit=>focus.includes(unit.id)):archived;
if(focus&&units.length!==focus.length)throw Error('Unknown focused unit: '+focus.filter(id=>!units.some(u=>u.id===id)).join(', '));
const configs=units.flatMap(unit=>(unit.jobs.length?unit.jobs:[{id:''}]).map(job=>({unit:unit.id,job:job.id})));
const terrain=[];for(let x=-8;x<=8;x++)for(let y=-8;y<=8;y++)terrain.push({x,y,z:0});
const groupedActions=new Map();
const byId=new Map(),componentIndex=new Map(),detail=[],playErrors=new Map(),attackBarriers=new Set(),supportBarriers=new Set(),critChecks=new Map(),multiChecks=new Map(),casterCtChecks=new Map();
const sequenceAuditAim=result=>{
 const stage=result.awaitingSequence;
 return stage?.targets?.[0]?{sequenceTargetKey:stage.targets[0].key}:
   stage?.tiles?.[0]?{sequenceTile:{x:stage.tiles[0].x,y:stage.tiles[0].y}}:null;
};
const dynamic=/^(?:No .* is in range and height\.|No verified clear, level attack lane\.|No eligible target on a verified straight lane\.)$/;
const reasonsForLibrary=(choice,b,move)=>Boolean(choice.unmodeledEffects?.length||move.damageState?.unresolved?.length||
 b?.effectsFullyModeled===false&&['buff','heal','revive'].includes(b.kind)||move.hasEffects&&b?.effectsFullyModeled!==true);
const auditMove=(view,move,choice,state)=>{
 const b=move.battle;
 const obstacle=choice.previewOnly?'Forecast only':choice.disabled&&!dynamic.test(choice.reason)?choice.reason:null;
 const key=move.id;
 if(actionLibraryPath){
  const entry=mapActionEntry(move), {phases}=entry;
  const label=obstacle?'blocked':reasonsForLibrary(choice,b,move)?'partial':'complete';
  const variants=groupedActions.get(key)??new Map();
  const missingByPhase={};
  for(const field of entry.components)
    if(field.coverage!=='modeled') (missingByPhase[field.phase]??=[]).push(field);
  if(label!=='complete'){
    const unresolved=[...(choice.unmodeledEffects??[]),...(move.damageState?.unresolved??[])];
    if(obstacle)unresolved.unshift(obstacle);
    if(unresolved.length)missingByPhase.runtime=[...new Set(unresolved)];
  }
  const value={state:label,phases,missingByPhase};
  const signature=JSON.stringify(value);
  const found=variants.get(signature);
  if(found)found.fixtures++;
  else variants.set(signature,{...value,fixtures:1});
  groupedActions.set(key,variants);
 }
 if(!obstacle&&b?.postHitBarrier)attackBarriers.add(key);
 if(!obstacle&&[...(b?.effectsPlan??[]),...(b?.postEventPlan??[])].some(step=>step.op==='grant-barrier'))supportBarriers.add(key);
 const incompleteSupport=!obstacle&&['buff','heal','revive'].includes(b?.kind)&&b.effectsFullyModeled===false;
 const missingDamageRules=(move.damageState?.unresolved??[]).map(reason=>'Conditional damage not modeled: '+reason);
 const reasons=obstacle?[obstacle]:[...(choice.unmodeledEffects??[]),...missingDamageRules,...(incompleteSupport&&!choice.unmodeledEffects?.length?['Other effects on this support move']:[])];
 if(components&&(obstacle||reasons.length||b?.effectsFullyModeled===false||move.hasEffects&&b?.effectsFullyModeled!==true)){
  const entries=componentIndex.get(key)??new Map();
  for(const part of move.components??[]){
   if(part.coverage==='modeled')continue;
   const componentKey=JSON.stringify(part);
   if(!entries.has(componentKey))entries.set(componentKey,part);
  }
  if(entries.size)componentIndex.set(key,entries);
 }
 const token=JSON.stringify([key,obstacle,move.battle?.kind,choice.targetSide,move.targeting,view.element]);
 const prev=byId.get(key)||{id:key,name:move.name,seen:0,eligible:0,forecastOnly:0,blocked:0,partial:0,reasons:new Map(),blockerReasons:new Map(),partialReasons:new Map(),examples:new Set(),battleKinds:new Set(),tp:0};
 prev.seen++;prev.eligible+=!obstacle;prev.forecastOnly+=choice.previewOnly;prev.blocked+=Boolean(obstacle);prev.partial+=!obstacle&&(incompleteSupport||choice.unmodeledEffects?.length>0||missingDamageRules.length>0||move.hasEffects&&b?.effectsFullyModeled!==true);prev.tp+=b?.tp>0;prev.battleKinds.add(b?.kind??'unclassified');
 for(const reason of reasons){
  prev.reasons.set(reason,(prev.reasons.get(reason)||0)+1);
  const bucket=obstacle?prev.blockerReasons:prev.partialReasons;
  bucket.set(reason,(bucket.get(reason)||0)+1);
 }
 if(prev.examples.size<4)prev.examples.add(view.id);
 byId.set(key,prev);
 // Use the same different paths as the action UI. A charged move is not
 // finished until the reserved action releases; a selectable tile is not a unit.
 if(!obstacle&&choice.multiTargetLimit>1&&!multiChecks.has(token)){
  const targetKeys=choice.targets.filter(t=>t.key.startsWith(choice.targetSide==='ally'?'a':'b')).slice(0,choice.multiTargetLimit).map(t=>t.key);
  if(targetKeys.length>1){
   const shot={moveId:key,targetKeys,hitOutcome:'hit',...(b.manualStatus?{statusOutcomes:Object.fromEntries(state.units.flatMap(u=>[[u.key,'resisted'],...(b.manualAilments??[]).map(a=>[u.key+':'+a.key,'resisted'])]))}:{})};
   const normalizeStatusFixture=unit=>({...unit,report:{...unit.report,stats:{...unit.report.stats,fai:97,
     ...Object.fromEntries((move.statuses??[]).map(row=>[row.key,0]))}}});
   // Instant status commands have no queued release to generate the roll
   // choices. Use the same input normalization and landed checks on both lanes.
   const instantFixture=b.kind==='status'&&b.cast==='instant'
     ?{...state,units:state.units.map(normalizeStatusFixture)}:state;
   const instantPreview=b.kind==='status'&&b.cast==='instant'?previewMapAction(instantFixture,shot):null;
   if(instantPreview)for(const row of instantPreview.targets??[])for(const ailment of row.manualStatuses??[])
     if(ailment.chance>0)shot.statusOutcomes[row.key+':'+ailment.key]='landed';
   let start=resolveMapAction(instantFixture,shot);
   const instantAim=sequenceAuditAim(start);
   if(instantAim)start=resolveMapAction(instantFixture,{...shot,...instantAim});
   const casterPatch=start.changes?.find(row=>row.key===state.activeKey)?.patch;
   const queued=start.cast&&{...state,phase:'cast',units:state.units.map(unit=>{
    const current=unit.key===state.activeKey?{...unit,...casterPatch}:unit;
    // Unequipped archive fixture builds may omit Faith and resistance. This
    // isolated check supplies both so it can exercise actual status mutations.
    return b.kind==='status'?normalizeStatusFixture(current):current;
   })};
   const choices={hitOutcome:'hit',statusOutcomes:shot.statusOutcomes};
   // Unlike damage or healing, a resisted pure status need not return a hit
   // outcome. Verify the locked recipients and an actual state patch for each
   // legal landed roll instead of counting status casts as failed attacks.
   const statusPreview=b.kind==='status'&&queued?previewPendingMapCast(queued,start.cast):instantPreview;
   // Caster-only buff previews are not selected ailment recipients.
   const statusTargets=(statusPreview?.targets??[]).filter(row=>row.manualStatuses?.length);
   if(statusPreview)for(const row of statusTargets)for(const ailment of row.manualStatuses??[])
    if(ailment.chance>0)choices.statusOutcomes[row.key+':'+ailment.key]='landed';
   let replay=queued?resolvePendingMapCast(queued,start.cast,choices):start;
   const chargedAim=queued&&sequenceAuditAim(replay);
   if(chargedAim)replay=resolvePendingMapCast(queued,start.cast,{...choices,...chargedAim});
   const endCaster=replay.changes?.find(row=>row.key===state.activeKey)?.patch;
   const selected=statusPreview?statusTargets.map(row=>row.key):[...new Set((replay.outcomes??[]).filter(row=>row.hit===true||
    choice.targetSide==='ally'&&(Number.isFinite(row.healed)||row.appliedEffects?.length)).map(row=>row.key))];
   const statusApplied=!statusPreview||statusTargets.every(row=>row.manualStatuses?.length&&row.manualStatuses.every(ailment=>ailment.chance===0||
    ailment.chance>0&&replay.changes?.find(change=>change.key===row.key)?.patch.status?.[ailment.key]));
   const pass=replay.used&&!replay.fizzle&&statusApplied&&JSON.stringify(selected)===JSON.stringify(targetKeys)&&
    (casterPatch?.ap??state.units[0].ap)===state.units[0].ap-b.ap&&
    (casterPatch?.tp??state.units[0].tp)===state.units[0].tp-b.tp&&casterPatch?.uses?.[key]===1&&
    (!queued||endCaster?.uses==null&&endCaster?.tp==null&&(endCaster?.ap??casterPatch?.ap??state.units[0].ap)>=(casterPatch?.ap??state.units[0].ap))&&
    !resolveMapAction(state,{...shot,targetKeys:[targetKeys[0],targetKeys[0]]}).used;
   multiChecks.set(token,{id:key,name:move.name,size:targetKeys.length,pass,error:replay.error??null});
  }
 }
 if(!obstacle&&b?.manualCritical&&b.cast==='instant'&&choice.targets.length&&!critChecks.has(token)){
  const targetKey=choice.targets.find(t=>t.key.startsWith('b'))?.key;
  if(targetKey){
   const aimed={moveId:key,targetKey};
   const expected=previewMapAction(state,aimed).targets?.find(t=>t.key===targetKey);
   if(Number.isFinite(expected?.criticalDamage)){
    const exactChoice={...aimed,hitOutcome:'critical',...(b.manualStatus?{statusOutcomes:Object.fromEntries(state.units.flatMap(u=>[[u.key,'resisted'],...(b.manualAilments??[]).map(a=>[u.key+':'+a.key,'resisted'])]))}:{})};
    let result=resolveMapAction(state,exactChoice);
    const next=sequenceAuditAim(result);
    if(next)result=resolveMapAction(state,{...exactChoice,...next});
    const outcome=result.outcomes?.find(row=>row.key===targetKey&&row.hit===true);
    const patch=result.changes?.find(row=>row.key===targetKey)?.patch;
    critChecks.set(token,{id:key,pass:result.used&&outcome?.critical===true&&outcome.damage===expected.criticalDamage&&patch?.hp===expected.criticalEndingHp});
   }
  }
 }
 if(!obstacle&&b?.manualMultiHitCritical&&b.cast==='instant'&&choice.targets.length&&!critChecks.has(token)){
  const targetKey=choice.targets.find(t=>t.key.startsWith('b'))?.key;
  if(targetKey){
   const aimed={moveId:key,targetKey};
   const hitOutcomes=Object.fromEntries(state.units.map(row=>[row.key,row.key===targetKey?'critical:'+move.hits:'hit']));
   const expected=previewMapAction(state,{...aimed,hitOutcomes}).targets?.find(t=>t.key===targetKey);
   if(expected?.criticalHitCount===move.hits){
    const command={...aimed,hitOutcomes};
    let result=resolveMapAction(state,command);
    const next=sequenceAuditAim(result);
    if(next)result=resolveMapAction(state,{...command,...next});
    const outcome=result.outcomes?.find(row=>row.key===targetKey&&row.hit===true);
    const patch=result.changes?.find(row=>row.key===targetKey)?.patch;
    critChecks.set(token,{id:key,case:'last-hit-only',pass:result.used&&outcome?.criticalHits?.length===1&&
      outcome.criticalHits[0]===move.hits&&outcome.damage===expected.damage&&patch?.hp===expected.endingHp});
   }
  }
 }
 const options=choice.targets.length?[{targetKey:choice.targets[0].key}]:
   (choice.aimTiles??[]).slice(0,4).map(tile=>({tile:{x:tile.x,y:tile.y}}));
 if(!obstacle&&options.length&&!playErrors.has(token)){
  try{
   const pending=b.cast==='pending';
   const outcomes=Object.fromEntries(state.units.map(x=>[x.key,'hit']));
   let problem=null,pendingReleased=false,used=false,attempted=false;
   for(const aim of options){
    const action={moveId:key,...aim,hitOutcome:'hit',hitOutcomes:outcomes,
      ...(b.sharedCtRoll?{statusOutcomes:{'shared-ct':'landed'}}:{}),
      ...(b.manualStatus?{statusOutcomes:Object.fromEntries(state.units.flatMap(u=>[[u.key,'resisted'],...(b.manualAilments??[]).map(a=>[u.key+':'+a.key,'resisted'])]))}:{})};
    const preview=previewMapAction(state,action);
    if(!choice.targets.length&&!preview.targets?.length&&!(b.landingSupport?.effectBeforeLanding&&preview.landing))continue;
    attempted=true;
    if(pending){
     const prepared=prepareMapCast(state,action);
     if(!prepared.used){problem=prepared.error;continue;}
     const units=state.units.map(unit=>{
      const change=prepared.changes.find(entry=>entry.key===unit.key);
      return change?{...unit,...change.patch}:unit;
     });
     const releaseState={...state,units,phase:'cast'};
     const impact=previewPendingMapCast(releaseState,prepared.cast);
     const testChoices={hitOutcome:'hit',hitOutcomes:outcomes,statusOutcomes:action.statusOutcomes};
     let result=resolvePendingMapCast(releaseState,prepared.cast,testChoices);
     const child=sequenceAuditAim(result);
     if(child)result=resolvePendingMapCast(releaseState,prepared.cast,{...testChoices,...child});
     used=pendingReleased=Boolean(result.used&&!result.fizzle&&!result.error);
     problem=result.error??impact.error??(result.fizzle?'Cast fizzled in its unchanged opening fixture':null);
    }else{
     let result=resolveMapAction(state,action);
     const child=sequenceAuditAim(result);
     if(child)result=resolveMapAction(state,{...action,...child});
     used=Boolean(result.used);
     problem=result.error??preview.error??null;
     if(used&&b.postHitCasterCt&&result.outcomes?.some(row=>row.hit)){
      const caster=state.units.find(u=>u.key===state.activeKey);
      const ct=result.changes.find(row=>row.key===caster.key)?.patch?.ct;
      if(!casterCtChecks.has(token))casterCtChecks.set(token,{id:key,name:move.name,pass:ct===caster.ct+b.postHitCasterCt.amount});
     }
    }
    if(used)break;
   }
   if(attempted)playErrors.set(token,{id:key,name:move.name,unit:view.id,blocked:!used,problem,pending,pendingReleased});
  }catch(err){playErrors.set(token,{id:key,name:move.name,unit:view.id,blocked:true,problem:String(err),pending:b.cast==='pending'});}
 }
};
const addedConfigs=[];
async function checkReports(response,assertSlots=null,kind='archive'){
 if(!response.ok)throw Error('Workshop loadout endpoint returned '+response.status);
 for(const view of (await response.json()).attackers??[]){
  const declared=assertSlots?.[view.slot-1];
  if(assertSlots&&(!declared||declared.unit!==view.id)){detail.push({row:declared,got:view.id});continue;}
  const make=(key,side,x,y,hp=3500)=>({key,side,x,y,hp,maxHp:3500,ap:200,tp:200,maxAp:200,maxTp:200,ct:100,
    report:{...view,moves:view.mapMoves}});
  const state={activeKey:'a1',phase:'action',units:[make('a1','a',0,0),make('a2','a',0,1),make('a3','a',0,-1,0),
    ...Array.from({length:6},(_,i)=>make('b'+(i+1),'b',i+1,0))],terrain,evocation:{a:100,b:100}};
  const options=battleActionOptions(state);
  for(const choice of options){
    const move=view.mapMoves.find(x=>x.id===choice.id);
    if(move?.battle?.targetMotion){
      // The normal clustered line fixture deliberately has occupied panels.
      // Separately test successful displacement into clear space and exercise
      // collision rejection in the dedicated action tests.
      const min=Math.min(move.targeting.range.radius,Math.max(move.battle.targetMotion.kind==='pull'?3:1,move.targeting.range.minimum??0));
      const clear={...state,units:[state.units[0],make('b1','b',min,0),make('b2','b',0,-min)]};
      const open=battleActionOptions({...clear,units:clear.units.map(unit=>unit.key==='a1'?
        {...unit,report:{...unit.report,moves:[move]}}:unit)})[0];
      auditMove(view,move,open,clear);
    }else if(move)auditMove(view,move,choice,state);
  }
  const checked={unit:view.id,job:declared?.job,moves:options.length};
  if(kind==='archive')detail.push(checked);else addedConfigs.push(checked);
 }
}
let loadoutMs=0,checksMs=0;
for(let k=0;k<configs.length;k+=3){
 const batch=configs.slice(k,k+3),p=new URLSearchParams({mode:'4',view:'damage-inputs',battle:'map',...(components?{coverage:'components'}:{})});
 for(const [i,row] of batch.entries()){const pre=i?'p'+(i+1)+'-':'';p.set(pre+'unit',row.unit);if(row.job)p.set(pre+'subjob',row.job);}
 try{
  const t=performance.now();const response=await get('/party-formation?'+p);const ready=performance.now();
  await checkReports(response,batch);
  if(timings){loadoutMs+=ready-t;checksMs+=performance.now()-ready;}
 }catch(error){detail.push({counter:k,error:String(error)});}
 if(k&&k%90===0)console.log('Loadouts checked:',k,'of',configs.length);
}
for(const path of equippedPaths){
 const imported=await get('/unit-builder/import',{method:'POST',body:await readFile(path,'utf8'),headers:{'content-type':'application/json'}});
 if(!imported.ok)throw Error('Equipped formation audit import failed ('+imported.status+')');
 const wire=await imported.json();
 const url=new URL(wire.path,'https://workshop.test');
 url.searchParams.set('view','damage-inputs');url.searchParams.set('battle','map');if(components)url.searchParams.set('coverage','components');
 await checkReports(await get(url.pathname+url.search),null,'equipped');
}
const actions=[...byId.values()].map(x=>({...x,reasons:Object.fromEntries(x.reasons),blockerReasons:Object.fromEntries(x.blockerReasons),partialReasons:Object.fromEntries(x.partialReasons),examples:[...x.examples],battleKinds:[...x.battleKinds]}));
const results=[...playErrors.values()];
const groups={};for(const a of actions)if(a.blocked)for(const k of Object.keys(a.blockerReasons))(groups[k]??=[]).push(a.id);
const summary={scope:(focus?'Focused only ('+focus.join(', ')+'): selected archived units and their recorded subjobs, default mode 4, unequipped. Not a roster coverage or release result.':'All archived units and their recorded subjobs, default mode 4, unequipped unless optional Workshop exports are supplied.')+' Geometry fixture is not full mechanical parity. Charged smoke reserves costs and checks release in an unchanged geometry fixture; not a CT or live timing check.',units:units.length,configs:configs.length,extraEquippedConfigs:addedConfigs.length,resolved:detail.filter(x=>x.unit).length,runtimeUnits:new Set(detail.flatMap(x=>x.unit?[x.unit]:[])).size,actions:actions.length,atLeastOneEligible:actions.filter(x=>x.eligible).length,alwaysBlocked:actions.filter(x=>!x.eligible).length,partlyModeled:actions.filter(x=>x.partial).length,forecastOnly:actions.filter(x=>x.forecastOnly).length,attackBarrierActions:attackBarriers.size,supportBarrierActions:supportBarriers.size,manualCriticalCases:critChecks.size,manualCriticalPassed:[...critChecks.values()].filter(x=>x.pass).length,multiSelectionCases:multiChecks.size,multiSelectionPassed:[...multiChecks.values()].filter(x=>x.pass).length,casterCtActions:new Set([...casterCtChecks.values()].filter(row=>row.pass).map(row=>row.id)).size,casterCtChecks:casterCtChecks.size,casterCtPassed:[...casterCtChecks.values()].filter(row=>row.pass).length,smokeCases:results.length,smokePassed:results.filter(x=>!x.blocked).length,smokeBlocked:results.filter(x=>x.blocked).length,blockedFamilies:Object.entries(groups).map(([reason,list])=>[reason,new Set(list).size]).sort((a,b)=>b[1]-a[1])};
const archive=async name=>JSON.parse(gunzipSync(await readFile('worker/api-data/'+name+'.json.gz')));
const [abilities,effects,{triggered},conditions,skillExceptions]=await Promise.all([
 ...['abilities','effects','mastery-links'].map(archive),
 readFile('worker/damage-skill-conditions.json','utf8').then(JSON.parse),
 skillExcPath?readFile(skillExcPath,'utf8').then(JSON.parse).then(indexSkillExceptions):null
]);
const conditionSources={runtimeIndex:Object.keys(conditions).length,additionalSkillExc:skillExceptions?Object.keys(skillExceptions).length:null,
 additionalSourceSHA256:skillExceptions?createHash('sha256').update(JSON.stringify(skillExceptions)).digest('hex'):null};
const mechanics=buildMechanicInventory(actions,{abilities,effects,triggered,conditions,skillExceptions},results);
const baseline=previous?JSON.parse(await readFile(previous,'utf8')):null;
if(baseline&&JSON.stringify(baseline.conditionSources)!==JSON.stringify(conditionSources))
 throw Error('Use baseline and current audits with the same condition sources (with or without --skill-exc).');
const mechanicDeltas=baseline?compareMechanicInventories(baseline.mechanics,mechanics):undefined;
const mechanicScope='Runtime fields are observed reasons in Workshop fixtures, not live-game mismatches. Archive fields count distinct actions with structural evidence, not defects; one action can have multiple families. ArchiveBehindBlocker means evidence exists on a blocked action without a matching runtime label. ArchiveOnPartial means evidence exists on a partial action without a matching label. Observed runtime families are first reasons per tested configuration, not independent proof of every underlying blocker.';
if(focus&&summary.resolved!==summary.configs)throw Error('Some focused archive loadouts did not resolve.');
await writeFile(outPath,JSON.stringify({summary,actions,results,detail,addedConfigs,manualCritical:[...critChecks.values()],multiSelection:[...multiChecks.values()],casterCt:[...casterCtChecks.values()],mechanicScope,conditionSources,mechanics,mechanicDeltas,...(components?{unverifiedComponents:Object.fromEntries([...componentIndex].map(([id,parts])=>[id,[...parts.values()]]))}:{})},null,2),focus?{flag:'wx'}:undefined);
if(actionLibraryPath){
 if(groupedActions.size!==actions.length||summary.resolved!==summary.configs)
  throw Error('Incomplete action library; keep the prior export');
 const order={blocked:0,partial:1,complete:2};
 const entries=actions.map(row=>({
  id:row.id,name:row.name,state:!row.eligible?'blocked':row.partial?'partial':'complete',
  variants:[...groupedActions.get(row.id).values()].sort((a,b)=>order[a.state]-order[b.state])
 })).sort((a,b)=>order[a.state]-order[b.state]||a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id,'en'));
 const bytes=Buffer.from(JSON.stringify({schema:1,distinctActions:entries.length,entries}));
 await writeFile(actionLibraryPath,actionLibraryPath.endsWith('.gz')?gzipSync(bytes,{level:9}):bytes);
 console.log('Grouped action library: '+entries.length+' distinct actions, '+entries.reduce((sum,row)=>sum+row.variants.length,0)+' compiled variants.');
}
if(coveragePageLabel)execFileSync('python3',['scripts/update-map-coverage-page.py',outPath,'--source',coveragePageLabel],{stdio:'inherit'});
if(timings)console.error(JSON.stringify({runnerSeconds:Number(((performance.now()-started)/1000).toFixed(2)),
 bundleImportSeconds:Number(((loaded-started)/1000).toFixed(2)),loadoutSeconds:Number((loadoutMs/1000).toFixed(2)),
 smokeAndClassificationSeconds:Number((checksMs/1000).toFixed(2))}));
console.log(JSON.stringify(summary,null,2));
if(focus&&summary.smokeBlocked>0)process.exitCode=1;
