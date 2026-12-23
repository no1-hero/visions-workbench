import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const {default:worker}=await import(data(await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8')));
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const asset=async name=>{
  const r=await get('/'+name);assert.equal(r.status,200,name);return r.text();
};
const healingURL=data((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(data(await asset('calculator-inputs.js')))));
const handoffURL=data(await asset('matchup-map-handoff.v1.js'));
const handoff=await import(handoffURL);
const terrainModelURL=data(await asset('map-terrain-projection.v3.js'));
const mapModsURL=data(await asset('map-turn-modifiers.v1.js'));
const mapInsightsURL=data(await asset('map-turn-insights.v4.js'));
const studyURL=data(await asset('map-turn-study.v15.js'));
const launcherURL=data((await asset('map-turn-launch.v90.js'))
  .replace("'./map-turn-modifiers.v1.js'",JSON.stringify(mapModsURL))
  .replace("'./map-turn-study.v15.js'",JSON.stringify(studyURL))
  .replace("'./map-turn-ui.v88.js?forecast-context=2'",JSON.stringify(data('export const mountMapTurnSimulator=()=>{};')))
  .replace("'./matchup-map-handoff.v1.js'",JSON.stringify(handoffURL))
  .replace("'./map-terrain-projection.v3.js'",JSON.stringify(terrainModelURL)));
const {buildMapTurnInput,readMapTurnSources,mapTurnReadiness}=await import(launcherURL);
const table=await (await get('/map-browser?map=QE_PVP_FRI_0200')).text();
assert.match(table,/data-map-turn-launch aria-labelledby="map-turn-title"/);
assert.match(table,/Open two saved formations in Matchup Lab/);
assert.match(table,/aria-describedby="map-turn-launch-status" disabled hidden/);
assert.ok(table.includes('data-friend-map-terrain-model='));
assert.doesNotMatch(table,/class="friend-map-grid"/);
assert.match(table,/map-turn-launch\.v90\.js[\s\S]+map-browser-placement\.v7\.js/);
const pair=[{name:'Light',search:'?unit=UN_FF5_P_BATZ'},{name:'Dark',search:'?unit=UN_LW_P_HLNA_03'}];
const saved='visions-workshop:formation-templates:v1';
const store=(rows=[])=>{const m=new Map(rows);return {setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k),removeItem:k=>m.delete(k)};};
const local=store([[saved,JSON.stringify(pair)]]),session=store();
const reports=await Promise.all(pair.map(row=>get('/party-formation'+row.search+'&mode=4&view=damage-inputs&battle=map').then(res=>res.json())));
const [bartz,helena]=reports.map(r=>r.attackers[0]);
for(const u of [bartz,helena]){
  for(const k of ['hp','ap','mp','spd','mov','jmp'])assert.ok(Number.isFinite(u.stats[k]),u.id+' missing '+k);
  assert.ok(u.mapMoves.some(move=>move.battle?.normal&&move.battle.kind==='damage'&&['any','enemy'].includes(move.battle.targetSide)),u.id+' normal attack');
  assert.ok(u.battle.initialAp>=0&&u.battle.initialAp<u.stats.ap,u.id+' uses starting, not maximum AP');
}
assert.equal(bartz.battle.initialApPercent,18);
assert.equal(helena.battle.initialApPercent,75);
assert.ok(handoff.writeMatchupMapHandoff(session,pair,{a:reports[0].attackers,b:reports[1].attackers},'4'));
assert.ok(handoff.writeMapTurnSources(session,pair,'4'));
const roster=handoff.readMatchupMapHandoff(session);
assert.deepEqual(mapTurnReadiness(null,false),{ready:false,showButton:false,showLink:true,
  message:'Open two saved formations in Matchup Lab, then choose Open in Map Browser.'});
const allPlaced={roster,placements:{a1:'P1',b1:'E1'}};
assert.match(mapTurnReadiness({roster,placements:{a1:'P1'}},true).message,/1\/2 units placed/);
assert.equal(mapTurnReadiness(allPlaced,true).ready,true);
assert.equal(mapTurnReadiness(allPlaced,true,true).ready,false);
assert.equal(mapTurnReadiness(allPlaced,false).ready,false);
assert.equal(mapTurnReadiness(allPlaced,false).showLink,true);
assert.deepEqual(readMapTurnSources(session,local,roster),pair);
assert.doesNotMatch(session.getItem(handoff.mapTurnReferenceKey),/UN_FF|unit=|search/);
assert.equal(readMapTurnSources(session,store([[saved,JSON.stringify([{...pair[0],search:pair[0].search+'&someChange=1'},pair[1]])]]),roster),null);
const terrain=[{x:1,y:1,z:1,blocked:false},{x:2,y:1,z:3,blocked:false},{x:3,y:1,z:1,blocked:true},
  {x:1,y:2,z:1,blocked:false},{x:2,y:2,z:1,blocked:false}];
const cfg={roster,placements:{a1:'P1',b1:'E1'},terrain,spawns:new Map([['P1',terrain[0]],['E1',terrain[4]],['E2',terrain[2]]]),reports};
const input=buildMapTurnInput({...cfg,mapRules:{modifiers:[{id:'AOE_RES',description:'+30'},{id:'other',name:'Not available'}]}});
assert.equal(input.units[0].report.stats.aar,(bartz.stats.aar??0)+30);
const tuned=buildMapTurnInput({...cfg,mapRules:{modifiers:[
  {id:'MISSILE_RES',name:'Missile Resistance',description:'+80'},
  {id:'ACCURACY',name:'Accuracy',description:'+40'},
  {id:'SPIRIT_PENETRATION',name:'SPR Piercing Rate',description:'+100'},
  {id:'INITIAL_AP',name:'Initial AP',description:'+30 · Wezette Affiliation only'}
]}});
for(const [key,delta] of [['ash',80],['hit',40],['spr-pen',100]])
  assert.equal(tuned.units[0].report.stats[key],(bartz.stats[key]??0)+delta);
assert.equal(tuned.units[0].ap,bartz.battle.initialAp);
assert.equal(tuned.rules.applied.length,3);
assert.deepEqual(tuned.rules.unmodeled,['Initial AP +30 · Wezette Affiliation only']);
assert.equal(input.units[1].ap,helena.battle.initialAp);
assert.equal(input.units[0].name,'Bartz');
assert.equal(input.units[1].name,'Helena');
assert.equal(input.rules.hasUnmodeled,true);
assert.throws(()=>buildMapTurnInput({...cfg,placements:{...cfg.placements,b1:'E2'}}),/legal starting tile/);
assert.throws(()=>buildMapTurnInput({...cfg,placements:{a1:'E1',b1:'P1'}}),/legal starting tile/);
assert.equal(local.getItem(saved),JSON.stringify(pair));
for(const name of ['map-turn-ui.v84.js','map-turn-engine.v29.js','map-turn-actions.v73.js'])assert.ok((await asset(name)).length>300);
const archiveMember=async (unit,params='')=>(await (await get('/party-formation?unit='+unit+'&mode=4&view=damage-inputs&battle=map'+params)).json()).attackers[0];
const [slime,snow,fang]=await Promise.all(['UN_DQTC_P_SLIM','UN_F13L_P_SNOW','UN_FF13_P_FANG'].map(unit=>archiveMember(unit)));
const command=(member,name)=>member.mapMoves.find(move=>move.name.startsWith(name));
const hustle=command(slime,'Hustle Dance'),potion=command(snow,'Hi-Potion'),fangPotion=command(fang,'Potion');
assert.deepEqual([hustle.battle.tp,hustle.battle.healMaxHpPercent,hustle.battle.uses],[34,40,3]);
assert.deepEqual([potion.battle.targetSide,potion.battle.healMaxHpPercent],['self',70]);
assert.equal(fangPotion.battle.casterArea,true);
const calc=data(await asset('damage-calc.map-parity-v4.js'));
const {battleActionOptions,previewMapAction,resolveMapAction,effectiveReport,resolvePendingMapCast,prepareMapCast,previewPendingMapCast}=await import(data((await asset('map-turn-actions.v73.js')).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc)).replace("'./battle-calculators.js'",JSON.stringify(healingURL))));
const tile=(x,y,z=0)=>({x,y,z,blocked:false});
const field=[tile(0,0),tile(1,0),tile(2,0),tile(1,1,2),tile(2,1)];
const make=(row,key,side,x,y)=>({key,side,x,y,hp:100,maxHp:1000,ap:4,tp:50,report:{...row,moves:row.mapMoves}});
const actor=make(slime,'a1','a',0,0),ally=make(snow,'a2','a',1,0),high=make(snow,'a3','a',1,1),enemy=make(helena,'b1','b',2,0);
const stage={activeKey:'a1',phase:'action',units:[actor,ally,high,enemy],terrain:field};
assert.deepEqual(battleActionOptions(stage).find(row=>row.id===hustle.id).targets.map(row=>row.key),['a1','a2']);
assert.equal(previewMapAction(stage,{moveId:hustle.id,targetKey:'a2'}).effect,'Restores 40% of Max HP');
const healed=resolveMapAction(stage,{moveId:hustle.id,targetKey:'a2'});
assert.deepEqual(healed.changes,[{key:'a1',patch:{ap:21,tp:16,hp:500,uses:{[hustle.id]:1}}},{key:'a2',patch:{hp:500}}]);
assert.equal(resolveMapAction(stage,{moveId:hustle.id,targetKey:'b1'}).used,false);
assert.equal(resolveMapAction({...stage,activeKey:'a2'},{moveId:potion.id,targetKey:'a1'}).used,false);
assert.deepEqual(resolveMapAction({...stage,activeKey:'a2'},{moveId:potion.id,targetKey:'a2'}).outcomes,[{key:'a2',healed:700}]);
const withFang={...stage,units:[make(fang,'a1','a',0,0),ally,high,enemy]};
assert.deepEqual(previewMapAction(withFang,{moveId:fangPotion.id,targetKey:'a1'}).targets.map(row=>row.key),['a1','a2']);
assert.equal(resolveMapAction(withFang,{moveId:fangPotion.id,targetKey:'a2'}).used,false);
const cursedHeal=resolveMapAction({...stage,units:[actor,{...ally,status:{curse:true}},high,enemy]},
  {moveId:hustle.id,targetKey:'a2'});
assert.equal(cursedHeal.used,true,'A cursed ally is a legal target; the curse blocks HP recovery, not the whole cast.');
assert.equal(cursedHeal.outcomes.find(row=>row.key==='a2').healed,0);
assert.equal(cursedHeal.outcomes.find(row=>row.key==='a1').healed,400);
// A fresh archive fixture outside the old ID list reaches the same shared
// resolver as the previous verified heals.
const queen=await archiveMember('UN_PRS5_P_QUNT','&subjob=JB_PRS5_QUNT_M');
const mediarahan=command(queen,'Mediarahan');
assert.ok(mediarahan,'Queen TEST Mediarahan is equipped');
assert.equal(mediarahan.battle.kind,'heal');
assert.equal(mediarahan.battle.healMagModifier,210);
const healQueen={...make(queen,'a1','a',0,0),tp:200};
const testHeal=resolveMapAction({...stage,units:[healQueen,ally,high,enemy]},{moveId:mediarahan.id,targetKey:'a2'});
assert.equal(testHeal.used,true,testHeal.error);
const patchedHealQueen={...healQueen,...testHeal.changes.find(x=>x.key==='a1')?.patch};
const healingImpact=testHeal.cast?resolvePendingMapCast({...stage,units:[patchedHealQueen,ally,high,enemy]},testHeal.cast):testHeal;
assert.equal(healingImpact.used,true,healingImpact.error);
assert.ok(healingImpact.outcomes.find(x=>x.key==='a2')?.healed>0);
const [lightningAlaya,prompto]=await Promise.all([archiveMember('UN_LW_P_ALIA_01'),archiveMember('UN_FF15_P_PRMT','&subjob=main')]);
const flower=command(lightningAlaya,'Dancing Flower Blessing'),starshell=command(prompto,'Starshell');
assert.ok(flower, 'Dancing Flower Blessing is equipped in the archive fixture');
assert.ok(starshell, 'Starshell is equipped in the Prompto TEST main-job fixture');
const rangeCase=async (member,baseline,moveName,bonus)=>{
  const move=command(member,moveName);
  assert.equal(move?.battle.rangeBoostApplies,true,moveName+' has the archive range-boost flag');
  assert.equal(member.stats.range,bonus,moveName+' inherits only the archived Range Up, not normal attack base');
  const reach=move.targeting.range.radius+member.stats.range;
  const far={...enemy,x:reach,y:0};
  const withMember=row=>({...stage,units:[{...make(row,'a1','a',0,0),ap:100},far],terrain:Array.from({length:reach+1},(_,x)=>tile(x,0))});
  const optionsFor=row=>battleActionOptions(withMember(row)).find(option=>option.id===move.id);
  assert.equal(optionsFor(member).targeting.range.radius,reach);
  assert.deepEqual(optionsFor(baseline).targets,[]);
  assert.deepEqual(optionsFor(member).targets.map(row=>row.key),['b1']);
};
await rangeCase(prompto,{...prompto,stats:{...prompto.stats,range:0}},'Starshell',2); // Master Ability
const [rosa,deepLoveRosa]=await Promise.all([archiveMember('UN_FF4_P_ROSA'),archiveMember('UN_FF4_P_ROSA','&support1=SK_FF4_ROSA_P_1')]);
assert.equal(rosa.stats.range,0);
await rangeCase(deepLoveRosa,rosa,'Ice Crystal Arrow',1); // Deep Love

assert.deepEqual([flower.battle.kind,flower.battle.tp,flower.battle.uses],['buff',30,3]);
const dancingActor=make(lightningAlaya,'a1','a',0,0);
const flowerStage={...stage,units:[dancingActor,ally,high,enemy]};
const flowerForecast=previewMapAction(flowerStage,{moveId:flower.id,targetKey:'a1'});
assert.deepEqual(flowerForecast.targets.map(x=>x.key),['a1','a2']);
assert.match(flowerForecast.targets[1].buffEffects.join(' '),/Remove Reraise before damage/);
const castFlower=resolveMapAction(flowerStage,{moveId:flower.id,targetKey:'a1'});
assert.equal(castFlower.used,true,castFlower.error);
const flowerCaster=castFlower.changes.find(x=>x.key==='a1').patch;
const flowerAlly=castFlower.changes.find(x=>x.key==='a2').patch;
assert.deepEqual([flowerCaster.tp,flowerCaster.ap,flowerCaster.uses[flower.id]],[20,19,1]);
assert.equal(flowerCaster.status.courage.source,flower.name);
assert.equal(flowerAlly.status.courage,undefined);
assert.equal(flowerAlly.status['map-stat:aar'].delta,30);
assert.equal(flowerAlly.status['map-stat:asl'].delta,20);
assert.equal(flowerAlly.status['pre-reraise-removal'].turns,3);
assert.equal(effectiveReport({...dancingActor,status:flowerCaster.status}).offense['Physical Damage Boost'],(dancingActor.report.offense?.['Physical Damage Boost']??0)+20);
assert.equal(effectiveReport({...dancingActor,status:{...flowerCaster.status,courage:false}}).offense['Physical Damage Boost'],dancingActor.report.offense?.['Physical Damage Boost']);
assert.deepEqual([starshell.battle.kind,starshell.battle.tp,starshell.battle.uses],['buff',28,4]);
const gunner=make(prompto,'a1','a',0,0),soft={...enemy,hp:100,basicStats:undefined};
const tpStage={...stage,units:[gunner,ally,high,soft]};
const starsForecast=previewMapAction(tpStage,{moveId:starshell.id,targetKey:'b1'});
assert.match(starsForecast.targets[0].buffEffects.join(' '),/DEF -20/);
const grenade=resolveMapAction(tpStage,{moveId:starshell.id,targetKey:'b1'});
assert.equal(grenade.used,true,grenade.error);
const g=grenade.changes.find(x=>x.key==='a1').patch,t=grenade.changes.find(x=>x.key==='b1').patch;
assert.deepEqual([g.tp,g.ap,g.uses[starshell.id]],[22,18,1]);
assert.deepEqual([t.hp,t.status['map-stat:def:down'].delta,t.status['map-stat:mnd:down'].delta],[undefined,-20,-20]);
// Raw tutorial Bio is an engine fixture only; it is not added to playable rosters.
const tutorial={id:'SK_LW_BLM_BGN_M_1',name:'Tutorial Bio',mode:'magical',baseStat:'mag',size:'unit',formulaKnown:true,weights:[0,0,0],modifier:110,attackType:5,element:0,hits:1,guaranteedHit:true,targeting:{range:{shape:1,radius:3,height:2}},
  battle:{kind:'damage',targetSide:'any',cast:'pending',castSpeed:440,ap:0,tp:18,uses:4,baseTpAp:9}};
