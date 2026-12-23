import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../worker/damage-attacker-effects-report.js',import.meta.url),'utf8');
const {damageAttackerChips}=new Function(src+'\nreturn {damageAttackerChips};')();
const chips=damageAttackerChips({kitRows:[
  {label:'MAG (+60%) · 4 turns',skillName:'Enfer Wall',attackSetup:{key:'mag'}},
  {label:'Area Attack Res (+30)',attackSetup:{key:'aar'}},
  {label:'Unit Attack Res (+25)'},{label:'Fire Res (+20)'},{label:'Magic Attack Res (+30)'},
  {label:'Reraise · 3 turns'},{label:'Courage · once'},{label:'Removes Courage before damage',attackSetup:{kind:'rule'}},
  {label:'CT +30'}
],scenario:{effects:[
  {label:'MAG +60%',source:'Enfer Wall'},{label:'Slash Attack Res Piercing Rate +40',key:'slash-pen'},
  {label:'Unit Attack Res',key:'uar',amount:25},{label:'Reraise',source:'Ally',applies:false}
]}});
assert.equal(chips.filter(c=>c.label==='MAG +60%').length,1);
assert.equal(chips.filter(c=>c.label==='Reraise').length,1);
assert.deepEqual(chips.filter(c=>c.kind==='resistance').map(c=>c.label),['Area Attack Res +30','Fire Res +20','Magic Attack Res +30','Unit Attack Res +25']);
assert.equal(chips.find(c=>c.kind==='penetration').label,'Slash Attack Res Piercing Rate +40');
assert.deepEqual(chips.filter(c=>c.kind==='survival').map(c=>c.label),['Courage','Reraise']);
assert.deepEqual(chips.filter(c=>c.kind==='other').map(c=>c.label),['CT +30','Removes Courage before damage']);
assert.deepEqual(damageAttackerChips(),[]);
console.log('Active attacker chips preserve significant values, deduplicate effects and separate removal/triggers.');
