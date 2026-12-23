import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
let context={URLSearchParams};
runInNewContext(await readFile(new URL('../worker/workshop-stat-rules.js',import.meta.url),'utf8')+
  '\nparse=workshopStatRules;',context);
const f=rule=>context.parse(rule,['spd','luk','atk','avd']);
assert.equal(f('agi >= 5 and (luck >= 10 or atk > 30)').match({spd:5,luk:10,atk:0}),true);
assert.equal(f('AGI >= 5 and (Luck >= 10 or ATK > 30)').match({spd:4,luk:30,atk:99}),false);
assert.equal(f('evasion missing OR NOT (evasion >= 5)').match({}),true);
assert.equal(f('accuracy >= 5').match({hit:8}),false);
assert.match(f('accuracy >= 5').error,/Unknown stat/);
assert.equal(f('agi != 0').match({}),false);
assert.equal(f('luk >= -2.5').match({luk:-2.5}),true);
for(const syntax of ['agi >= ','(aki=10','agi > 9 or', 'agi=3 agi=4','agi====10','constructor=1','agi=1;window.open()', 'agi>=1 '.repeat(90)]){
  const parsed=f(syntax);assert.ok(parsed.error,syntax);assert.equal(parsed.match({spd:12,luk:30}),false,syntax);
}
const {default:worker}=await import('../dist/server/index.js');
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const standardRule='(AGI >= 1 OR Luck >= 1) AND NOT ATK < -999';
for(const [catalog,picker] of [['/equipment','gear1'],['/vision-cards','card1'],['/espers','esper']]){
  const catalogResult=async params=>{const r=await get(catalog+'?view=results'+params);assert.equal(r.status,200);return r.json();};
  const choices=async params=>{const r=await get('/party-formation?view=party-picks&slot='+picker+'&member=1&mode=4'+params);assert.equal(r.status,200);return r.json();};
  const input='&stat-rule='+encodeURIComponent(picker==='esper'?'AGI >= 15 AND Luck >= 50':standardRule);
  let standard=await choices(''), filtered=await choices(input);
  assert.ok(filtered.total>0&&filtered.total<standard.total,catalog+': narrowing compound rule');
  assert.equal((await choices('&stat-rule='+encodeURIComponent('AGI > 999999 AND LUCK > 999999'))).total,0);
  assert.equal((await choices('&stat-rule=unknown%3E%3D0')).total,0);
  assert.match((await catalogResult('&stat-rule=unknown%3E%3D0')).summary,/^0\b/);
  const selected=await catalogResult(input);
  assert.ok(Number(selected.summary.match(/^\d+/)?.[0])>0,catalog+': catalog shows valid result');
  const main=await (await get(catalog+'?stat-rule=AGI%3E%3D1')).text();
  assert.match(main,/name="stat-rule"[^>]+value="AGI&gt;=1"/);
}
const form=await (await get('/party-formation')).text();
assert.match(form,/name="stat-rule"/);
assert.match(form,/name="picker-stat-rule"/);
console.log('Numeric expressions, unknown/invalid rules, and equipment, card, and Esper catalog/picker routes passed.');