const tpCaster={...actor,report:{...actor.report,stats:{...actor.report.stats,mag:600,fai:97},moves:[tutorial]}};
const castStage={...stage,units:[tpCaster,ally,high,{...enemy,hp:1000}]};
const spellStart=resolveMapAction(castStage,{moveId:tutorial.id,targetKey:'b1'});
assert.equal(spellStart.used,true,spellStart.error);
assert.deepEqual(spellStart.changes,[{key:'a1',patch:{tp:32,uses:{[tutorial.id]:1}}}]);
const castAfter={...castStage,units:[{...tpCaster,...spellStart.changes[0].patch},ally,high,{...enemy,hp:1000}]};
const spellHit=resolvePendingMapCast(castAfter,spellStart.cast);
assert.equal(spellHit.used,true,spellHit.error);
assert.ok(spellHit.outcomes[0].damage>0);
assert.equal(spellHit.changes.find(x=>x.key==='a1').patch.ap,13);
const beforeReraise={...castAfter,units:[{...castAfter.units[0],status:flowerAlly.status},ally,high,{...enemy,hp:1,status:{reraise:{rate:50}}}]};
const tpBeforeReraise=resolvePendingMapCast(beforeReraise,spellStart.cast);
assert.equal(tpBeforeReraise.changes.find(x=>x.key==='b1').patch.hp,1);
assert.equal(tpBeforeReraise.outcomes.find(x=>x.key==='b1').survival,null);
const noRemoval={...beforeReraise,units:[castAfter.units[0],...beforeReraise.units.slice(1)]};
assert.equal(resolvePendingMapCast(noRemoval,spellStart.cast).changes.find(x=>x.key==='b1').patch.status.reraise.rate,50);
console.log('Dancing Flower Blessing, actual Starshell TP debuffs, and charged TP damage costs and resolution passed.');

console.log('Map simulator: Worker stats and opening AP, exact saved references, real unit attacks, side/blocked starts and map effects passed.');

// Exercise the Worker-served simulator UI through the actual user controls.
const turnURL=data((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(data(await asset('calculator-inputs.js')))));
const engineURL=data((await asset('map-turn-engine.v31.js')).replace("'./turn-calculator.js'",JSON.stringify(turnURL)));
const actionsURL=data((await asset('map-turn-actions.v77.js')).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc)).replace("'./battle-calculators.js'",JSON.stringify(healingURL)));
const terrainViewURL=data((await asset('map-terrain-view.v5.js')).replace("'./map-terrain-projection.v3.js'",JSON.stringify(terrainModelURL)));
const threatsURL=data(await asset('map-turn-threats.v2.js'));
const uiURL=data((await asset('map-turn-ui.v88.js')).replace("'./map-turn-study.v15.js'",JSON.stringify(studyURL)).replace("'./map-turn-threats.v2.js'",JSON.stringify(threatsURL)).replace("'./map-turn-modifiers.v1.js'",JSON.stringify(mapModsURL)).replace("'./map-turn-insights.v4.js'",JSON.stringify(mapInsightsURL)).replace("'./map-terrain-view.v5.js'",JSON.stringify(terrainViewURL)).replace("'./map-turn-engine.v31.js'",JSON.stringify(engineURL)).replace("'./map-turn-actions.v77.js'",JSON.stringify(actionsURL))+'\nexport {renderStatusChances};');
class Element{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.listeners={};this.classList=new Set();this.classList.remove=this.classList.delete.bind(this.classList);}
  get textContent(){return (this.text??'')+this.children.map(k=>k.textContent??k).join('');}
  set textContent(value){this.text=value;}
  append(...kids){this.children.push(...kids);}
  replaceChildren(...kids){this.children=kids;document.activeElement=document.body;}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(k,fn){this.listeners[k]=fn;}
  focus(){document.activeElement=this;}
  setPointerCapture(id){this.captured=id;}
  closest(selector){return selector==='[data-map-turn-move-tile]'&&this.dataset.mapTurnMoveTile?this:null;}
  contains(){return true;}
  all(fn){return [...(fn(this)?[this]:[]),...this.children.flatMap(k=>k instanceof Element?k.all(fn):[])];}
  querySelectorAll(selector){
    if(selector==='[data-map-turn-outcome]')return this.all(n=>n.dataset.mapTurnOutcome);
    if(selector==='[data-map-critical-hit]')return this.all(n=>n.dataset.mapCriticalHit);
    if(selector==='[data-map-turn-portrait-target]')return this.all(n=>n.dataset.mapTurnPortraitTarget);
    return [];
  }
  querySelector(selector){
    if(selector==='[data-map-turn-current-token]')return this.all(n=>n.dataset.mapTurnCurrentToken)[0];
    if(selector==='.map-turn-board-scroll')return this.all(n=>n.className===selector.slice(1))[0];
    if(selector==='[data-map-turn-stage-focus]')return this.all(n=>n.dataset.mapTurnStageFocus)[0];
    if(selector==='[data-map-turn-confirm-move]')return this.all(n=>n.dataset.mapTurnConfirmMove)[0];
    if(selector==='[data-map-turn-reset-confirm]')return this.all(n=>n.dataset.mapTurnResetConfirm)[0];
    return null;
  }
}
let pointOver=null;
globalThis.document={createElement:tag=>new Element(tag),createTextNode:text=>({textContent:text}),body:{},activeElement:null,querySelector:()=>null,elementFromPoint:()=>pointOver};
const {mountMapTurnSimulator}=await import(uiURL);
const {renderStatusChances}=await import(uiURL);
const previewInput=[{name:'Front defender',statusChances:[
 {name:'Berserk',chance:50,turns:3,sourceId:'b'},
 {name:'Poison',chance:0,immunity:true,reason:'Poison immunity',turns:3,sourceId:'p'},
 {name:'Blind',chance:0,turns:3,sourceId:'blind'},
 {name:'Petrify',chance:50,persistent:true,sourceId:'stone'},
 {name:'Silence',chance:null,reason:'Faith not available',sourceId:'sil'},
 {name:'Stop',chance:50,turns:30,sourceId:'st'}],manualStatuses:[
 {name:'Berserk',sourceId:'b',consequence:'Basic attacks only; they deal 1.5× damage.'},
 {name:'Petrify',sourceId:'stone',consequence:'Cannot move or act; CT freezes.'},
 {name:'Stop',sourceId:'st',clock:'ticks',blocked:'Active Stop reapplication is not verified.'}],
 statDebuffs:[{name:'AGI',chance:75,phase:'after',consequence:'Slower future CT gain; current CT is unchanged.'}]}];
const previewState=JSON.stringify(previewInput);
const previewText=renderStatusChances(previewInput).textContent;
assert.match(previewText,/Berserk · 50% · 3T · If it lands: Basic attacks only/);
assert.match(previewText,/Poison · Immune \(Poison immunity\)/);
assert.match(previewText,/Blind · 0% · Cannot land/);
assert.match(previewText,/Petrify · 50% · No natural expiry/);
assert.match(previewText,/Silence · Chance unknown: Faith not available/);
assert.match(previewText,/Stop · 50% · 30 ticks · Not resolved/);
assert.match(previewText,/AGI · 75% on hit · If it lands: Slower future CT gain; current CT is unchanged/);
assert.equal(JSON.stringify(previewInput),previewState);
assert.equal(renderStatusChances([{name:'Empty'}]),null);
console.log('Status readout distinguishes immunity, zero, unknown chance, known consequences, CT, and unresolved application without mutating forecasts.');
const root=new Element('main');
const sim=mountMapTurnSimulator(root,{...input,units:input.units.map((unit,i)=>({...unit,ct:i===0?100:0,jump:2}))});
const button=label=>root.all(e=>e.tag==='button'&&(e.textContent===label||e.attributes['aria-label']===label))[0];
const click=label=>{const el=button(label);assert.ok(el&&!el.disabled,label);el.listeners.click();};
const reviewRow=(kind,label)=>{
  const board=root.all(n=>n.className==='map-turn-camera-board')[0];
  const review=board?.children.at(-1);
  assert.equal(review?.dataset.mapTurnReview,kind,'One review row follows the battlefield in every phase');
  assert.equal(root.all(n=>Boolean(n.dataset.mapTurnReview)).length,1,'No competing confirmation rows');
  assert.ok(review.all(e=>e.dataset.mapTurnTargetCommand==='confirm'&&e.attributes['aria-label']===label).length===1,'Right slot uses shared confirm gem');
};
const status=()=>root.all(e=>e.className==='map-turn-status')[0].textContent;
const firstTurn=status();
click('Advanced Options');
assert.match(root.textContent,/Charm ignores these choices/);
const checks=()=>root.all(e=>e.dataset.mapTurnAutoMove);
const x=checks()[0];
assert.equal(x.checked,true,'moves default eligible for Auto');
const key=x.dataset.mapTurnAutoMove;
x.checked=false;x.listeners.change();
click('Apply Auto choices');
click('Advanced Options');
assert.equal(checks().find(e=>e.dataset.mapTurnAutoMove===key).checked,false,'saving applied the per-unit switch');
click('Cancel');
assert.equal(button('Abilities').disabled,false,'Auto preferences did not disable manual actions');

assert.ok(['Attack','Abilities','Esper','Wait'].every(label=>button(label)),'Commands are visible at turn start');
assert.equal(button('Abilities').disabled,false,'Movement is not a requirement for opening abilities');
assert.equal(root.all(n=>n.dataset.mapTurnGauge).length,0,'Gauge is not exposed before Settings');
const manualFacing=()=>{
  click('Settings');
  const gauge=root.all(n=>n.dataset.mapTurnGauge);
  assert.equal(gauge.length,2,'Both team gauges live in Settings');
  assert.ok(root.all(n=>n.tag==='dialog'&&n.className==='map-turn-settings-dialog').length===1);
  gauge[0].valueAsNumber=75;
  const input=root.all(n=>n.dataset.mapTurnManualFacing)[0];
  input.checked=true;
  const mode=root.all(n=>n.dataset.mapTurnEffectsMode)[0];mode.value='custom';mode.listeners.change();
  const area=root.all(n=>n.dataset.mapTurnEffect==='AOE_RES')[0];area.value='20';
  click('Apply settings');
  assert.match(root.textContent,/Area Attack Resistance \+20/);
  assert.doesNotMatch(root.textContent,/Area Attack Resistance \+30/);
  click('Settings');
  assert.equal(root.all(n=>n.dataset.mapTurnGauge)[0].value,'75');
  click('Close settings');
};
manualFacing();
assert.equal(button('Undo last turn').disabled,true);
const step=root.all(n=>n.tag==='button'&&n.attributes['aria-label']?.startsWith('Move at column'))[0];
assert.ok(step,'a simulated route is available');
const dragSource=root.all(n=>n.dataset.mapTurnCurrentToken&&n.dataset.mapTurnDragMover)[0];
assert.ok(dragSource,'Current board portrait is draggable during Move');
assert.ok(root.all(n=>n.className?.includes('map-turn-unit-tile')).filter(n=>Boolean(n.dataset.mapTurnDragMover)).length===1,'Only current board portrait is draggable');
const coords=(x,y)=>({pointerId:1,isPrimary:true,button:0,clientX:x,clientY:y,preventDefault(){}});
dragSource.listeners.pointerdown(coords(0,0));
assert.equal(dragSource.captured,1);
dragSource.listeners.pointermove(coords(30,30));
dragSource.listeners.pointerup(coords(30,30));
assert.equal(button('Confirm move'),undefined,'No preview for illegal drop');
pointOver=step;
dragSource.listeners.pointerdown(coords(0,0));
dragSource.listeners.pointermove(coords(30,30));
assert.ok(step.classList.has('map-turn-drag-over'),'Legal drag destination lights up');
dragSource.listeners.pointerup(coords(30,30));
assert.ok(button('Confirm move'),'Drop opens preview');
assert.equal(root.all(n=>n.className==='map-turn-possible-threats').length,1,'a selected destination exposes possible enemy attacks without queuing a cast');
reviewRow('move','Confirm move');
const staleMove=button('Confirm move');
assert.equal(status(),firstTurn,'Drop does not advance or commit');
assert.doesNotMatch(root.textContent,/moved to/);
const pink=root.all(n=>n.dataset.mapTurnMoveTile&&n.attributes['aria-pressed']==='true')[0];
assert.ok(pink,'The drop marks a selected tile.');pink.listeners.click();
staleMove.listeners.click();
assert.doesNotMatch(root.textContent,/already|cannot move/i,'A detached confirmation cannot change the new phase');
assert.equal(root.all(n=>n.dataset.mapTurnDragMover).length,0,'No move dragging in Action phase');
assert.equal(button('Undo move').disabled,false);
assert.ok(button('Attack')&&button('Abilities')&&button('Esper'));
click('Wait');
assert.equal(button('Undo action').disabled,false);
click('Undo action');
assert.match(root.textContent,/moved to/,'Undo action preserves committed move');
assert.doesNotMatch(root.textContent,/No action taken/,'Undo action rewinds its log');
click('Undo move');
assert.equal(status(),firstTurn);
assert.doesNotMatch(root.textContent,/moved to/);
root.all(n=>n.dataset.mapTurnMoveTile)[0].listeners.click();
click('Confirm move');click('Wait');
assert.equal(root.all(n=>n.dataset.mapTurnDragMover).length,0,'No move dragging in Face phase');click('↑ North');
assert.notEqual(status(),firstTurn);
assert.match(root.textContent,/moved to/);
assert.match(root.textContent,/ended facing north/);
click('Undo last turn');
assert.equal(status(),firstTurn);
assert.doesNotMatch(root.textContent,/moved to|ended facing north/);
assert.equal(button('Undo last turn').disabled,true);
assert.equal(document.activeElement.dataset.mapTurnStageFocus,'true');
root.all(n=>n.dataset.mapTurnMoveTile)[0].listeners.click();
assert.ok(button('Confirm move'),'Click or keyboard activation still previews moves');
click('Stay in place');click('Wait');click('↓ South');
click('Stay in place');click('Wait');click('↑ North');
assert.match(root.textContent,/Battle history \(6\)/);
const rewindFirst=root.all(n=>n.tag==='button'&&n.textContent==='Rewind here').at(-1);
assert.ok(rewindFirst);rewindFirst.listeners.click();
assert.equal(status(),firstTurn);
assert.match(root.textContent,/Battle history \(0\)/);
click('Stay in place');click('Wait');click('↓ South');
assert.equal(button('Undo last turn').disabled,false);
sim.reset();
assert.equal(status(),firstTurn);
assert.equal(button('Undo last turn').disabled,true);
assert.equal(local.getItem(saved),JSON.stringify(pair),'undo and reset do not rewrite saved formations');
console.log('Worker-served map UI: move, wait, face, phase-aware undo, multi-turn history, reset, focus, and saved formation isolation passed.');
// Exercise the player's SVG route, keeping the flat fallback suite above for older saved inputs.
{
  document.createElementNS=(_,tag)=>new Element(tag);
  const playable=input.terrain.filter(t=>Number.isFinite(t.z));
  const width=Math.max(...playable.map(t=>t.x)),height=Math.max(...playable.map(t=>t.y));
  const model={width,elevations:Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>playable.find(t=>t.x===x+1&&t.y===y+1)?.z??null)),
    blockedTiles:playable.filter(t=>t.blocked).map(({x,y})=>({x,y})),starts:[]};
  const target=new Element('main');
  mountMapTurnSimulator(target,{...input,terrainModel:model,terrainQuarter:1,evocation:{a:47},units:input.units.map((unit,i)=>({...unit,ct:i===0?100:0,jump:2,
    report:{...unit.report,battle:{...unit.report.battle,esper:i===0?{name:'Test Esper',portrait:'/art/map-hud-stats.webp'}:null}}
  }))});
  const labels=()=>target.all(el=>el.tag==='polygon'&&el.dataset.mapTurnMoveTile);
  const moveKeys=()=>labels().map(el=>el.dataset.mapTurnMoveTile).sort();
  const find=label=>target.all(el=>el.tag==='button'&&(el.textContent===label||el.attributes['aria-label']===label))[0];
  assert.equal(target.all(el=>el.tag==='table'&&el.className==='map-turn-board').length,0,'the normal simulator never renders the spreadsheet board');
  assert.equal(target.all(el=>el.tag==='svg'&&el.attributes.class==='friend-map-iso').length,1);
  assert.ok(target.textContent.includes('View 2 of 4'),'starter orientation is carried into battle');
  assert.ok(target.all(el=>el.className==='map-turn-camera-eye').length===1);
  const camera=target.all(el=>el.className==='map-turn-camera-track')[0];
  assert.equal(camera.children[1].textContent,'View 2 of 4','view number follows the reset eye');
  const tools=target.all(el=>el.className==='map-turn-map-tools-left')[0];
  assert.deepEqual(tools.children.map(el=>el.attributes['aria-label']),['Current unit stats','Zoom out','Zoom in']);
  assert.match(target.textContent,/Action OrderTick \d+AGI \d+/);
  assert.match(target.textContent,/Player units[^]*Opponent units/);
  assert.ok(target.all(n=>Boolean(n.attributes['aria-label']?.startsWith('Facing '))).length>0,'unit rows show direction arrows');
  const original=moveKeys(), oldPoints=labels().find(el=>el.dataset.mapTurnMoveTile===original[0])?.attributes.points;
  assert.ok(original.length>0);
  find('Rotate right').listeners.click();
  assert.ok(target.textContent.includes('View 3 of 4'));
  const rotateKey=(key,event={})=>target.all(el=>el.className==='map-turn-grid-pane')[0].listeners.keydown({key,preventDefault(){},...event});
  rotateKey('w');
  assert.ok(target.textContent.includes('View 4 of 4'));
  rotateKey('-');
  assert.ok(target.textContent.includes('View 3 of 4'));
  rotateKey('ArrowRight',{target:{closest:()=>true}});
  assert.ok(target.textContent.includes('View 3 of 4'),'Keyboard input outside the camera is untouched');
  find('Top-down').listeners.click();
  assert.equal(find('Top-down').attributes['aria-pressed'],'true');
  assert.ok(target.all(el=>el.attributes['data-camera-view']==='top-down').length===1);
  assert.deepEqual(moveKeys(),original);
  find('Top-down').listeners.click();
  const mapView=()=>target.all(el=>el.tag==='svg'&&el.attributes.class==='friend-map-iso')[0].attributes.viewBox;
  const viewBefore=mapView();
  find('Zoom out').listeners.click();
  assert.ok(+mapView().split(' ')[2]>+viewBefore.split(' ')[2],'Zoom out widens framing');
  find('Zoom in').listeners.click();
  assert.equal(mapView(),viewBefore,'Zoom in steps back from wide to default');
  find('Zoom in').listeners.click();
  assert.ok(+mapView().split(' ')[2]<+viewBefore.split(' ')[2],'Dedicated Zoom in is tighter than default');
  assert.deepEqual(moveKeys(),original);
  find('Reset map view').listeners.click();
  assert.ok(target.textContent.includes('View 2 of 4'),'reset restores launch orientation');
  assert.ok(find('Zoom out'),'reset restores default zoom');
  find('Current unit stats').listeners.click();
  assert.match(target.textContent,/Current statistics/);
  assert.ok(target.all(el=>el.tag==='dialog'&&el.className==='map-turn-combat-sheet').length===1);
  find('Rotate right').listeners.click();

  assert.deepEqual(moveKeys(),original,'rotation never changes legal movement');
  const stepSvg=labels().find(el=>el.dataset.mapTurnMoveTile===original[0]);
  assert.notEqual(stepSvg.attributes.points,oldPoints,'same legal square projects to a new place');
  const mover=target.all(el=>el.dataset.mapTurnCurrentToken&&el.dataset.mapTurnDragMover)[0];
  assert.ok(mover,'active shared pawn is wired for drag');
  assert.equal(mover.all(el=>el.attributes.class==='friend-map-chibi-plate').length,2,'shared pawn renders pauldrons and arm guards');
  pointOver=stepSvg;mover.listeners.pointerdown(coords(0,0));mover.listeners.pointermove(coords(28,28));mover.listeners.pointerup(coords(28,28));
  assert.ok(find('Confirm move'),'terrain drop previews but does not commit');
  assert.doesNotMatch(target.textContent,/moved to/);
  const destination=target.all(el=>el.attributes['aria-pressed']==='true'&&String(el.attributes['aria-label']).startsWith('Confirm move at'))[0];
  assert.ok(destination,'preview remains tied to the canonical destination');
  const top=destination.all(el=>el.dataset.mapTurnMoveTile===original[0])[0];
  destination.listeners.click({target:top});
  assert.match(target.textContent,/moved to/,'second click on the same rotated tile commits');
  const frame=target.all(el=>el.className==='map-turn-battlefield-frame')[0];
  const dock=frame.all(el=>el.className?.includes('map-turn-command-dock'))[0];
  assert.ok(dock&&dock.all(el=>el.attributes['aria-label']==='Esper').length===1,'Esper belongs to the map frame');
  assert.equal(dock.all(el=>el.attributes['aria-label']==='Items').length,0);
  assert.doesNotMatch(dock.textContent,/Team evocation/);
  const orb=dock.all(el=>el.dataset.mapTurnEvocationCharge==='47')[0];
  assert.ok(orb&&orb.attributes.style.includes('47%'));
  assert.ok(orb.all(el=>el.className==='map-turn-esper-lit'&&el.src==='/art/map-hud-stats.webp').length===1);
  assert.doesNotMatch(frame.textContent,/Current unit|Blocked/);

  delete document.createElementNS;
}
console.log('Worker-served simulator terrain rotates, preserves legal tiles, supports drag preview and confirms by tile.');


