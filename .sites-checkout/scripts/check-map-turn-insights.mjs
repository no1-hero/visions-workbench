import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mapTurnInsightModel,renderMapTurnInsights} from '../worker/map-turn-insights.js';

const active={key:'a1',side:'a',slot:1,label:'Attacker',hp:170,maxHp:250,ap:12,tp:30};
const ko={key:'a2',side:'a',label:'Fallen ally',hp:0,maxHp:120};
const boss={key:'b1',side:'b',slot:1,label:'Defender',hp:190,maxHp:250,status:{barrier:{hits:2,reduction:50}}};
const survivor={key:'b2',side:'b',slot:2,label:'Guard',hp:210,maxHp:250,status:{courage:{turns:3},reraise:true,barrier:false}};
const missing={key:'b3',side:'b',label:'Unknown HP'};
const state={activeKey:active.key,units:[boss,survivor,active,ko]};
const lethal={key:boss.key,damage:200,endingHp:0,hitChance:100,requiresOutcome:true};
const unresolved={key:survivor.key,hitChance:null,requiresOutcome:true,forecastError:'Survival effect this simulator does not resolve.'};
const rows=[lethal,unresolved,{key:'no-such-unit',hitChance:90}];
const input=JSON.stringify({state,rows});
const {teams,forecasts}=mapTurnInsightModel(state,active,rows);
assert.deepEqual(teams.map(t=>[t.name,t.standing,t.hp,t.maxHp]),[['Player',1,170,370],['Opponent',2,400,500]]);
assert.equal(teams[0].members[0].active,true);
assert.deepEqual(forecasts.map(f=>f.outcome),['KO if it hits','Survival effect unresolved']);
assert.deepEqual(forecasts[0].unit.defenses,['Barrier · 50% reduction · 2 hits']);
assert.deepEqual(forecasts[1].unit.defenses,['Courage','Reraise']);
assert.equal(forecasts[0].guaranteed,false,'100% estimated is not the Guaranteed Hit rule');
assert.equal(mapTurnInsightModel(state,active,[{...lethal,requiresOutcome:false}]).forecasts[0].outcome,'Modeled KO');
assert.equal(mapTurnInsightModel(state,active,[{...lethal,hitChance:null}]).forecasts[0].outcome,'KO if it hits');
assert.match(mapTurnInsightModel(state,active,[{...lethal,hitChance:0}]).forecasts[0].outcome,/0% estimated/);
assert.equal(mapTurnInsightModel(state,active,[{...lethal,key:survivor.key}]).forecasts[0].outcome,'Survival effect unresolved');
assert.equal(mapTurnInsightModel(state,active,[{...lethal,key:survivor.key,survival:null}]).forecasts[0].outcome,'KO if it hits');
assert.equal(mapTurnInsightModel(state,active,[{...lethal,key:survivor.key,endingHp:1,survival:'courage'}]).forecasts[0].outcome,'Courage: survives at 1 HP if it hits');
assert.equal(mapTurnInsightModel(state,active,[{...lethal,key:survivor.key,endingHp:50,survival:'reraise',requiresOutcome:false}]).forecasts[0].outcome,'Reraise: returns at 50 HP');
assert.equal(mapTurnInsightModel(state,active,[{...lethal,damage:100,endingHp:90}]).forecasts[0].outcome,'Survives this hit');
assert.equal(mapTurnInsightModel(state,active,[{key:boss.key,requiresOutcome:false}]).forecasts[0].guaranteed,false);
assert.equal(mapTurnInsightModel({units:[missing]},null,[]).teams[0].hp,null);
assert.equal(JSON.stringify({state,rows}),input,'insights never mutate simulator input');

