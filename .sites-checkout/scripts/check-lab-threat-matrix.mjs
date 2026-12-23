
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const file=fs.readFileSync(new URL('../worker/formation-matchup.js',import.meta.url),'utf8');
const code=file.slice(file.indexOf('  function threatSurvival(row)'),file.indexOf('  function signals(row,opts)'))+'\n'+file.slice(file.indexOf('  function paintThreatTable(opts)'),file.indexOf('  function allPairs(opts)'));
class Node {
  constructor(tag,text){this.tag=tag;this.text=text??'';this.children=[];this.attributes={};}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(k,v){this[k]=v;}
  querySelectorAll(query){return this.find(n=>query==='[aria-pressed="true"]'&&n.attributes['aria-pressed']==='true');}
  querySelector(query){return this.find(n=>query===n.tag)[0];}
  find(predicate){return (predicate(this)?[this]:[]).concat(this.children.flatMap(x=>x.find(predicate)));}
  focus(){this.focused=true;}
}
const mount=new Node('div');
const a={name:'Bartz',slot:1},b={name:'Raph',slot:2},c={name:'Hyoh',slot:3};
const row={move:{name:'Fixed attack'},attacker:a,defender:b,damage:5000,hp:4000,survival:[],input:{def:25,defPen:20},assumptions:['Distance unavailable']};
const guard={move:{name:'Nullified attack'},attacker:a,defender:b,damage:0,hp:4000,survival:[],input:{def:25,defPen:20,targetEffects:{resolution:{beforeHit:{barrier:{reduction:100,hits:1,scope:'all'}},applied:[{effect:'barrier',reduction:100,hits:1,scope:'all'}]}}},assumptions:[]};
const helpers={
  el:()=>mount,dom:(tag,text)=>new Node(tag,text),append:(el,...kids)=>(el.append(...kids),el),
  format:new Intl.NumberFormat('en-US'),values:{a:[a],b:[b,c]},matchupDirection:(a,b)=>a+' to '+b,
  pairRows:[{from:'a',to:'b',direction:[{attacker:a,defender:b,rows:[row]},{attacker:a,defender:c,rows:[]}]}],
  comparisonAssumption:note=>note,
  comparisonDamageReady:r=>Number.isFinite(r?.damage)&&!r.assumptions?.length,
  comparisonDamage:r=>r.assumptions?.length?null:r.damage,
  rankMatchupGoal:(a,b)=>b.damage-a.damage,briefCard:(_,r)=>new Node('p',r.move.name),metrics:r=>new Node('p',String(r.damage))
};
vm.runInNewContext(code+'paintThreatTable({})',helpers);
const buttons=mount.find(n=>n.tag==='button');
assert.equal(buttons.length,1);
assert.match(buttons[0].text,/Damage \/ HP margin not verified/);
assert.equal(mount.find(n=>n.text==='Unknown '+String.fromCharCode(183)+' no modeled move').length+mount.find(n=>n.text==='Unknown / no modeled move').length,1);
assert.equal(mount.find(n=>n.scope==='row').length,1);
buttons[0].click();
assert.equal(buttons[0].attributes['aria-pressed'],'true');
assert.ok(mount.find(n=>n.text==='25 defense / 20% piercing').length);
assert.ok(mount.find(n=>n.text.includes('Distance unavailable')).length);
assert.ok(mount.find(n=>n.focused).length);
helpers.pairRows[0].direction[0].rows=[guard];
vm.runInNewContext(code+'paintThreatTable({})',helpers);
assert.match(mount.find(n=>n.tag==='button')[0].text,/0 on hit; -4,000 vs. HP/);
mount.find(n=>n.tag==='button')[0].click();
assert.equal(mount.find(n=>n.text==='Modeled barrier: 100% reduction for 1 hit (all damage).').length,1);
guard.input.targetEffects={damageClass:'magical',resolution:{beforeHit:{barrier:{reduction:100,hits:1,scope:'physical'}},applied:[]}};
vm.runInNewContext(code+'paintThreatTable({})',helpers);
mount.find(n=>n.tag==='button')[0].click();
assert.ok(mount.find(n=>n.text==='The active barrier does not apply to this damage type.').length);
assert.equal(mount.find(n=>n.text.startsWith('Modeled barrier:')).length,0);
console.log('Counted barrier and threat matrix exact values, signed margins, known zero vs unknown and selection/focus passed.');