// The inspector displays physical flight and piercing as separate fields.
for(const [unit,name,flight,piercing] of [
  ['UN_FF15_P_PRMP','Piercer','Straight line','No'],
  ['UN_FFX2_P_YUNA','Scatterburst','Straight line','Yes'],
  ['UN_LW_P_MORE_02','Dual Javelin','Arcing line','No']
]){
  const report=await archiveMember(unit);const move=command(report,name);
  assert.ok(move,name);
  mountMapTurnSimulator(root,{terrain:[tile(0,0),tile(1,0),tile(2,0),tile(3,0)],
    units:[{...input.units[0],key:'a1',x:0,y:0,ct:100,agi:100,report:{...report,moves:[move]}},
      {...input.units[1],key:'b1',x:3,y:0,ct:70,agi:100}]});
  click('Abilities');
  click('Inspect '+name);
  const inspector=root.all(n=>n.dataset.mapTurnInspect)[0];
  assert.ok(inspector,name);
  assert.equal(inspector.all(n=>n.dataset.abilityMeta==='trajectory')[0]?.textContent,'Trajectory '+flight);
  assert.equal(inspector.all(n=>n.dataset.abilityMeta==='piercing')[0]?.textContent,'Piercing '+piercing);
}
console.log('Target inspector distinguishes straight, arcing, piercing and non-piercing archive moves.');
{
 const report=await archiveMember('UN_LW_P_LSWL','&coverage=gaps');
 const move=command(report,'Mirage+');
 assert.ok(move.components.length>=5);
 mountMapTurnSimulator(root,{terrain:[tile(0,0),tile(1,0),tile(2,0),tile(3,0)],
  units:[{...input.units[0],key:'a1',x:0,y:0,ct:100,agi:100,report:{...report,moves:[move]}},
    {...input.units[1],key:'b1',x:3,y:0,ct:70,agi:100}]});
 click('Abilities');click('Inspect Mirage+');
 const pane=root.all(n=>n.dataset.mapTurnInspect)[0];
 const coverage=pane.all(n=>n.className==='map-turn-coverage-detail')[0];
 assert.match(coverage.textContent,/Effects still to verify/);
 assert.match(coverage.textContent,/Barrier/);
 assert.match(coverage.textContent,/HP Recovery/);
 assert.doesNotMatch(coverage.textContent,/(?:BUFF_|SKE_|SK_)/);
}
const tidus=await archiveMember('UN_FF10_P_TIDU');
const haste=command(tidus,'Hastega');
assert.ok(haste&&haste.battle.castSpeed===360&&haste.battle.kind==='buff','A real archived delayed buff is available');
mountMapTurnSimulator(root,{
  terrain:[tile(0,0),tile(1,0),tile(2,0)],
  units:[
    {...input.units[0],key:'a1',x:0,y:0,ct:100,agi:100,maxTp:100,tp:100,report:{...tidus,moves:[haste]}},
    {...input.units[1],key:'b1',x:2,y:0,ct:70,agi:100}
  ]
});
const fast=root.all(n=>n.dataset.mapTurnMoveTile)[0];
const fastToken=root.all(n=>n.dataset.mapTurnCurrentToken&&n.dataset.mapTurnDragMover)[0];
pointOver=fast;
fastToken.listeners.pointerdown(coords(0,0));fastToken.listeners.pointerup(coords(25,25));
assert.ok(button('Confirm move'),'A release without intermediate pointermove still previews');
click('Abilities');
assert.ok(button('Confirm move'),'Opening abilities preserves the planned move');
assert.match(root.textContent,/Confirming the action will move the unit there first/);
click('Cancel');
const inspect=button('Inspect Hastega');assert.ok(inspect);inspect.listeners.click();
assert.ok(root.all(n=>n.className==='map-turn-action-report').some(n=>n.all(el=>el.dataset.mapTurnInspect).length),'Ability report lives in the battlefield frame');
assert.ok(root.all(n=>n.dataset.mapTurnInspect).length);assert.doesNotMatch(root.textContent,/begins casting/);
click('Use');
assert.ok(button('Change ability'),'Selected move replaces the scrolling list with targeting');
assert.equal(button('Inspect Hastega'),undefined,'The target forecast is not below the full list');
click('Change ability');
assert.ok(button('Inspect Hastega'),'Changing ability restores the list');
assert.ok(root.all(n=>n.dataset.abilityMeta==='cast'&&n.textContent.includes('3t')).length,'Charge is a readable stat chip');
const spell=root.all(n=>n.tag==='button'&&n.textContent.startsWith('Hastega'))[0];
assert.ok(spell&&!spell.disabled);spell.listeners.click();
const aim=root.all(n=>n.dataset.mapTurnPortraitTarget==='a1')[0];
assert.ok(aim);aim.listeners.click();
assert.match(root.textContent,/Resolves on tick 3/);
const plannedHaste=root.all(n=>n.dataset.mapTurnProposedCast==='true')[0];
assert.match(plannedHaste?.textContent??'',/Tick 3.*Preview: Hastega/);
assert.doesNotMatch(root.textContent,/begins casting Hastega/);
reviewRow('action','Begin cast');
click('Begin cast');
assert.equal(root.all(n=>n.dataset.mapTurnProposedCast==='true').length,0,'Committed spell is no longer a preview');
assert.match(status(),/Move or act · Tick 0/,'Acting first leaves movement open on the same turn');
assert.ok(button('Abilities').disabled,'Acting cannot grant a second action');
assert.ok(button('Attack')&&button('Wait'),'Commands stay visible after acting');
root.all(n=>n.dataset.mapTurnMoveTile)[0].listeners.click();
click('Confirm move');
assert.match(root.textContent,/moved to 1, 0/,'Movement still works after an action');
assert.equal(button('↑ North'),undefined,'Default flow does not force a facing selection');
assert.match(status(),/Resolve cast · Tick 3/);
assert.match(root.textContent,/haste 3T/,'The forecast describes the buff on each recipient');
const rosterText=()=>root.all(el=>el.className==='map-turn-roster')[0].textContent;
assert.doesNotMatch(rosterText(),/Haste · 3T/,'The forecast never changes live status');
reviewRow('cast','Resolve Hastega');
click('Resolve Hastega');
assert.match(rosterText(),/Haste · 3T/);
click('Undo cast');
assert.match(status(),/Resolve cast · Tick 3/);
assert.doesNotMatch(rosterText(),/Haste · 3T/,'Undo rewinds the effect but not the still-pending forecast');
console.log('Worker-served map UI queues real Hastega, shows its arrival tick, and rewinds its impact.');


const testBasic={
  id:'touch',name:'Attack',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,attackType:1,
  element:0,modifier:100,size:'unit',guaranteedHit:true,
  battle:{normal:true,kind:'damage',targetSide:'any',affectedSide:'any',cast:'instant',ap:0,tp:0,uses:null},
  targeting:{range:{shape:1,minimum:1,radius:1,height:1}}
};
const planned=mountMapTurnSimulator(root,{
  terrain:Array.from({length:5},(_,x)=>tile(x,0)),
  units:[
    {...input.units[0],key:'a1',x:0,y:0,ct:100,agi:100,move:1,report:{stats:{atk:100,dex:100,luk:100,brv:50},moves:[testBasic]}},
    {...input.units[0],key:'a2',slot:2,x:2,y:0,ct:0,agi:100,hp:1000,maxHp:1000,report:{stats:{hp:1000,def:0,asl:0,uar:0}}},
    {...input.units[1],key:'b1',x:4,y:0,ct:0,agi:100}
  ]
});
assert.equal(button('Attack').disabled,true,'An ally two tiles away is not in basic range before moving');
root.all(n=>n.dataset.mapTurnMoveTile)[0].listeners.click();
assert.equal(button('Attack').disabled,false,'Range uses the planned position');
click('Attack');
assert.doesNotMatch(root.textContent,/moved to 1, 0/,'Opening targeting leaves movement uncommitted');
assert.match(root.textContent,/Select a target · Attack/);
reviewRow('action','Confirm');
assert.equal(button('Confirm move'),undefined,'A planned move is handled by action confirmation during targeting');
assert.equal(button('Confirm').disabled,true,'No target means no confirm');
click('Cancel');
assert.doesNotMatch(root.textContent,/moved to 1, 0/,'Cancel does not commit the move');
assert.equal(button('Confirm'),undefined,'Cancel exits the target flow');
reviewRow('move','Confirm move');
click('Attack');
const targetAlly=root.all(el=>el.tag==='button'&&el.attributes['aria-label']?.startsWith('Target ')&&el.attributes['aria-label'].includes('column 2'))[0];
assert.ok(targetAlly,'The map offers the legal allied target directly');
targetAlly.listeners.click();
assert.match(root.textContent,/Friendly fire/);
assert.match(root.textContent,/Review target · Attack/);
assert.match(root.textContent,/Ally 2/);
assert.equal(root.all(el=>el.attributes['aria-label']==='Acting unit').length,1);
assert.equal(root.all(el=>el.attributes['aria-label']==='Target unit').length,1);
assert.ok(root.all(el=>el.attributes['aria-label']?.startsWith('Inspect ')&&el.attributes['aria-haspopup']==='dialog').length>=2);
assert.equal(root.all(el=>el.className?.includes('map-turn-target-vitals')).length,2);
click('Remove selected target');
assert.equal(button('Confirm').disabled,true);
root.all(el=>el.dataset.mapTurnAim)[0].listeners.click();
assert.equal(root.all(el=>el.tag==='button'&&el.attributes['aria-label']?.startsWith('Target ')&&el.attributes['aria-pressed']==='true').length,1);
click('Confirm');
assert.match(root.textContent,/moved to 1, 0/,'Confirm trades the preview for a real move before attacking');
click('Undo action');
assert.match(root.textContent,/moved to 1, 0/,'Undo action preserves the move');
assert.equal(button('Attack').disabled,false);
click('Undo move');
assert.doesNotMatch(root.textContent,/moved to 1, 0/);
planned.destroy();
console.log('Map-based targeting previews from the destination and confirms move then action; ally targeting and independent undo passed.');
// Beneficial targeting is relative to the caster, even when controlling side B.
const selfHeal={...potion,battle:{...potion.battle}};
const casterArea={...hustle,battle:{...hustle.battle,casterArea:true},targeting:{
  ...hustle.targeting,range:{...hustle.targeting.range,radius:0}}};
