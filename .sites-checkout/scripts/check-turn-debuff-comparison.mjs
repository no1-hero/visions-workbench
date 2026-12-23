import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const read=p=>readFile('worker/'+p,'utf8');
const ct=mod((await read('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await read('calculator-inputs.js')))));
const {compareDamageTempo,forecastDamageTempo}=await import(mod((await read('damage-tempo.js')).replace("'./turn-calculator.js'",JSON.stringify(ct))));
const base=(agi,start)=>({agi,start,status:'normal',spend:100});
const pair=[base(120,0),base(100,0)];
const withAgi=compareDamageTempo(pair,[],{kind:'agi',amount:30,target:0},{carry:true});
assert.equal(withAgi.before.turns[0].unit,0);
assert.equal(withAgi.after.turns[0].unit,1);
assert.deepEqual([withAgi.beforeAgi,withAgi.afterAgi],[120,90]);
assert.deepEqual(withAgi.before,forecastDamageTempo(pair));
assert.equal(pair[0].agi,120);
const ready=[base(100,90),base(100,70)];
for(const [u,actor,target] of [[ready,0,1],[[...ready].reverse(),1,0]]){
 const result=compareDamageTempo(u,[],{kind:'ct-percent',amount:20,actor,target,turn:1});
 assert.equal(result.effect.detail,'80 → 64 CT');
 assert.ok(result.next.find(r=>r.unit===target).after>result.next.find(r=>r.unit===target).before);
}
const point=compareDamageTempo(ready,[],{kind:'ct',amount:20,actor:0,target:1,turn:1});
assert.equal(point.effect.detail,'80 → 60 CT');
const afterStop=compareDamageTempo(ready,[{kind:'stop',actor:0,target:1,turn:1,duration:30}],{kind:'ct-percent',amount:20,actor:0,target:1,turn:1});
assert.equal(afterStop.effect.detail,'Blocked by Stop');
assert.deepEqual(afterStop.before.turns,afterStop.after.turns);
const late=compareDamageTempo(ready,[],{kind:'ct',amount:20,actor:0,target:1,turn:9});
assert.equal(late.effect,null);assert.equal(late.source,null);
assert.equal(compareDamageTempo(pair,[],{kind:'agi',amount:120,target:0}),null);
console.log('AGI flips the opener; current CT 80 → 64 in both directions vs. 80 → 60 for points; Stop and out-of-window handled.');
