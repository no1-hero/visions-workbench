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
const store=()=>{const m=new Map();return {setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k)};};
const local=store(),session=store();
const practice={name:'Edited opponent',search:'?unit=UN_FF5_P_BATZ&p2-unit=UN_LW_P_MONT&vision-mastery=0',practice:true};
const companion={name:'Current Formation',search:'?unit=UN_LW_P_HLNA_03',live:true};
const pair=[practice,companion];
const load=async row=>{
 const q=new URLSearchParams(row.search);
 for(const [k,v] of Object.entries({mode:'4',view:'damage-inputs',battle:'map'}))q.set(k,v);
 const r=await get('/party-formation?'+q);assert.equal(r.status,200);return r.json();
};
const initial=await Promise.all(pair.map(load));
assert.ok(handoff.writeMatchupMapHandoff(session,pair,{a:initial[0].attackers,b:initial[1].attackers},'4'));
const roster=handoff.readMatchupMapHandoff(session);
assert.ok(handoff.writeMapTurnSources(session,pair,'4'));
const source=readMapTurnSources(session,local,roster);
assert.deepEqual(source.map(row=>row.search),pair.map(row=>row.search));
const bad=structuredClone(roster);
bad.sides.a.units[1].id='UN_FF4_P_KAIN';
assert.equal(readMapTurnSources(session,local,bad),null);
assert.equal(handoff.writeMapTurnSources(session,[{...practice,search:practice.search+'&gear1=bad'},companion],'4'),false);
assert.equal(handoff.mapPracticeSlots('?unit=UN_FF5_P_BATZ&unit=UN_LW_P_MONT&vision-mastery=0','4'),null);
assert.equal(handoff.mapPracticeSlots('?p4-unit=UN_FF5_P_BATZ&vision-mastery=0','4'),null);
const scenario={v:1,mode:'4',map:'QE_PVP_FRI_0200',pair};
assert.ok(handoff.writeMatchupScenario(session,scenario));
assert.equal(handoff.readMatchupScenario(session,scenario.map).pair[0].practice,true);
assert.equal(local.getItem('visions-workshop:formation-templates:v1'),undefined);
const reports=await Promise.all(source.map(load));
const terrain=[{x:0,y:0,z:0},{x:1,y:1,z:0},{x:2,y:1,z:0}];
const placements={a1:'P1',a2:'P2',b1:'E1'};
assert.equal(mapTurnReadiness({roster,placements},true).ready,true);
const input=buildMapTurnInput({roster,placements,terrain,reports,spawns:new Map(Object.values(placements).map((key,i)=>[key,terrain[i]]))});
assert.deepEqual(input.units.map(u=>u.report.id),['UN_FF5_P_BATZ','UN_LW_P_MONT','UN_LW_P_HLNA_03']);
const calc=data(await asset('damage-calc.map-parity-v4.js'));
const {resolveMapAction}=await import(data((await asset('map-turn-actions.v79.js')).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc)).replace("'./battle-calculators.js'",JSON.stringify(healingURL))));
const mont=input.units[1],normal=mont.report.moves.find(move=>move.battle?.normal);
const strike=resolveMapAction({activeKey:'a2',phase:'action',units:input.units,terrain},{moveId:normal.id,targetKey:'b1',hitOutcome:'hit'});
assert.equal(strike.used,true,strike.error);
assert.ok(strike.outcomes.some(row=>row.key==='b1'&&row.damage>0));
console.log('Frozen edited Mont slot executes a real Map attack; exact-map metadata, tamper rejection and no save writes passed.');