const withSelf=mountMapTurnSimulator(root,{
  terrain:[tile(0,0),tile(1,0),tile(2,0),tile(3,0)],
  units:[
    {...input.units[1],key:'b1',side:'b',x:0,y:0,ct:100,agi:100,tp:100,maxTp:100,report:{stats:{hp:1000},moves:[selfHeal,casterArea,hustle]}},
    {...input.units[1],key:'b2',slot:2,side:'b',x:1,y:0,ct:0,agi:100,hp:450,maxHp:1000,report:{stats:{hp:1000}}},
    {...input.units[0],key:'a1',side:'a',x:3,y:0,ct:0,agi:100}
  ]});
const ability=name=>{
  const b=root.all(el=>el.dataset.mapTurnAbility&&el.textContent.includes(name))[0];
  assert.ok(b,'Missing '+name);
  b.listeners.click();
};
click('Abilities');ability('Hi-Potion');
assert.match(root.textContent,/Review target · Hi-Potion/);
assert.equal(button('Confirm').disabled,false,'Self target is ready to confirm');
click('Cancel');ability('Hustle Dance');
assert.match(root.textContent,/Review target · Hustle Dance/);
assert.match(root.textContent,/Self/);
assert.equal(button('Confirm').disabled,false,'Caster-centered target is ready to confirm');
withSelf.destroy();

// Exact archived wearer-granted independent selection, not the proposed nerf.
const wearer=await archiveMember('UN_DQTC_P_SLIM','&card1=VC_LW_EXIA_02');
const triple=command(wearer,'Christmas Triple Strike');
assert.ok(triple?.battle?.multiTargetVerified);
assert.deepEqual([triple.modifier,triple.battle.ap,triple.battle.uses,triple.targeting.maxTargets,triple.guaranteedHit],[200,28,2,3,true]);
const tripleTerrain=[tile(0,0),tile(1,0),tile(2,0),tile(3,0),tile(4,0),tile(5,0,3),tile(6,0)];
const tripleUnits=[
 {...input.units[0],key:'a1',side:'a',slot:1,label:'Archived caster',x:0,y:0,ap:50,maxAp:100,hp:30000,maxHp:30000,ct:100,agi:100,report:{...wearer,moves:[triple]}},
 ...[[1,0,'b1','Enemy one'],[2,0,'b2','Enemy two'],[3,0,'b3','Enemy three'],[4,0,'a2','Ally four'],[5,0,'b4','High enemy'],[6,0,'b5','Distant enemy']].map(([x,y,key,label],i)=>({
   ...input.units[1],key,side:key[0],slot:Number(key[1]),label,x,y,ct:0,agi:50,hp:40000,maxHp:40000,
   report:{...enemy.report,stats:{...enemy.report.stats,mnd:i*20,uar:i*7}}
 }))
];
const tripleStage={...stage,units:tripleUnits,terrain:tripleTerrain};
const tripleOpt=battleActionOptions(tripleStage).find(row=>row.id===triple.id);
assert.equal(tripleOpt.multiTargetLimit,3);
assert.deepEqual(tripleOpt.targets.map(t=>t.key),['b1','b2','b3','a2']);
const tripleChoice={moveId:triple.id,targetKeys:['b3','b1','b2']};
const triplePreview=previewMapAction(tripleStage,tripleChoice);
assert.deepEqual(triplePreview.targets.map(t=>t.key),tripleChoice.targetKeys);
assert.ok(triplePreview.targets.every(t=>t.damage>0&&!t.requiresOutcome));
assert.ok(new Set(triplePreview.targets.map(t=>t.damage)).size>1,'Each target uses its own loaded defenses');
assert.deepEqual(enemy.report.species,[1],'Archive-backed Helena is Human, so the wearer’s Man Eater applies');
assert.deepEqual(triplePreview.targets.map(t=>t.damage),[3090,4667,3817],'Archive species and distinct defenses are included in the three resolved forecasts');
const tripleHit=resolveMapAction(tripleStage,tripleChoice);
assert.equal(tripleHit.used,true,tripleHit.error);
assert.deepEqual(tripleHit.outcomes.map(t=>t.damage),triplePreview.targets.map(t=>t.damage));
assert.deepEqual(tripleHit.changes.find(t=>t.key==='a1').patch,{ap:22,uses:{[triple.id]:1}});
assert.equal(tripleHit.changes.some(t=>t.key==='a2'),false);
assert.equal(resolveMapAction(tripleStage,{moveId:triple.id,targetKeys:['b1']}).used,true,'Up to three includes just one');
for(const targetKeys of [[],['b1','b1'],['b1','b2','b3','a2'],['b1','a1'],['b4'],['b5']])
  assert.equal(resolveMapAction(tripleStage,{moveId:triple.id,targetKeys}).used,false);
assert.equal(resolveMapAction(tripleStage,{...tripleChoice,tile:{x:1,y:0}}).used,false);
assert.equal(battleActionOptions({...tripleStage,units:[{...tripleUnits[0],report:{...wearer,moves:[{...triple,battle:{...triple.battle,multiTargetVerified:false}}]}},...tripleUnits.slice(1)]})[0].disabled,true);
const multi=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:tripleUnits});
click('Abilities');ability('Christmas Triple Strike');
const chooseTarget=key=>root.all(el=>el.dataset.mapTurnMultiTarget===key)[0];
assert.equal(button('Confirm').disabled,true);
chooseTarget('b1').listeners.click();
chooseTarget('b2').listeners.click();
chooseTarget('a2').listeners.click();
assert.equal(chooseTarget('b3').disabled,true);
assert.match(root.textContent,/Friendly fire/);
click('Remove Ally four');
assert.equal(chooseTarget('b3').disabled,false);
const mapB3=root.all(el=>el.dataset.mapTurnAim&&el.attributes['aria-label']?.includes('Enemy three'))[0];
assert.ok(mapB3,'The battlefield can select the third target');mapB3.listeners.click();
assert.match(root.textContent,/3\/3 selected/);
click('Confirm');
for(const value of triplePreview.targets.map(row=>row.damage))
  assert.match(root.textContent,new RegExp('uses Christmas Triple Strike on Helena: '+value));
click('Undo action');
assert.doesNotMatch(root.textContent,/uses Christmas Triple Strike/);
click('Abilities');ability('Christmas Triple Strike');
assert.equal(button('Confirm').disabled,true,'Undo restores the legal action and clears selected targets');
assert.match(root.textContent,/Uses 2\/2/);
multi.destroy();
console.log('Archived Christmas Triple Strike verifies select up to 3, distinct forecasts, single cost/use, map/keyboard selection and undo.');

const [edward,paine,rinoa,rufus]=await Promise.all([
  archiveMember('UN_FMAM_P_EDWD'),archiveMember('UN_FFX2_P_PAIN'),archiveMember('UN_FF8_P_RINA'),archiveMember('UN_FF7R_P_RFUS')
]);
const stonePillar=command(edward,'Adamantine Pillar Transmutation'),dualSteel=command(paine,'Dual Steel');
assert.equal(stonePillar?.battle.multiTargetVerified,true);
assert.equal(dualSteel?.battle.multiTargetVerified,true,'Nearby eligible commands share the same rule, including before-hit effects');
assert.equal(command(rinoa,'Twin Strike')?.battle?.cast,'pending');
const twinStrike=command(rinoa,'Twin Strike');
assert.equal(twinStrike?.battle?.multiTargetVerified,true);
const twinUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:[
  {...tripleUnits[0],report:{...rinoa,moves:[twinStrike]}},tripleUnits[1],tripleUnits[3]
]});
click('Abilities');ability('Twin Strike');
chooseTarget('b1').listeners.click();chooseTarget('b3').listeners.click();
assert.match(root.textContent,/2\/2 selected/);
click('Begin cast');click('Wait');
assert.ok(button('Resolve Twin Strike'),'Review both targets after the queued cast reaches its tick');
click('Resolve Twin Strike');
assert.equal((root.textContent.match(/uses Twin Strike on/g)??[]).length,2);
twinUI.destroy();

const heldTwinUI=mountMapTurnSimulator(root,{terrain:[...tripleTerrain,tile(0,1),tile(0,2),tile(0,3)],units:[
  {...tripleUnits[0],report:{...rinoa,moves:[twinStrike]}},tripleUnits[1],tripleUnits[3]
]});
click('Abilities');ability('Twin Strike');
chooseTarget('b1').listeners.click();chooseTarget('b3').listeners.click();
click('Begin cast');
const heldMove=root.all(n=>n.dataset.mapTurnMoveTile==='0,3')[0];
assert.ok(heldMove,'The caster can move out of range after beginning the cast');
heldMove.listeners.click();click('Confirm move');
assert.ok(button('Cast on hold')?.disabled);
assert.match(root.textContent,/retargeting is unverified/);
heldTwinUI.destroy();
console.log('Charged multi-select uses the real target picker and resolves both unchanged targets.');
const bombCoin=command(rufus,'Bomb Coin');
assert.equal(bombCoin?.battle?.multiTargetVerified,true);
assert.deepEqual(bombCoin?.battle?.targetMotion,{kind:'push',panels:1});
const bombStage={...tripleStage,terrain:Array.from({length:36},(_,i)=>tile(i%6,Math.floor(i/6))),
  units:[{...tripleUnits[0],x:1,y:1,report:{...rufus,moves:[bombCoin]}},
    {...tripleUnits[1],x:2,y:1,hp:40000,maxHp:40000},{...tripleUnits[3],x:1,y:2,hp:40000,maxHp:40000}]};
const bomb=resolveMapAction(bombStage,{moveId:bombCoin.id,targetKeys:['b1','b3'],hitOutcome:'hit',statusOutcomes:{'b1:stun':'resisted','b3:stun':'landed'}});
assert.ok(bomb.used,bomb.error);
assert.equal(bomb.changes.find(r=>r.key==='b1').patch.status?.stun,undefined);
assert.equal(bomb.changes.find(r=>r.key==='b3').patch.status.stun.turns,1);
assert.deepEqual(bomb.displacements.map(r=>[r.key,r.x,r.y]),[['b1',3,1],['b3',1,3]]);
assert.equal(bomb.changes.find(r=>r.key===bombStage.activeKey).patch.ap,bombStage.units[0].ap-bombCoin.battle.ap);

const edActor={...tripleUnits[0],report:{...edward,moves:[stonePillar]}};
const edUnits=[edActor,...tripleUnits.slice(1)];
const edStage={...tripleStage,units:edUnits};
const edChoice={moveId:stonePillar.id,targetKeys:['b1','b3']};
const edResult=resolveMapAction(edStage,edChoice);
assert.equal(edResult.used,true,edResult.error);
assert.equal(edResult.changes.find(x=>x.key==='a1').patch.ap,50-stonePillar.battle.ap);
assert.deepEqual(edResult.outcomes.filter(x=>x.hit===true).map(x=>x.key),['b1','b3'],'The intervening unit is not hit');
assert.equal(resolveMapAction(edStage,{...edChoice,targetKeys:['b1','b2','b3']}).used,false);
assert.equal(resolveMapAction({...edStage,units:[{...edActor,ap:stonePillar.battle.ap-1},...edUnits.slice(1)]},edChoice).used,false);
const edUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:edUnits});
click('Abilities');ability('Adamantine Pillar Transmutation');
chooseTarget('b1').listeners.click();
chooseTarget('b3').listeners.click();
assert.match(root.textContent,/2\/2 selected/);
click('Confirm');
assert.match(root.textContent,/uses Adamantine Pillar Transmutation/);
edUI.destroy();

const studyMemory=new Map();
globalThis.sessionStorage={getItem:k=>studyMemory.get(k)??null,setItem:(k,v)=>studyMemory.set(k,v),removeItem:k=>studyMemory.delete(k)};
const labConfig={mapName:'Study QA',terrain:[tile(0,0),tile(1,0),tile(0,1),tile(1,1),tile(2,0)],
  units:[{...input.units[0],key:'a1',x:0,y:0,ct:100,agi:100,maxTp:100,tp:100,report:{...tidus,moves:[haste]}},
    {...input.units[1],key:'b1',x:2,y:0,ct:0,agi:50}]};
mountMapTurnSimulator(root,labConfig);
click('Bookmark position');
root.all(n=>n.dataset.mapTurnMoveTile).find(n=>n.dataset.mapTurnMoveTile==='1,0').listeners.click();
click('Confirm move');
click('Save current line');
assert.ok(button('Resume Line 1'));
click('Retry from bookmark');
assert.doesNotMatch(root.all(el=>el.tag==='details'&&el.children[0]?.textContent==='Event log')[0].textContent,/moved to 1, 0/);
root.all(n=>n.dataset.mapTurnMoveTile).find(n=>n.dataset.mapTurnMoveTile==='0,1').listeners.click();
click('Confirm move');
click('Save current line');
assert.ok(button('Resume Line 2'));
const comparisons=root.all(el=>el.attributes['aria-label']==='Battle study comparison')[0];
assert.match(comparisons.textContent,/Line 1/);
assert.match(comparisons.textContent,/Line 2/);
assert.match(comparisons.textContent,/Tile 1, 0/);
assert.match(comparisons.textContent,/Tile 0, 1/);
mountMapTurnSimulator(root,labConfig);
assert.ok(button('Resume Line 2'),'Saved lines survive return to the same battle in this tab');
click('Resume Line 2');
assert.match(root.textContent,/moved to 0, 1/);
click('Retry from bookmark');
click('Abilities');
ability('Hastega');
click('Begin cast');
assert.match(root.textContent,/Buff windows & resources \(1\)/);
assert.match(root.textContent,/Reserved now/);
click('Save current line');
mountMapTurnSimulator(root,labConfig);
assert.match(root.textContent,/Line 3 · Buff windows \(1\)/,'saved practice Windows retain the result tied to this line');
click('Resume Line 3');
assert.match(root.textContent,/begins casting Hastega/);
assert.match(root.textContent,/Hastega is due on tick 3/);
const {createPortableScenario,studyIdentity}=await import(studyURL);
const stored=JSON.parse(studyMemory.get(studyIdentity(labConfig)));
const portableSource={mapKey:'QE_PVP_FRI_0200',roster:{mode:'4'},placements:{a1:'P1',b1:'E1'},selectors:pair.map(x=>x.search)};
const payload=createPortableScenario(portableSource,studyIdentity(labConfig),stored,'4.56');
studyMemory.clear();
mountMapTurnSimulator(root,{...labConfig,portableScenario:payload});
assert.match(root.textContent,/Scenario opened at its bookmark/);
assert.ok(button('Resume Line 3'),'Imported branches survive without session storage');
click('Resume Line 3');
assert.match(root.textContent,/Hastega is due on tick 3/);
assert.equal(studyMemory.size,0,'Import never overwrites the local study');
// Import from the actual Worker-served Map Browser launch dock, with no saved builds.
const fieldData=(name)=>{
  const raw=table.match(new RegExp('data-'+name+'="([^"]*)"'))?.[1];
  assert.ok(raw,'Rendered '+name);
  return raw.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
};
const terrainData=fieldData('friend-map-terrain-model');
const mapData={
  mapName:fieldData('map-name'),mapKey:fieldData('map-key'),mapRelease:fieldData('map-release'),
  mapRules:fieldData('map-rules'),mapEffectCatalog:fieldData('map-effect-catalog')
};
const {canonicalMapTerrain}=await import(terrainModelURL);
const projected=canonicalMapTerrain(JSON.parse(terrainData));
const firstStart=prefix=>[...projected.spawns].find(([k,p])=>k.startsWith(prefix)&&projected.terrain.some(t=>t.x===p.x&&t.y===p.y&&!t.blocked))?.[0];
const scenarioStarts={a1:firstStart('P'),b1:firstStart('E')};
const portableConfig={...buildMapTurnInput({roster,placements:scenarioStarts,reports,...projected,
  mapRules:JSON.parse(mapData.mapRules),mapEffectCatalog:JSON.parse(mapData.mapEffectCatalog)}),mapName:mapData.mapName};
