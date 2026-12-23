import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const source=await (await get('/damage-calc.win-conditions-v1.js')).text();
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const engine=await import(data(source));
const handoffResponse=await get('/matchup-map-handoff.v1.js');
assert.equal(handoffResponse.status,200);
const handoffSource=data(await handoffResponse.text());
const handoff=await import(handoffSource);
const calculatorInputs=data(await (await get('/calculator-inputs.js')).text());
const turnApi=data((await (await get('/turn-calculator.js')).text()).replace("'./calculator-inputs.js'",JSON.stringify(calculatorInputs)));
const project=await import(data((await (await get('/formation-matchup.v10.js')).text())
  .replace("'/turn-calculator.js'",JSON.stringify(turnApi))
  .replace("'/damage-calc.forecast-assumptions-v1.js'",JSON.stringify(data(source)))
  .replace("'/matchup-map-handoff.v1.js'",JSON.stringify(handoffSource))));
const page=await (await get('/matchup-lab')).text();
assert.match(page,/Pick my units/);
assert.match(page,/Build a team for me/);
assert.doesNotMatch(page,/Try a sample matchup/);
const roster=(await (await get('/party-formation?view=matchup-opponent-roster')).json()).units;
assert.ok(roster.length>100);
const mont=roster.find(u=>u.id==='UN_LW_P_MONT'), cloud=roster.find(u=>u.id==='UN_FF7AC_P_CLUD');
assert.ok(mont&&cloud);
const generated=project.buildPracticeStarter(roster);
assert.equal(generated.units.length,3);
assert.equal(new Set(generated.units.map(u=>u.id)).size,3);
assert.ok(generated.units.every(u=>u.groups.includes(generated.group)));
assert.deepEqual(project.buildPracticeStarter([{id:'only', groups:['Solo']}]),null);
assert.ok(!roster.some(u=>/hollow knight|hornet|silksong/i.test(u.name)));
const report=async (units,mode)=>{
 const search=new URLSearchParams(project.practiceFormationSearch(units,mode));
 assert.equal(search.get('vision-mastery'),'0');
 search.set('view','damage-inputs');search.set('mode',mode);
 const result=await get('/party-formation?'+search);
 assert.equal(result.status,200);
 const body=await result.json();
 assert.deepEqual(body.attackers.map(u=>u.id),units.map(u=>u.id));
 assert.ok(body.attackers.every(u=>!u.approximateLoadout));
 return body.attackers;
};
for(const mode of ['1','4']){
 const [a,b]=await Promise.all([report([cloud],mode),report([mont,...generated.units.filter(u=>u.id!==mont.id).slice(0,2)],mode)]);
 const result=a[0].moves.map(move=>project.matchupMove(a[0],b[0],move,{hit:100,damage:15000,defenses:true,facing:'front',rank:'damage'})).find(row=>row?.damage>0);
 assert.ok(result?.damage>0);
 const [first,third]=generated.units.filter((_,i)=>i!==1);
 await report([first,third],mode);
 console.log(mode,cloud.name,'vs',mont.name,result.move.name,result.damage, 'and edited starter round trip',first.name,third.name);
}
console.log('Both choices, public roster, one-unit forecast, shared job group, edited ordered slots and both modes verified.');