class Element{
  constructor(tag){this.tag=tag;this.dataset={};this.children=[];this.attributes={};this.events={};this.textContent='';}
  append(...children){this.children.push(...children);}
  setAttribute(key,value){this.attributes[key]=value;}
  addEventListener(name,handler){this.events[name]=handler;}
  get text(){return [this.textContent,...this.children.map(child=>child.text)].join(' ');}
  descendants(){return [this,...this.children.flatMap(child=>child.descendants())];}
}
const old=globalThis.document;
globalThis.document={createElement:tag=>new Element(tag)};
try{
  let focus;
  const view=renderMapTurnInsights(state,active,rows,(key,element)=>focus={key,element});
  assert.match(view.text,/Team health\s+Player · 1\/2 standing 170 \/ 370 HP/);
  assert.match(view.text,/HP on hit: 190 → 0/);
  assert.match(view.text,/200 damage on hit · 100% estimated hit/);
  assert.doesNotMatch(view.text,/Guaranteed Hit/);
  assert.match(view.text,/Survival effect unresolved.*Survival effect this simulator does not resolve/);
  const choice=view.descendants().find(el=>el.dataset.mapInsightUnit===boss.key);
  assert.equal(choice.attributes['aria-label'],'Focus Defender, Opponent slot 1');
  choice.events.click();
  assert.deepEqual(focus,{key:'b1',element:choice});
  const result=renderMapTurnInsights(state,active,[{...lethal,requiresOutcome:false}],null,{showTeams:false});
  assert.doesNotMatch(result.text,/Team health/);
  assert.match(result.text,/Modeled KO.*Guaranteed Hit/);
  assert.equal(result.descendants().filter(el=>el.tag==='button').length,0);
}finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
const temp=await mkdtemp(join(tmpdir(),'map-insights-'));
try{
  const read=name=>readFile(new URL('../worker/'+name,import.meta.url),'utf8');
  await writeFile(join(temp,'package.json'),'{"type":"module"}');
  const calc=await Promise.all(['damage-conditional.js','damage-target-effect-rules.js','unit-build-presets.js','matchup-lab.js','damage-calc.js'].map(read));
  await writeFile(join(temp,'damage-calc.map-parity-v3.js'),calc.join('\n'));
  for(const name of ['battle-calculators.js','battle-critical-math.js','calculator-inputs.js','map-turn-actions.js'])
    await writeFile(join(temp,name),await read(name));
  const {previewMapAction}=await import(pathToFileURL(join(temp,'map-turn-actions.js')));
  const move={id:'slash',name:'Slash',mode:'physical',formulaKnown:true,baseStat:'atk',weights:[0,0,0],hits:1,
    attackType:1,element:0,modifier:100,size:'unit',guaranteedHit:true,
    battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:13,tp:0,uses:2},
    targeting:{range:{shape:1,minimum:1,radius:2,height:1},area:{shape:null,radius:null,height:null}}};
  const src={...active,x:0,y:0,ap:20,report:{stats:{hp:250,atk:100,brv:97,dex:100,luk:100,hit:0},moves:[move]}};
  const dst={...boss,x:1,y:0,hp:100,facing:'west',status:{},report:{stats:{hp:250,def:0,asl:0,uar:0,spd:60,luk:100,avd:0}}};
  const sim={activeKey:src.key,terrain:[{x:0,y:0,z:0},{x:1,y:0,z:0}],phase:'action',units:[src,dst]};
  const scenario=previewMapAction(sim,{moveId:'slash',targetKey:dst.key});
  assert.equal(scenario.error,undefined);
  assert.equal(mapTurnInsightModel(sim,src,scenario.targets).forecasts[0].outcome,'Modeled KO');
  const protectedSim={...sim,units:[src,{...dst,status:{reraise:true}}]};
  const protectedPreview=previewMapAction(protectedSim,{moveId:'slash',targetKey:dst.key});
  assert.match(protectedPreview.targets[0].forecastError,/Reraise.*restored HP/);
  assert.equal(mapTurnInsightModel(protectedSim,src,protectedPreview.targets).forecasts[0].outcome,'Survival effect unresolved');
}finally{await rm(temp,{recursive:true,force:true});}
console.log('Simulator insights preserve battle state, distinguish KO certainty, and render readable health/defense rows.');