const engine=await import(engineURL),studyModule=await import(studyURL);
const canonicalCheckpoint=studyModule.snapshotStudyState(engine.advanceBattle(engine.createTurnState(portableConfig)));
const canonicalScenario=createPortableScenario({mapKey:mapData.mapKey,roster,placements:scenarioStarts,selectors:pair.map(x=>x.search)},
  studyIdentity(portableConfig),{...stored,checkpoint:canonicalCheckpoint,lines:[],settings:{mode:'map',customEffects:{},manualFacing:false}},mapData.mapRelease);
const fakePanel=new Element('section'), fakeWork=new Element('section'), fakeLaunch=new Element('section');
const benchmarkPicker=new Element('details'),benchmarkRows=new Element('div');
benchmarkPicker.querySelector=()=>benchmarkRows;
const fakeFile=new Element('input'),fakeOpen=new Element('button'),fakeStart=new Element('button'),fakeLink=new Element('a'),fakeHint=new Element('p');
fakePanel.dataset=mapData;fakePanel.scrollIntoView=()=>{};
fakeWork.querySelector=()=>({dataset:{friendMapTerrainModel:terrainData}});
fakeLaunch.querySelector=selector=>({'[data-map-turn-start]':fakeStart,'[role=status]':fakeHint,a:fakeLink,
  '[data-map-scenario-file]':fakeFile,'[data-map-scenario-open]':fakeOpen,'[data-map-benchmarks]':benchmarkPicker})[selector];
const oldDocument=globalThis.document,oldFetch=globalThis.fetch;
globalThis.document={...document,querySelector:selector=>({'[data-map-turn-panel]':fakePanel,'[data-map-turn-launch]':fakeLaunch,'.friend-map-workspace':fakeWork})[selector],
  addEventListener(){}};
globalThis.window={addEventListener(){}};
globalThis.localStorage=store();
globalThis.fetch=path=>get(path);
try{
  await import(data((await asset('map-turn-launch.v90.js'))
    .replace("'./map-turn-modifiers.v1.js'",JSON.stringify(mapModsURL)).replace("'./map-turn-ui.v88.js?forecast-context=2'",JSON.stringify(uiURL))
    .replace("'./matchup-map-handoff.v1.js'",JSON.stringify(handoffURL)).replace("'./map-terrain-projection.v3.js'",JSON.stringify(terrainModelURL))
    .replace("'./map-turn-study.v15.js'",JSON.stringify(studyURL))));
  fakeFile.files=[new Blob([JSON.stringify(canonicalScenario)])];
  await fakeFile.listeners.change();
  assert.equal(fakePanel.hidden,false,fakeHint.textContent);
  assert.equal(fakeWork.hidden,true);
  assert.match(fakePanel.textContent,/Scenario opened at its bookmark/);
  assert.match(fakePanel.textContent,/Bartz/);assert.match(fakePanel.textContent,/Helena/);
  assert.equal(localStorage.getItem(saved),undefined);
  // User-facing controls save a fresh opening; imported replay positions are not saved into it.
  const named=fakePanel.all(n=>n.dataset.benchmarkName)[0];
  named.value='22k tank benchmark';
  fakePanel.all(n=>n.dataset.benchmarkOverride==='b1:maxHp')[0].value='22000';
  fakePanel.all(n=>n.dataset.benchmarkOverride==='b1:hp')[0].value='20010';
  const findButton=(node,label)=>node.all(n=>n.tag==='button'&&n.textContent===label)[0];
  findButton(fakePanel,'Save benchmark').listeners.click();
  assert.match(fakePanel.textContent,/Saved 22k tank benchmark/);
  const preset=studyModule.readOpeningBenchmarks(localStorage)[0];
  assert.equal(Object.hasOwn(preset,'checkpoint'),false,'Benchmark does not carry a battle snapshot');
  assert.equal(Object.hasOwn(preset,'lines'),false);
  assert.deepEqual(preset.overrides,{b1:{maxHp:22000,hp:20010}});
  assert.equal(localStorage.getItem(saved),undefined);
  assert.equal(benchmarkPicker.hidden,false);
  await findButton(benchmarkRows,'22k tank benchmark').listeners.click();
  assert.match(fakePanel.textContent,/Benchmark: 22k tank benchmark/);
  assert.match(fakePanel.textContent,/HP 20,010 \/ 22,000/);
  assert.equal(portableConfig.units[1].maxHp,helena.stats.hp,'Original canonical build remains unchanged');
  fakeFile.files=[new Blob([JSON.stringify(preset)])];
  await fakeFile.listeners.change();
  assert.match(fakePanel.textContent,/HP 20,010 \/ 22,000/);
  assert.deepEqual(studyModule.readOpeningBenchmarks(localStorage),[preset],'Import never saves over the browser benchmark');
  console.log('Map Browser saves, reopens, and imports a named benchmark with the same formation and scenario-only HP override.');

}finally{
  globalThis.document=oldDocument;globalThis.fetch=oldFetch;delete globalThis.window;delete globalThis.localStorage;
}

const practiceConfig={...labConfig,mapName:'Opponent QA',
  units:[{...labConfig.units[0],ct:0,agi:50},{...labConfig.units[1],ct:100,agi:100}]};
mountMapTurnSimulator(root,practiceConfig);
click('Bookmark position');click('Record opponent script');
click('Stay in place');click('Wait');click('Save opponent script');
assert.match(root.textContent,/Opponent script saved/);
click('Retry against script');click('Play opponent step');click('Play opponent step');
assert.match(root.textContent,/Opponent script finished/);
assert.match(root.textContent,/2 \/ 2 scripted steps/);
assert.equal(button('Turn practice Auto on').attributes['aria-pressed'],'false','Auto is opt-in');
click('Turn practice Auto on');
assert.match(root.textContent,/Practice Auto:.*Stays in place/,'after the script, Auto explains its bounded policy');
assert.ok(button('Turn practice Auto off'));
delete globalThis.sessionStorage;
console.log('Battle study UI compares two lines, reloads their save, and resumes a pending charged action.');

// The actual battle view must let users aim directly at a KO ally and resolve Zing.
const zing=command(slime,'Zing');
const reviveUI=mountMapTurnSimulator(root,{terrain:[tile(0,0),tile(1,0),tile(2,0),tile(3,0)],
  units:[
    {...input.units[0],key:'a1',label:'Slime',x:0,y:0,ct:100,agi:100,tp:100,hp:800,maxHp:1000,report:{...slime,moves:[zing]}},
    {...input.units[0],key:'a2',slot:2,label:'Fallen ally',x:1,y:0,ct:0,agi:50,hp:0,maxHp:1000},
    {...input.units[1],key:'b1',x:3,y:0,ct:0,agi:50}
  ]});
click('Abilities');ability('Zing');
const corpseAim=root.all(el=>el.dataset.mapTurnAim&&el.attributes['aria-label']?.startsWith('Target Fallen ally'))[0];
assert.ok(corpseAim,'Zing exposes the corpse on its tile');
assert.ok(root.all(el=>el.dataset.mapTurnPortraitTarget==='a2'&&/KO/.test(el.attributes['aria-label'])).length,'KO ally is in the same in-range portrait picker');
assert.equal(root.all(el=>el.dataset.mapTurnTarget).length,0,'No duplicate targeting dropdown');
corpseAim.listeners.click();
assert.match(root.textContent,/Revives a KO ally at 30% Max HP if successful/);
click('Begin cast');click('Wait');
const reviveRoll=root.all(el=>el.dataset.mapTurnOutcome==='a2')[0];
assert.ok(reviveRoll,'cast waits for a chosen revive outcome');
reviveRoll.value='hit';reviveRoll.listeners.change();
click('Resolve Zing');
assert.match(root.textContent,/Zing revived .* with 300 HP/);
reviveUI.destroy();
console.log('Zing targets a KO ally on the board and resolves the chosen revive outcome.');

const paneMove={...triple,id:'empty-panel-test',name:'Panel Splash',size:'area',
  targeting:{range:{shape:1,minimum:1,radius:2,height:1},area:{shape:0,radius:1,height:1},maxTargets:1},
  battle:{...triple.battle,kind:'damage',targetSide:'enemy',tileAim:true,multiTargetVerified:false}};
const panelUI=mountMapTurnSimulator(root,{terrain:[tile(0,0),tile(1,0),tile(2,0),tile(3,0)],units:[
    {...tripleUnits[0],x:0,y:0,report:{...wearer,moves:[paneMove]}},{...tripleUnits[1],x:3,y:0}]});
click('Abilities');ability('Panel Splash');
assert.equal(root.all(el=>el.dataset.mapTurnPortraitTarget).length,0);
const panel=root.all(el=>el.dataset.mapTurnAim&&el.attributes['aria-label']?.startsWith('Aim at panel at column 2'))[0];
assert.ok(panel,'The empty legal center is targetable');
panel.listeners.click();
assert.equal(button('Confirm').disabled,false);
click('Confirm');
assert.match(root.textContent,/uses Panel Splash/);
panelUI.destroy();

const tifaArchive=await archiveMember('UN_FF7_P_TIFA');
const overpower=command(tifaArchive,'Overpower+');
const emptyApproachUI=mountMapTurnSimulator(root,{terrain:[tile(0,0),tile(1,0),tile(2,0),tile(3,0),tile(4,0),tile(5,0)],units:[
    {...tripleUnits[0],x:0,y:0,ap:50,report:{...tifaArchive,moves:[overpower]}},{...tripleUnits[1],x:5,y:0}]});
click('Abilities');ability('Overpower+');
const emptyApproach=root.all(el=>el.dataset.mapTurnAim&&el.attributes['aria-label']?.startsWith('Aim at panel at column 3'))[0];
assert.ok(emptyApproach,'A legal Overpower+ aim with no recipients is clickable');
emptyApproach.listeners.click();
assert.match(root.textContent,/No units in the selected area/);
assert.match(root.textContent,/Landing panel: column 2, row 0/);
assert.equal(button('Confirm').disabled,false);
click('Confirm');
assert.match(root.textContent,/lands at 2, 0 before Overpower/);
emptyApproachUI.destroy();
console.log('Overpower+ can confirm a targetless relocation in the served Map Browser.');

const yshtolaArchive=await archiveMember('UN_FF14_P_YSTL');
const aetherial=command(yshtolaArchive,'Aetherial Manipulation');
const {validatePracticeScript}=await import(studyURL);
const opponentSeed={units:[{key:'b1',side:'b'}]};
const opponentCtStep={actor:'b1',kind:'action',choice:{moveId:aetherial.id,tile:{x:4,y:0},statusOutcomes:{'shared-ct':'landed'}}};
assert.deepEqual(validatePracticeScript([opponentCtStep],opponentSeed),[opponentCtStep]);
assert.throws(()=>validatePracticeScript([{...opponentCtStep,choice:{...opponentCtStep.choice,statusOutcomes:{'shared-ct':'automatic'}}}],opponentSeed),/Invalid opponent step/);

const exactLandingUI=mountMapTurnSimulator(root,{terrain:[tile(0,0),tile(1,0),tile(2,0),tile(3,0),tile(4,0),tile(4,1),tile(5,0)],units:[
    {...tripleUnits[0],x:0,y:0,tp:55,maxTp:100,report:{...yshtolaArchive,moves:[aetherial]}},
    {...tripleUnits[1],x:5,y:0}]});
click('Abilities');ability('Aetherial Manipulation');
const exactPanel=root.all(el=>el.dataset.mapTurnAim&&el.attributes['aria-label']?.startsWith('Aim at panel at column 4'))[0];
assert.ok(exactPanel,'The exact empty landing panel is available without another ally');
exactPanel.listeners.click();
assert.match(root.textContent,/Landing panel: column 4, row 0/);
assert.match(root.textContent,/One 50% roll for the whole area: \+25 CT/);
assert.equal(button('Confirm').disabled,true);
const sharedPick=root.all(el=>el.dataset.mapTurnSharedCt==='true');
assert.equal(sharedPick.length,1);
sharedPick[0].value='landed';sharedPick[0].listeners.change();
assert.equal(button('Confirm').disabled,false);
click('Confirm');
assert.match(root.textContent,/lands at 4, 0 before Aetherial Manipulation/);
assert.match(root.textContent,/CT \+25%/);
exactLandingUI.destroy();
console.log('The served Map Browser requires and commits one shared CT choice at the exact landing panel.');



const selfMove={...haste,id:'self-move-test',name:'Self Haste',
  battle:{...haste.battle,targetSide:'self',cast:'instant',castSpeed:0}};
const selfUI=mountMapTurnSimulator(root,{terrain:[tile(0,0),tile(1,0),tile(2,0),tile(3,0)],units:[
    {...input.units[0],key:'a1',x:0,y:0,ct:100,agi:100,tp:100,maxTp:100,report:{...tidus,moves:[selfMove]}},
    {...input.units[1],key:'b1',x:3,y:0,ct:0,agi:50}]});
click('Abilities');ability('Self Haste');
const newDestination=root.all(el=>el.dataset.mapTurnMoveTile==='1,0')[0];assert.ok(newDestination);
newDestination.listeners.click();
assert.ok(root.all(el=>el.dataset.mapTurnAim&&el.attributes['aria-label']?.includes('column 1')&&el.attributes['aria-pressed']==='true').length,
  'Self stays selected on the planned destination');
click('Confirm');
assert.match(root.textContent,/Self Haste → Bartz: haste 3T/);
selfUI.destroy();
console.log('Battle UI confirms an empty splash panel and preserves self targeting after a movement preview.');

const nineS=await archiveMember('UN_NIER_P_N9TS');
const neural=command(nineS,'Neural Hacking');
assert.deepEqual(neural.battle.postHitBarrier,{op:'grant-barrier',timing:'on-resolve',scope:'physical',reduction:50,hits:3,recipient:'caster'});
const barrierActor={...make(nineS,'a1','a',0,0),ap:32,maxAp:nineS.stats.ap};
const barrierEnemy={...enemy,hp:12000,maxHp:12000};
const barrierStage={...stage,units:[barrierActor,barrierEnemy]};
const neuralAim={moveId:neural.id,targetKey:'b1',hitOutcome:'hit'};
assert.match(previewMapAction(barrierStage,neuralAim).effect,/50% physical damage reduction for 3 hits/);
const neuralHit=resolveMapAction(barrierStage,neuralAim);
assert.equal(neuralHit.used,true);
const nineSChanged=neuralHit.changes.find(row=>row.key==='a1').patch;
assert.equal(nineSChanged.ap,4);
assert.deepEqual(nineSChanged.status.barrier,{scope:'physical',reduction:50,hits:3});
assert.ok(neuralHit.outcomes.some(row=>row.key==='b1'&&row.damage>0));
assert.match(neuralHit.log.join(' '),/unmodeled persistent/,'other effects are still unconfirmed');
const missed=resolveMapAction(barrierStage,{...neuralAim,hitOutcome:'miss'});
assert.deepEqual(missed.changes.find(x=>x.key==='a1').patch.status?.barrier,{scope:'physical',reduction:50,hits:3});
const previous={scope:'all',reduction:25,hits:2};
const hasBarrier={...barrierStage,units:[{...barrierActor,status:{barrier:previous}},barrierEnemy]};
const preserved=resolveMapAction(hasBarrier,neuralAim);
assert.ok(preserved.outcomes.some(row=>row.key==='b1'&&row.damage>0),'unknown replacement does not suppress legal damage');
assert.deepEqual(preserved.changes.find(row=>row.key==='a1').patch.status.barriers,{
  all:previous,physical:{scope:'physical',reduction:50,hits:3}});
const oldPhysical={...previous,scope:'physical'};
const matching={...barrierStage,units:[{...barrierActor,status:{barrier:oldPhysical}},barrierEnemy]};
const oneLane=resolveMapAction(matching,neuralAim);
assert.ok(oneLane.outcomes.some(row=>row.key==='b1'&&row.damage>0));
assert.equal(oneLane.changes.find(row=>row.key==='a1').patch.status?.barrier?.reduction??oldPhysical.reduction,25);
assert.match(oneLane.log.join(' '),/replacement is unverified/);
const alternative=await archiveMember('UN_LW_P_RAMD_01');
const judgment=command(alternative,"Holy Night's Judgment");
assert.equal(judgment.battle.postHitBarrier.scope,'all','a separate archived kit resolves through the same reader');
assert.equal(judgment.battle.postHitBarrier.reduction,100);
console.log('Damage-then-self-barrier applies to caster, does not change AP costs, and preserves separate or matching existing barriers.');

// Party scope and barrier scope are independent. Use equipped, served archive
// records to test caster-only, party-area and a targeted ally barrier.
const [agrias,warrior,joker,aerith]=await Promise.all([
  archiveMember('UN_FFT_P_AGRA'),archiveMember('UN_FF1_P_WROL'),archiveMember('UN_PRS5_P_JOKR'),archiveMember('UN_FF7_P_AERT')
]);
const boko=command(bartz,"Boko's Protection"),royalProtection=command(agrias,"Royal Guard's Protection"),familiar=command(aerith,'Protective Familiar');
const shield=command(warrior,'Invincible Shield'),protect=command(joker,'We Have to Survive!');
assert.equal(boko?.battle?.effectsFullyModeled,true);
assert.equal(protect?.battle?.effectsFullyModeled,true);
for(const [move,recipient,reduction] of [[boko,'caster',70],[royalProtection,'affected',35],[shield,'affected',50]]){
  assert.ok(move?.battle?.effectsPlan?.some(step=>step.op==='grant-barrier'&&step.recipient===recipient&&step.reduction===reduction),move?.name);
}
const partyStage=(member,move)=>({...stage,units:[
  {...make(member,'a1','a',0,0),report:{...member,moves:[move]}},
  make(snow,'a2','a',1,0),make(snow,'a3','a',1,1),make(helena,'b1','b',0,1)
],terrain:[tile(0,0),tile(1,0),tile(1,1,4),tile(0,1)]});
const bokoStage=partyStage(bartz,boko);
const bokoAction={moveId:boko.id,targetKey:'a1'};
const bokoPreview=previewMapAction(bokoStage,bokoAction);
assert.ok(bokoPreview.targets.find(x=>x.key==='a1').buffEffects.some(s=>s.includes('70% physical')));
assert.ok(bokoPreview.targets.find(x=>x.key==='a2').buffEffects.some(s=>s.includes('Area Attack Res')));
assert.ok(bokoPreview.targets.find(x=>x.key==='a2').buffEffects.every(s=>!s.includes('Barrier')));
const bokoResult=resolveMapAction(bokoStage,bokoAction);
assert.equal(bokoResult.used,true,bokoResult.error);
const bokoByUnit=new Map(bokoResult.changes.map(({key,patch})=>[key,patch]));
assert.deepEqual(bokoByUnit.get('a1').status.barrier,{scope:'physical',reduction:70,hits:3});
assert.equal(bokoByUnit.get('a1').tp,50-boko.battle.tp);
assert.equal(bokoByUnit.get('a1').uses[boko.id],1);
assert.equal(bokoByUnit.get('a2').status.barrier,undefined);
assert.equal(bokoByUnit.has('a3'),false);
assert.equal(bokoByUnit.has('b1'),false);
const familiarStage=partyStage(aerith,familiar);
const familiarAim={moveId:familiar.id,targetKey:'a1'};
assert.equal(battleActionOptions(familiarStage).find(row=>row.id===familiar.id).reason,'');
const familiarResult=resolveMapAction(familiarStage,familiarAim);
assert.equal(familiarResult.used,true,familiarResult.error);
assert.equal(familiarResult.changes.some(row=>row.key==='a3'||row.key==='b1'),false,
  'Square area support still excludes tall allies and hostile targets');
const fStage=partyStage(agrias,royalProtection),fAction={moveId:royalProtection.id,targetKey:'a1'};
const fResult=resolveMapAction(fStage,fAction);
assert.equal(fResult.used,true,fResult.error);
assert.deepEqual(fResult.changes.filter(x=>x.patch.status?.barrier).map(x=>x.key).sort(),['a1','a2']);
assert.ok(fResult.changes.every(x=>x.patch.status?.barrier?.scope==='magical'));
const barrierFixture=(active)=>({...fStage,units:fStage.units.map(u=>u.key==='a2'?{...u,status:active.turns?{'map-timed-barrier:magical':active}:{barrier:active}}:u)});
const weaker=resolveMapAction(barrierFixture({scope:'magical',reduction:25,hits:2}),fAction);
assert.equal(weaker.used,true,weaker.error);
assert.deepEqual(weaker.changes.find(x=>x.key==='a2').patch.status.barrier,fResult.changes.find(x=>x.key==='a2').patch.status.barrier);
const stronger=resolveMapAction(barrierFixture({scope:'magical',reduction:85,hits:2}),fAction);
assert.equal(stronger.used,true,stronger.error);
assert.equal(stronger.changes.find(x=>x.key==='a2'),undefined,'a stronger comparable barrier survives');
for(const active of [{scope:'magical',reduction:35,hits:2},{scope:'magical',reduction:25,turns:2}]){
 const rejected=resolveMapAction(barrierFixture(active),fAction);
 assert.equal(rejected.used,false);
 assert.match(rejected.error,/Replacing an active barrier/);
 assert.equal(rejected.changes?.length??0,0);
}
const shStage=partyStage(warrior,shield);
const shResult=resolveMapAction(shStage,{moveId:shield.id,targetKey:'a2'});
assert.equal(shResult.used,true,shResult.error);
assert.deepEqual(shResult.changes.filter(x=>x.patch.status?.barrier).map(x=>x.key),['a2']);
assert.equal(resolveMapAction(shStage,{moveId:shield.id,targetKey:'b1'}).used,false);
console.log('Party barriers: caster rider, affected allies, targeted ally, range, preview, costs and atomic replacement hold all passed.');

// The same equipped Critical Damage total feeds Damage Calculator and Map Browser.
const edCalc=(await (await get('/party-formation?unit=UN_FMAM_P_EDWD&mode=4&view=damage-inputs')).json()).attackers[0];
assert.deepEqual(edward.criticalDamage,edCalc.criticalDamage);
assert.equal(edward.criticalDamage.capAssumed,true);
const critForecast=previewMapAction(edStage,edChoice);
assert.ok(critForecast.targets.every(row=>row.criticalDamage>row.damage));
const critChoice={...edChoice,hitOutcomes:{b1:'critical',b3:'hit'}};
const critResult=resolveMapAction(edStage,critChoice);
assert.ok(critResult.used,critResult.error);
assert.deepEqual(critResult.outcomes.filter(row=>row.hit===true).map(({key,damage,critical})=>[key,damage,critical??false]),[
  ['b1',critForecast.targets[0].criticalDamage,true],['b3',critForecast.targets[1].damage,false]
]);
assert.equal(critResult.changes.find(x=>x.key==='b1').patch.hp,critForecast.targets[0].criticalEndingHp);
assert.deepEqual(critResult.changes.find(x=>x.key==='a1').patch,edResult.changes.find(x=>x.key==='a1').patch);
assert.match(critResult.log.join(' '),/critical damage/);
const unknownCrit={...edStage,units:[{...edActor,report:{...edActor.report,criticalDamage:undefined}},...edUnits.slice(1)]};
assert.equal(previewMapAction(unknownCrit,edChoice).targets[0].criticalDamage,undefined);
assert.equal(resolveMapAction(unknownCrit,critChoice).used,false);
const mutedCritUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:edUnits});
click('Abilities');ability('Adamantine Pillar Transmutation');
chooseTarget('b1').listeners.click();
const critSelect=root.all(n=>n.dataset.mapTurnOutcome==='b1')[0];
assert.ok(critSelect,'Guaranteed Hit also allows an optional critical declaration');
assert.match(critSelect.textContent,/Critical hit/);
critSelect.value='critical';critSelect.listeners.change();
click('Confirm');
assert.match(root.textContent,/critical damage/);
mutedCritUI.destroy();
console.log('Manual criticals: shared standing bonus, per-target damage, HP changes, one cost, missing-data refusal and guaranteed-hit UI passed.');
const violetArchive=await archiveMember('UN_PRS5_P_VOLT');
const pose=violetArchive.mapMoves.find(move=>move.id==='SK_PRS5_VOLT_S_3');
assert.ok(pose?.battle?.manualMultiHitCritical);
const multiCritUI=mountMapTurnSimulator(root,{terrain:[tile(0,0),tile(1,0),tile(2,0)],units:[
  {...tripleUnits[0],x:0,y:0,ct:100,ap:80,report:{...violetArchive,moves:[pose]}},
  {...tripleUnits[1],x:1,y:0,ct:0}
]});
click('Abilities');ability(pose.name);root.all(n=>n.dataset.mapTurnPortraitTarget==='b1')[0].listeners.click();
const poseOutcome=root.all(n=>n.dataset.mapTurnOutcome==='b1')[0];
poseOutcome.value='hit';poseOutcome.listeners.change();
const secondCritical=root.all(n=>n.dataset.mapCriticalHit==='b1:2')[0];
assert.ok(secondCritical,'The second hit is selectable independently');
secondCritical.checked=true;secondCritical.listeners.change();
assert.equal(root.all(n=>n.dataset.mapCriticalHit==='b1:2')[0].checked,true);
assert.equal(root.all(n=>n.dataset.mapCriticalHit==='b1:1')[0].checked,false);
click('Confirm');
assert.match(root.textContent,/critical damage/);
multiCritUI.destroy();
assert.doesNotThrow(()=>studyModule.validatePracticeScript([{kind:'action',actor:'b1',choice:{moveId:pose.id,hitOutcomes:{a1:'critical:2'}}}],{units:[{key:'b1',side:'b'}]}));
console.log('Violet’s actual three-hit attack accepts a second-hit critical in the served UI and replay schema.');
// Confusion can select an enemy only reachable after moving, even when an
// ally is already in basic attack range. The selected target stays locked.
const confusedBasic={...pose,id:'qa-confused-basic',name:'Attack',hits:1,guaranteedHit:true,
  targeting:{range:{shape:1,radius:1,minimum:1,height:1}},
  battle:{...pose.battle,manualMultiHitCritical:false,normal:true,ap:0,tp:0,uses:null}};
const confusionUI=mountMapTurnSimulator(root,{terrain:[tile(0,0),tile(1,0),tile(2,0),tile(3,0),tile(0,1)],units:[
  {...tripleUnits[0],key:'a1',label:'Confused Violet',x:0,y:0,ct:100,move:2,status:{confusion:{turns:3,controlOrder:1}},report:{...violetArchive,moves:[confusedBasic]}},
  {...tripleUnits[0],key:'a2',label:'Near ally',x:0,y:1,ct:0},
  {...tripleUnits[1],key:'b1',label:'Far enemy',x:3,y:0,ct:0}
]});
const rng=Math.random;
try{Math.random=()=>.75;click('Roll Confusion target');}finally{Math.random=rng;}
assert.match(root.textContent,/Selected target: Far enemy/);
assert.equal(root.all(el=>el.dataset.mapTurnPortraitTarget==='a2').length,0);
assert.ok(root.all(el=>el.dataset.mapTurnPortraitTarget==='b1').length);
assert.match(root.textContent,/From column 2, row 0/);
click('Confirm');
assert.match(root.textContent,/Confused Violet moved to 2, 0/);
assert.match(root.textContent,/uses Attack on Helena/);
confusionUI.destroy();
console.log('Confusion UI rolls once, locks the chosen target, and moves before a real basic attack.');
const chargedCritMove={...tutorial,battle:{...tutorial.battle,manualCritical:true}};
const chargedCritCaster={...castAfter.units[0],report:{...castAfter.units[0].report,moves:[chargedCritMove],
  criticalDamage:{raw:60,effective:60,cap:100,capAssumed:true}}};
const chargedCritStage={...castAfter,units:[chargedCritCaster,...castAfter.units.slice(1)]};
const chargedCrit=resolvePendingMapCast(chargedCritStage,spellStart.cast,{hitOutcomes:{b1:'critical'}});
assert.equal(chargedCrit.used,true);
assert.equal(chargedCrit.outcomes[0].critical,true);
assert.ok(chargedCrit.outcomes[0].damage>spellHit.outcomes[0].damage);
assert.equal(chargedCrit.changes.find(x=>x.key==='a1').patch.tp,undefined,'No TP is paid a second time at resolution');

const cloud=await archiveMember('UN_FF7_P_CLUD');
const megaSlash=cloud.mapMoves.find(x=>x.id==='SK_FF7_EC_CLUD_A_01B');
const centeredUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:[
  {...tripleUnits[0],report:{...cloud,moves:[megaSlash]}},...tripleUnits.slice(1)
]});
click('Abilities');ability('Mega Slash');
assert.match(root.textContent,/Review enemies around caster · Mega Slash/);
assert.match(root.textContent,/Centered on caster/);
assert.equal(root.all(n=>n.dataset.mapTurnPortraitTarget==='a1').length,0,'Caster should not be presented as a damage recipient');
assert.equal(root.all(n=>n.dataset.mapTurnOutcome==='b1').length,1);
const megaResult=root.all(n=>n.dataset.mapTurnOutcome==='b1')[0];megaResult.value='hit';megaResult.listeners.change();
for(const select of root.all(n=>n.dataset.mapTurnOutcome)){select.value='hit';select.listeners.change();}
click('Confirm');assert.match(root.textContent,/uses Mega Slash on/);
assert.doesNotMatch(root.textContent,/Friendly fire/);
centeredUI.destroy();
console.log('Caster-centered attacks auto-aim, show enemy outcomes, and confirm without a second target selection.');

const mustadio=await archiveMember('UN_FFT_P_MSTD');
const legShot=command(mustadio,'Leg Shot');
assert.equal(legShot?.battle.manualStatus?.name,'Immobilize');
const limbUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:[
  {...tripleUnits[0],report:{...mustadio,moves:[legShot]}},tripleUnits[3]
]});
click('Abilities');ability('Leg Shot');
const limbTarget=root.all(n=>n.dataset.mapTurnPortraitTarget==='b3')[0];
assert.ok(limbTarget);limbTarget.listeners.click();
const limbHit=root.all(n=>n.dataset.mapTurnOutcome==='b3')[0];
assert.ok(limbHit);limbHit.value='hit';limbHit.listeners.change();
const limbProc=root.all(n=>n.dataset.mapTurnStatusOutcome==='b3')[0];
assert.ok(limbProc);assert.ok(button('Confirm').disabled);
limbProc.value='landed';limbProc.listeners.change();
click('Confirm');
assert.match(root.textContent,/is Immobilized for 3 turns/);
limbUI.destroy();
console.log('Leg Shot requires separate hit and Immobilize choices through the real Map Browser UI.');
const psaro=await archiveMember('UN_DQTC_P_PSAR');
const falcon=command(psaro,'Falcon Slash');
const guards={'map-stat:debuff-res':{delta:30,turns:3,name:'Debuff Resistance'}};
const debuffUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:[
  {...tripleUnits[0],report:{...psaro,moves:[falcon]}},
  {...tripleUnits[3],x:1,hp:10000,maxHp:10000,status:guards}
]});
click('Abilities');ability('Falcon Slash');
root.all(n=>n.dataset.mapTurnPortraitTarget==='b3')[0].listeners.click();
const statHit=root.all(n=>n.dataset.mapTurnOutcome==='b3')[0];
assert.ok(statHit);statHit.value='hit';statHit.listeners.change();
const statProc=root.all(n=>n.dataset.mapTurnStatOutcome?.startsWith('b3:stat-down:after:'))[0];
assert.ok(statProc);assert.match(root.textContent,/70% · on hit/);assert.ok(button('Confirm').disabled);
statProc.value='resisted';statProc.listeners.change();
click('Confirm');assert.match(root.textContent,/resisted .* on hit/);
debuffUI.destroy();
console.log('Stat debuffs use a separate Landed/Resisted choice after the hit outcome in the real battle UI.');
const directUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:[
  {...tripleUnits[0],tp:100,report:{...prompto,moves:[starshell]}},
  {...tripleUnits[3],x:2,hp:10000,maxHp:10000,status:guards}
]});
click('Abilities');ability('Starshell');
const directTarget=root.all(n=>n.dataset.mapTurnPortraitTarget==='b3')[0];
assert.ok(directTarget);directTarget.listeners.click();
assert.equal(root.all(n=>n.dataset.mapTurnOutcome==='b3').length,0,'TP stat command does not ask for an attack roll');
assert.equal(root.all(n=>n.dataset.mapTurnStatOutcome?.startsWith('b3:stat-down:resolve:')).length,2);
assert.ok(button('Confirm').disabled);
let directStatus=root.all(n=>n.dataset.mapTurnStatOutcome?.startsWith('b3:stat-down:resolve:'))[0];
directStatus.value='landed';directStatus.listeners.change();
directStatus=root.all(n=>n.dataset.mapTurnStatOutcome?.startsWith('b3:stat-down:resolve:'))[1];
directStatus.value='resisted';directStatus.listeners.change();
assert.equal(button('Confirm').disabled,false);
click('Confirm');assert.match(root.textContent,/resisted .* on resolve/);
directUI.destroy();
console.log('A hostile no-damage TP command exposes independent stat resistance choices without an attack roll.');



const armShot=command(mustadio,'Arm Shot');
assert.equal(armShot?.battle.manualStatus?.name,'Disable');
const armUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:[
  {...tripleUnits[0],report:{...mustadio,moves:[armShot]}},tripleUnits[3]
]});
click('Abilities');ability('Arm Shot');
const armTarget=root.all(n=>n.dataset.mapTurnPortraitTarget==='b3')[0];
assert.ok(armTarget);armTarget.listeners.click();
const armHit=root.all(n=>n.dataset.mapTurnOutcome==='b3')[0];
assert.ok(armHit);armHit.value='hit';armHit.listeners.change();
const armProc=root.all(n=>n.dataset.mapTurnStatusOutcome==='b3')[0];
assert.ok(armProc);assert.ok(button('Confirm').disabled);
armProc.value='landed';armProc.listeners.change();
click('Confirm');assert.match(root.textContent,/is Disabled for 3 turns/);
armUI.destroy();
console.log('Arm Shot requires separate hit and Disable choices through the real Map Browser UI.');

const slowPaine=await archiveMember('UN_FFX2_P_PAIN');
const slowDelay=command(slowPaine,'Delay Attack');
assert.equal(slowDelay?.battle.manualStatus?.name,'Slow');
const slowUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:[
  {...tripleUnits[0],report:{...slowPaine,moves:[slowDelay]}},tripleUnits[3]
]});
click('Abilities');ability('Delay Attack');
const slowTarget=root.all(n=>n.dataset.mapTurnPortraitTarget==='b3')[0];
assert.ok(slowTarget);slowTarget.listeners.click();
const slowHit=root.all(n=>n.dataset.mapTurnOutcome==='b3')[0];
assert.ok(slowHit);slowHit.value='hit';slowHit.listeners.change();
const slowProc=root.all(n=>n.dataset.mapTurnStatusOutcome==='b3')[0];
assert.ok(slowProc);assert.ok(button('Confirm').disabled);
slowProc.value='landed';slowProc.listeners.change();
click('Confirm');assert.match(root.textContent,/is Slowed for 3 turns/);
assert.match(root.textContent,/CT fills half as fast/);
slowUI.destroy();
console.log('Delay Attack applies Slow through the real Map Browser UI.');

const apVinera=await archiveMember('UN_LW_P_VNLA','&subjob=JB_LW_ASS_DARK');
const apMove=command(apVinera,'Seize AP');
assert.equal(apMove?.battle.resourceDrain,'ap');
const apUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:[
  {...tripleUnits[0],ap:36,maxAp:100,report:{...apVinera,moves:[apMove]}},
  {...tripleUnits[3],x:2,y:0,ap:0,maxAp:100,report:{...tripleUnits[3].report,element:apVinera.element}}
]});
click('Abilities');ability('Seize AP');
const apTarget=root.all(n=>n.dataset.mapTurnPortraitTarget==='b3')[0];
assert.ok(apTarget);apTarget.listeners.click();
assert.match(root.textContent,/target −0 AP · caster \+25 AP after cost/);
const apHit=root.all(n=>n.dataset.mapTurnOutcome==='b3')[0];
assert.ok(apHit);apHit.value='hit';apHit.listeners.change();
click('Confirm');assert.match(root.textContent,/Seize AP: .* loses 0 AP; .* restores/);
apUI.destroy();
console.log('Seize AP uses the real Map Browser action picker and leaves HP untouched.');

const king=await archiveMember('UN_FF15_P_NCTT');
const kingPower=command(king,'Power of the True King');
const kingHitMove=king.mapMoves.find(m=>/^Warp-Strike\+?$/.test(m.name));
const kingChild=(kingPower.battle.effectsPlan??[]).concat(kingPower.battle.postEventPlan??[]).find(r=>r.op==='grant-follow-up');
assert.equal(kingChild?.command?.id,'SK_FF15_NCTT_S_2_AD_B');
const followUpUI=mountMapTurnSimulator(root,{terrain:tripleTerrain,units:[
  {...tripleUnits[0],status:{'map-follow-up:personal':{lane:'personal',turns:3,command:kingChild.command}},report:{...king,moves:[kingHitMove]}},
  {...tripleUnits[3],x:2,y:0,hp:40000,maxHp:40000,status:guards}
]});
click('Abilities');ability(kingHitMove.name);
const kingTarget=root.all(n=>n.dataset.mapTurnPortraitTarget==='b3')[0];
assert.ok(kingTarget);kingTarget.listeners.click();
assert.equal(root.all(n=>n.dataset.mapTurnFollowUpOutcome).length,0,'the follow-up is not guaranteed before the primary outcome');
const kingHit=root.all(n=>n.dataset.mapTurnOutcome==='b3')[0];
assert.ok(kingHit);kingHit.value='hit';kingHit.listeners.change();
const kingRoll=root.all(n=>n.dataset.mapTurnFollowUpOutcome)[0];
assert.ok(kingRoll);assert.match(root.textContent,/follow-up → .*70%/);
assert.equal(button('Confirm').disabled,true);
kingRoll.value='resisted';kingRoll.listeners.change();
assert.equal(button('Confirm').disabled,false);
click('Confirm');
assert.match(root.textContent,/resisted .*before .* follow-up/);
assert.match(root.textContent,/follows up on/);
followUpUI.destroy();
console.log('Real Map Browser UI asks for the child’s resistance outcome before charging the action.');

const [faris,veritas]=await Promise.all([archiveMember('UN_FF5_P_FRIS'),archiveMember('UN_LW_P_VRAS')]);
const onslaught=faris.mapMoves.find(m=>m.id==='SK_FF5_EC_FRIS_C_01B');
const eraser=veritas.mapMoves.find(m=>m.id==='SK_LW_EC_VRAS_C_01C');
const board=Array.from({length:49},(_,i)=>tile(i%7,Math.floor(i/7)));
const bodyAt=(report,key,side,x,y,status={})=>({...make(report,key,side,x,y),hp:5000,maxHp:10000,maxAp:100,ap:90,maxTp:120,tp:120,status,facing:'east'});
const healthyEnemy={...bodyAt(snow,'enemy','b',3,2),hp:60000,maxHp:60000};
const farisActor=bodyAt(faris,'faris','a',2,2);
const near=bodyAt(snow,'near','a',2,3), far=bodyAt(snow,'far','a',2,5);
const curse=bodyAt(snow,'curse','a',0,2,{curse:{turns:2}});
const highAlly=bodyAt(snow,'high','a',1,2);
const pirateStage={activeKey:'faris',phase:'action',terrain:board.map(t=>t.x===1&&t.y===2?{...t,z:2}:t),units:[farisActor,near,far,curse,highAlly,healthyEnemy]};
assert.equal(onslaught?.battle.sequence?.[0]?.executable,true);
assert.equal(onslaught.battle.effectsFullyModeled,true);
assert.equal(onslaught.battle.verifiedSerialDispatch,'SKE_FF5_EC_FRIS_C_01B');
assert.equal(onslaught.accuracyBonus,30);
assert.equal(eraser.battle.effectsFullyModeled,true);
assert.equal(eraser.battle.verifiedSerialDispatch,'SKE_LW_VRAS_M_1');
assert.equal(eraser.battle.hpDrainPercent,50);
assert.deepEqual(eraser.battle.preDamageCasterStats.map(x=>[x.key,x.amount,x.turns]),[['area-pen',30,3]]);
assert.deepEqual(eraser.battle.preHitElementDebuffs.map(x=>[x.key,x.amount,x.turns]),[['esh',-25,3]]);
assert.deepEqual(eraser.battle.impactAilments.map(x=>[x.key,x.potency,x.turns]),[['poison',15,3]]);
const pirateResult=resolveMapAction(pirateStage,{moveId:onslaught.id,targetKey:'enemy',hitOutcome:'hit'});
assert.equal(pirateResult.used,true,pirateResult.error);
const patch=(r,k)=>r.changes.find(x=>x.key===k)?.patch;
assert.deepEqual([patch(pirateResult,'faris').ap,patch(pirateResult,'faris').hp,patch(pirateResult,'faris').uses[onslaught.id]],
  [Math.min(100,farisActor.ap-onslaught.battle.ap+10),7000,1]);
const primaryDamage=key=>pirateResult.outcomes.find(x=>x.key===key&&x.hit&&x.damage>0)?.damage??0;
assert.equal(pirateResult.outcomes.find(x=>x.key==='near'&&x.healed>0)?.healed,2000);
assert.equal(patch(pirateResult,'near')?.hp,7000-primaryDamage('near'),
  'the child heal is applied after damage to an ally caught by the primary attack');
assert.equal(patch(pirateResult,'near')?.ap,undefined);
assert.equal(patch(pirateResult,'far'),undefined);
assert.equal(patch(pirateResult,'curse')?.hp,5000-primaryDamage('curse'));
assert.equal(patch(pirateResult,'high'),undefined);
assert.equal(pirateResult.outcomes.some(x=>x.key==='enemy'&&x.healed>0),false);
console.log('Pirate Onslaught runs the child heal around the caster and restores AP only to Faris.');

const hostileStatus={blind:{turns:3},immobilize:{turns:3},berserk:{turns:3},slow:{turns:3},
  'map-stat:def:down':{delta:-30,turns:3},'map-stat:atk':{delta:25,turns:3}};
const cleanseStage={activeKey:'veritas',phase:'action',terrain:board,units:[
  bodyAt(veritas,'veritas','a',2,2),{...healthyEnemy,x:4,status:hostileStatus},
  {...near,status:hostileStatus},{...far,x:6,y:6,status:hostileStatus}]};
assert.equal(eraser?.battle.sequence?.[0]?.executable,true);
const eraserAction={moveId:eraser.id,targetKey:'enemy',hitOutcome:'miss'};
const chooseAlly=resolveMapAction(cleanseStage,eraserAction);
assert.equal(chooseAlly.used,false);
assert.deepEqual(chooseAlly.changes,[]);
assert.deepEqual(chooseAlly.awaitingSequence?.targets.map(t=>t.key).sort(),['near','veritas'],chooseAlly.error);
for(const sequenceTargetKey of ['enemy','far'])
  assert.equal(resolveMapAction(cleanseStage,{...eraserAction,sequenceTargetKey}).used,false);
const healedAlly=resolveMapAction(cleanseStage,{...eraserAction,sequenceTargetKey:'near'});
assert.equal(healedAlly.used,true,healedAlly.error);
const afterCleanse=patch(healedAlly,'near').status;
assert.deepEqual(Object.keys(afterCleanse).sort(),['map-stat:atk','slow']);
assert.equal(patch(healedAlly,'enemy')?.status?.blind??hostileStatus.blind,hostileStatus.blind);
assert.equal(patch(healedAlly,'far'),undefined);
assert.equal(patch(healedAlly,'veritas').uses[eraser.id],1);
assert.equal(patch(healedAlly,'veritas').ap,58);
assert.equal(patch(healedAlly,'veritas').status['map-stat:area-pen'].turns,3);
assert.equal(patch(healedAlly,'enemy').status['map-stat:esh:down'].delta,-25);
assert.equal(patch(healedAlly,'enemy').status.poison,undefined,'a miss cannot apply Poison');
assert.equal(patch(healedAlly,'veritas').hp,undefined,'no HP absorbs from a miss');
const eraserActor=cleanseStage.units[0];
const tank={...cleanseStage.units[1],report:{...healthyEnemy.report,
  stats:{...healthyEnemy.report.stats,aar:50,esh:50,fai:97}}};
const hitStage={...cleanseStage,units:[{...eraserActor,report:{...eraserActor.report,stats:{...eraserActor.report.stats,fai:97}}},
  tank,...cleanseStage.units.slice(2)]};
const hitEraser={...eraserAction,hitOutcome:'hit',sequenceTargetKey:'near',statusOutcomes:{'enemy:poison':'landed'}};
const eraserHitResult=resolveMapAction(hitStage,hitEraser);
assert.equal(eraserHitResult.used,true,eraserHitResult.error);
const eraserDamage=r=>r.outcomes.find(row=>row.key==='enemy'&&row.damage>0)?.damage;
assert.ok(eraserDamage(eraserHitResult)>0);
assert.equal(patch(eraserHitResult,'veritas').hp,Math.min(10000,5000+Math.floor(eraserDamage(eraserHitResult)/2)));
assert.deepEqual([patch(eraserHitResult,'enemy').status.poison?.turns,patch(eraserHitResult,'enemy').status.poison?.potency],[3,15]);
const resistedEraser=resolveMapAction(hitStage,{...hitEraser,statusOutcomes:{'enemy:poison':'resisted'}});
assert.equal(resistedEraser.used,true,resistedEraser.error);
assert.equal(patch(resistedEraser,'enemy').status.poison,undefined);
assert.equal(eraserDamage(resistedEraser),eraserDamage(eraserHitResult));
const noPierce={...eraser,selfPiercing:{},battle:{...eraser.battle,preDamageCasterStats:[]}};
const noPierceState={...hitStage,units:hitStage.units.map((u,i)=>i===0?{...u,report:{...u.report,moves:[noPierce]}}:u)};
assert.ok(eraserDamage(eraserHitResult)>eraserDamage(resolveMapAction(noPierceState,hitEraser)),
  'timed piercing affects the attack granting it, not only subsequent attacks');
const timedState=engine.createTurnState({terrain:board,units:hitStage.units.map(u=>({...u,...patch(eraserHitResult,u.key),agi:100,ct:100,move:3,jump:2}))});
const ward=u=>u.status?.['map-stat:area-pen'];
let timed=timedState;
for(const duration of [2,1,0]){
  timed=engine.finishFacing({...timed,activeKey:'veritas',phase:'facing',acted:true,statusTouched:[]},'east');
  assert.equal(ward(timed.units.find(u=>u.key==='veritas'))?.turns??0,duration);
}
const poisoned=timedState.units.find(u=>u.key==='enemy');
const endPoison=engine.finishFacing({...timedState,activeKey:'enemy',phase:'facing',statusTouched:[]},'west').units.find(u=>u.key==='enemy');
assert.equal(endPoison.hp,poisoned.hp-Math.floor(poisoned.maxHp*.15));
assert.equal(endPoison.status.poison.turns,2);
console.log('Saint Eraser uses piercing and Light Res before damage, absorbs half its damage, and resolves separate on-hit Poison and cleanse.');

console.log('Photolysis cleanses only its separately selected in-range ally after the first action, including on a missed attack.');
const photolysisUI=mountMapTurnSimulator(root,{terrain:board,units:cleanseStage.units.map(u=>({...u,ct:u.key==='veritas'?120:0,agi:100,move:3,jump:2,
  ...(u.key==='veritas'?{report:{...veritas,moves:[eraser]}}:{})}))});
click('Abilities');ability('Saint Eraser');
const eraserTarget=root.all(n=>n.dataset.mapTurnPortraitTarget==='enemy')[0];
assert.ok(eraserTarget);eraserTarget.listeners.click();
const eraserHit=root.all(n=>n.dataset.mapTurnOutcome==='enemy')[0];
assert.ok(eraserHit);eraserHit.value='miss';eraserHit.listeners.change();
const photolysisPicker=root.all(n=>n.dataset.mapTurnSequenceTarget)[0];
assert.ok(photolysisPicker);assert.equal(button('Confirm').disabled,true);
photolysisPicker.value='near';photolysisPicker.listeners.change();
assert.equal(button('Confirm').disabled,false);
click('Confirm');assert.match(root.textContent,/Photolysis → .* Removed (?:Blind|Immobilize|Berserk)/);
photolysisUI.destroy();
console.log('The served Map Browser asks for the child’s ally before it commits the attack.');

// Exercise the other absorption path on a shared subjob, not just Saint
// Eraser's personal Sequence. Cleanse precedes damage, then actual dealt
// damage funds the archived 30% transfer; Curse is not a stat debuff.
const paladin=await archiveMember('UN_LW_P_BRWL','&subjob=JB_LW_PLD_DARK');
const cross=paladin.mapMoves.find(move=>move.id==='SK_LW_PLD_S_7_SUB');
assert.equal(cross.battle.effectsFullyModeled,true);
assert.equal(cross.battle.hpDrainPercent,30);
const crossActor=bodyAt(paladin,'paladin','a',2,2,{'map-stat:atk:down':{delta:-30,turns:3}});
const crossStage={activeKey:'paladin',phase:'action',terrain:board,units:[crossActor,{...healthyEnemy,x:3,y:2}]};
const crossHit={moveId:cross.id,targetKey:'paladin',hitOutcome:'hit'};
const crossed=resolveMapAction(crossStage,crossHit);
assert.equal(crossed.used,true,crossed.error);
const crossDamage=crossed.outcomes.find(x=>x.key==='enemy'&&x.damage>0)?.damage;
assert.ok(crossDamage>0);
assert.equal(patch(crossed,'paladin').hp,Math.min(10000,5000+Math.floor(crossDamage*.3)));
assert.equal(patch(crossed,'paladin').status['map-stat:atk:down'],undefined);
const cursedStage={...crossStage,units:[{...crossActor,status:{...crossActor.status,curse:{turns:2}}},crossStage.units[1]]};
const cursedCross=resolveMapAction(cursedStage,crossHit);
assert.equal(cursedCross.used,true,cursedCross.error);
assert.equal(patch(cursedCross,'paladin').hp,undefined);
assert.equal(patch(cursedCross,'paladin').status.curse.turns,2);
console.log('Paladin subjob Saintly Cross cleanses before the hit and restores 30% of damage dealt unless Cursed.');

const dagger=await archiveMember('UN_FF9_P_DAGR');
const megaflare=dagger.mapMoves.find(move=>move.id==='SK_FF9_EC_DAGR_C_01B');
assert.equal(megaflare.battle.sequence[0].plan.castSpeed,280);
const chargedUnits=[
  {...bodyAt(dagger,'dagger','a',2,2),report:{...dagger,moves:dagger.mapMoves,battle:{...dagger.battle,castTime:{attack:0,support:0}}}},bodyAt(snow,'locked','a',2,3),
  bodyAt(snow,'old-side','a',2,4),bodyAt(snow,'new-side','a',6,5),
  {...healthyEnemy,x:4,y:2}
].map(u=>({...u,ct:u.key==='dagger'?100:0,agi:60,move:3,jump:2}));
const setup=engine.createTurnState({terrain:board,units:chargedUnits});
const original={...setup,phase:'action',activeKey:'dagger',turnStartCt:100};
const parent=prepareMapCast(original,{moveId:megaflare.id,targetKey:'enemy'});
assert.equal(parent.used,true,parent.error);
const reservedParent=engine.beginMapCast(original,parent);
assert.equal(reservedParent.units[0].ap,54);
assert.equal(reservedParent.units[0].uses[megaflare.id],1);
const parentWindow=engine.advanceBattle(engine.finishFacing(reservedParent,'east'));
assert.equal(parentWindow.phase,'cast');
const parentCast=engine.activeMapCast(parentWindow);
const missedParent={hitOutcome:'miss'};
const missingChild=resolvePendingMapCast(parentWindow,parentCast,missedParent);
assert.equal(missingChild.used,false);
assert.deepEqual(missingChild.changes,[]);
assert.ok(missingChild.awaitingSequence.targets.some(row=>row.key==='locked'));
assert.equal(resolvePendingMapCast(parentWindow,parentCast,{...missedParent,sequenceTargetKey:'enemy'}).used,false);
const queuedChild=resolvePendingMapCast(parentWindow,parentCast,{...missedParent,sequenceTargetKey:'locked'});
assert.equal(queuedChild.used,true,queuedChild.error);
const between=engine.finishMapCast(parentWindow,queuedChild);
assert.equal(between.casting.length,1);
assert.equal(between.casting[0].sequence,true);
assert.equal(between.casting[0].action.targetKey,'locked');
assert.equal(between.casting[0].dueTick-parentWindow.tick,4);
assert.equal(between.units.find(u=>u.key==='locked').hp,5000,'the child is not immediate');
assert.equal(between.units[0].ap,54);
assert.equal(between.units[0].uses[megaflare.id],1);
const relocated={...between,units:between.units.map(u=>u.key==='locked'?{...u,x:6,y:6}:u)};
const restored=studyModule.restoreStudyState(setup,studyModule.snapshotStudyState(relocated));
assert.equal(restored.casting[0].action.targetKey,'locked');
assert.throws(()=>studyModule.restoreStudyState(setup,{...studyModule.snapshotStudyState(relocated),casting:[
  {...relocated.casting[0],castSpeed:999}
]}),/no longer matches/);
const childWindow=engine.advanceBattle(restored);
assert.equal(childWindow.phase,'cast');
const child=engine.activeMapCast(childWindow);
const childTargets=previewPendingMapCast(childWindow,child).targets.map(t=>t.key).sort();
assert.deepEqual(childTargets,['locked','new-side']);
const cura=resolvePendingMapCast(childWindow,child);
assert.equal(cura.used,true,cura.error);
const finalCura=engine.finishMapCast(childWindow,cura);
assert.equal(finalCura.casting.length,0);
for(const key of ['locked','new-side'])assert.ok(finalCura.units.find(u=>u.key===key).hp>5000,key);
assert.equal(finalCura.units.find(u=>u.key==='old-side').hp,5000);
assert.deepEqual([finalCura.units[0].ap,finalCura.units[0].uses[megaflare.id]],[54,1]);
const deadLocked={...childWindow,units:childWindow.units.map(u=>u.key==='locked'?{...u,hp:0}:u)};
assert.equal(resolvePendingMapCast(deadLocked,child).fizzle,true);
assert.deepEqual(resolvePendingMapCast(deadLocked,child).changes,[]);
console.log('Charged Sequence: miss still queues, Cura tracks its ally, splash centers at impact, and snapshots round-trip without another payment.');

const holiday=await archiveMember('UN_LW_P_EXIA_02');
const presents=holiday.mapMoves.find(move=>move.id==='SK_LW_EXIA_02_M_2B');
assert.equal(presents.battle.sequence[0].plan.allowSelf,false);
assert.deepEqual(presents.battle.sequence[0].plan.effects.map(step=>step.op),['restore-resource','apply-timed']);
const holidayField={activeKey:'exia',phase:'action',terrain:board,units:[
  bodyAt(holiday,'exia','a',2,2),{...near,ap:70},{...healthyEnemy,x:4,y:2}
]};
const openPresent={moveId:presents.id,targetKey:'enemy',targetKeys:['enemy'],hitOutcome:'miss'};
const noSelfPresent=resolveMapAction(holidayField,{...openPresent,sequenceTargetKey:'exia'});
assert.equal(noSelfPresent.used,false);
assert.deepEqual(noSelfPresent.awaitingSequence?.targets.map(r=>r.key),['near']);
assert.deepEqual(noSelfPresent.changes,[]);
const presentsResult=resolveMapAction(holidayField,{...openPresent,sequenceTargetKey:'near'});
assert.equal(presentsResult.used,true,presentsResult.error);
assert.equal(patch(presentsResult,'near').ap,85);
assert.equal(patch(presentsResult,'near').status.haste,2);
assert.equal(patch(presentsResult,'exia').status?.haste,undefined);
assert.equal(patch(presentsResult,'exia').ap,90-presents.battle.ap);
const loneHoliday={...holidayField,units:holidayField.units.filter(x=>x.key!=='near')};
const skippedPresents=resolveMapAction(loneHoliday,openPresent);
assert.equal(skippedPresents.used,true,skippedPresents.error);
assert.equal(patch(skippedPresents,'exia').status?.haste,undefined);
assert.equal(patch(skippedPresents,'exia').ap,90-presents.battle.ap);
console.log('Exia’s Presents grants AP and Haste only to another selected ally, even on a miss, and skips if alone.');

for(const [unitId,moveId,speed,expect] of [
  ['UN_LW_P_VRWB','SK_LW_VRWB_EN_A_01',320,{ct:55}],
  ['UN_LW_P_NICL','SK_LW_EC_NICL_C_01B',320,{ct:55,ap:85}],
  ['UN_LW_P_NICL','SK_LW_NICL_M_2',360,{physical:20,turns:3}]
]){
  const kit=await archiveMember(unitId), parentMove=kit.mapMoves.find(m=>m.id===moveId);
  assert.equal(parentMove?.battle.sequence?.[0]?.plan?.castSpeed,speed,moveId);
  const caster=bodyAt(kit,'caster','a',0,1),locked={...near,x:6,y:6,ct:40,ap:70};
  const field={terrain:board,units:[caster,locked,healthyEnemy],activeKey:'caster',phase:'cast'};
  const record={sequence:true,casterKey:caster.key,moveId,castSpeed:speed,action:{moveId,targetKey:'near'}};
  const released=resolvePendingMapCast(field,record);
  assert.equal(released.used,true,released.error);
  assert.equal(released.fizzle,undefined);
  const affected=patch(released,'near');
  if(expect.ct)assert.equal(affected.ct,expect.ct);
  if(expect.ap)assert.equal(affected.ap,expect.ap);
  if(expect.physical){
    assert.equal(affected.status['map-stat:physical-dr'].delta,expect.physical);
    assert.equal(affected.status['map-stat:physical-dr'].turns,expect.turns);
  }
  assert.equal(patch(released,'caster'),undefined);
}
console.log('Overflow, Teachings of Vivacity and Teachings of Impenetrability each resolve the archived effect only on the locked ally.');

const [a2,grosso,lotus]=await Promise.all([archiveMember('UN_NIER_P_N2TA'),archiveMember('UN_LW_P_GRSO'),
  archiveMember('UN_LW_P_FINA_02','&subjob=JB_LW_MDA_SHINE')]);
for(const [kit,id,kind] of [[faris,'SK_FF5_FRIS_M_2','roar'],[a2,'SK_NIER_EC_N2TA_C_01B','repair'],
  [grosso,'SK_LW_MDA_M_1','drain'],[lotus,'SK_LW_MDA_M_1_SUB','drain']]){
  const move=kit.mapMoves.find(m=>m.id===id);
  assert.equal(move?.battle.sequence?.[0]?.executable,true,id);
  assert.equal(move.battle.sequence[0].plan.allowSelf,false,id);
  const actor=bodyAt(kit,'actor','a',2,2);
  const eligible=bodyAt(snow,'eligible','a',2,3), outsider=bodyAt(snow,'outsider','a',0,6);
  const aim={moveId:id,targetKey:'enemy',hitOutcome:'miss'};
  const stage={activeKey:'actor',phase:'action',terrain:board,units:[actor,eligible,outsider,{...healthyEnemy,x:4,y:2}]};
  const select=resolveMapAction(stage,aim);
  assert.deepEqual(select.awaitingSequence?.targets.map(t=>t.key),['eligible'],select.error);
  assert.deepEqual(select.changes,[]);
  for(const bad of ['actor','enemy','outsider'])
    assert.equal(resolveMapAction(stage,{...aim,sequenceTargetKey:bad}).used,false,bad);
  const withBoth=resolveMapAction(stage,{...aim,sequenceTargetKey:'eligible'});
  assert.equal(withBoth.used,true,withBoth.error);
  assert.equal(patch(withBoth,'actor').ap,90-move.battle.ap);
  assert.equal(patch(withBoth,'actor').uses[id],1);
  assert.equal(patch(withBoth,'outsider'),undefined);
  if(kind==='repair'){
    for(const key of ['actor','eligible'])assert.equal(patch(withBoth,key).hp,8000);
    const cursed={...stage,units:stage.units.map(u=>u.key==='eligible'?{...u,status:{curse:{turns:2}}}:u)};
    const result=resolveMapAction(cursed,{...aim,sequenceTargetKey:'eligible'});
    assert.equal(patch(result,'actor').hp,8000);
    assert.equal(patch(result,'eligible').hp,5000);
  }else if(kind==='roar'){
    for(const u of [actor,eligible]){
      const result={...u,...patch(withBoth,u.key)};
      for(const [name,pc] of [['atk',40],['mag',40]]){
        const delta=effectiveReport(result).stats[name]-effectiveReport(u).stats[name];
        assert.equal(delta,Math.floor(u.report.basicStats[name]*pc/100));
      }
      assert.equal(result.status['map-stat:reaction-block'].delta,50);
      assert.equal(result.status['map-stat:reaction-block'].turns,3);
    }
  }else{
    assert.equal(move.battle.effectsFullyModeled,true);
    assert.ok(!move.battle.unmodeledEffects?.includes('bestowed HP Absorption'));
    for(const key of ['actor','eligible']){
      assert.equal(patch(withBoth,key).status['map-stat:def-pen'].delta,40);
      assert.equal(patch(withBoth,key).status['map-stat:spr-pen'].turns,1);
      assert.equal(patch(withBoth,key).status['map-hp-absorb'].rate,30);
      assert.equal(patch(withBoth,key).status['map-hp-absorb'].turns,1);
    }
    const picked=patch(withBoth,'eligible').status;
    for(const [i,innate] of [0,20,50].entries()){
      const id='fixture-absorb-'+i;
      const attack={...move,id,battle:{...move.battle,hpDrainPercent:innate,sequence:[]}};
      const base={...bodyAt(kit,'eligible','a',2,3),hp:2500,report:{...kit,moves:[attack]},ct:100,agi:80,move:3,jump:2};
      const foe={...healthyEnemy,x:3,y:3,ct:0,agi:50,move:3,jump:2};
      const setup=engine.createTurnState({terrain:board,units:[base,foe]});
      const execute=(status={},hp=2500,hitOutcome='hit')=>{
        const field={...setup,activeKey:'eligible',phase:'action',units:[{...setup.units[0],status,hp},setup.units[1]]};
        const result=resolveMapAction(field,{moveId:id,targetKey:foe.key,hitOutcome});
        assert.equal(result.used,true,result.error);
        return {field,result};
      };
      const {field,result}=execute(picked);
      const damage=result.outcomes.find(x=>x.key===foe.key&&x.damage>0)?.damage;
      assert.ok(damage>0);
      assert.equal(patch(result,'eligible').hp,Math.min(10000,2500+Math.floor(damage*Math.max(30,innate)/100)));
      assert.equal(patch(execute(picked,9999).result,'eligible').hp,10000);
      assert.equal(patch(execute({...picked,curse:{turns:2}}).result,'eligible').hp,undefined);
      assert.equal(patch(execute(picked,2500,'miss').result,'eligible').hp,undefined);
      const finish=engine.finishFacing(engine.applyActionResult(field,result),'east');
      assert.equal(finish.units[0].status['map-hp-absorb'],undefined,'expiry on recipient’s next turn end');
      const expired=execute(finish.units[0].status).result;
      const expiredDamage=expired.outcomes.find(x=>x.key===foe.key&&x.damage>0)?.damage;
      assert.ok(expiredDamage>0);
      assert.equal(patch(expired,'eligible').hp,innate?Math.min(10000,2500+Math.floor(expiredDamage*innate/100)):undefined);
    }
  }
  const none={...stage,units:stage.units.filter(x=>x.key!=='eligible')};
  const skipped=resolveMapAction(none,aim);
  assert.equal(skipped.used,true,skipped.error);
  assert.equal(patch(skipped,'actor').uses[id],1);
  assert.equal(patch(skipped,'actor').ap,90-move.battle.ap);
  assert.equal(patch(skipped,'actor').hp,undefined);
  assert.ok(!patch(skipped,'actor').status?.['map-stat:reaction-block']);
  assert.ok(!patch(skipped,'actor').status?.['map-stat:def-pen']||kind==='repair',
    'the child never grants the caster’s share when only the caster is eligible');
}
console.log('The gated Sequence handles both confirmed recipients, rejects invalid child picks, and skips both shares if no other ally is eligible.');
