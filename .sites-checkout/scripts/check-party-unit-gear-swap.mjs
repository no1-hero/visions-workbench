import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const read=name=>readFile(new URL('../worker/'+name,import.meta.url),'utf8');
const prepare=vm.runInNewContext((await read('lookup-text.js'))+'\n'+(await read('party-gear-swap.js'))+
  '\npreparePartyGearSwap',{Event:class {constructor(type){this.type=type;}}});
const makeUnit=(value,id,cats)=>({value,dataset:{partyUnitId:id,partyUnitGearTypes:cats}});
const makeGear=(value,id,cats,tmr='0')=>({value,dataset:{partyGearId:id,gearCategories:cats,partyGearTmr:tmr}});
const member={dataset:{partySelectedUnit:'KATANA'},disabled:false};
const other={dataset:{partySelectedUnit:'OTHER'},disabled:false};
const field=value=>({value,dataset:{},dispatchEvent(event){assert.equal(event.type,'input');this.dataset.workshopCommitted=this.value;delete this.dataset.workshopDraft;}});
const unit={...field('Mage'),name:'p2-unit',closest:()=>member};
const otherUnit={...field('Other'),name:'unit',closest:()=>other};
const values={'p2-gear1':field('Sword'),'p2-gear1-tier':field('3'),'p2-gear1-type':field('SWORD:2'),
  'p2-gear1-observed':field('atk=123'),'p2-gear2':field('Clothes'),'p2-gear2-observed':field('def=10'),
  'p2-gear3':field('Ashes'),'p2-trust-stones':field('existing-stones'),'p2-trust-perks':field('existing-perks'),
  'p2-esper':field('Dark Odin'),'p2-card1':field('The card'),'gear1':field('Sword')};
values['p2-gear1-observed'].dataset.observedId='SWORD';
Object.assign(values['p2-gear3'].dataset,{workshopDraft:'true',workshopCommitted:'Ashes'});
const form={querySelectorAll(selector){
  if(selector==='[data-party-unit-selection]')return [unit,otherUnit];
  if(selector.startsWith('#team-units'))return [makeUnit('Mage','MAGE','cloth,staff'),makeUnit('Other','OTHER','cloth')];
  if(selector.startsWith('#team-equipment'))return [makeGear('Sword','SWORD','katana'),makeGear('Clothes','CLOTH','cloth'),makeGear('Ashes','ASH','katana','1')];
  return [];
},elements:{namedItem:key=>values[key]}};
const clear=prepare(form);
assert.deepEqual(Array.from(clear(unit)),['Sword','Ashes']);
for(const key of ['p2-gear1','p2-gear1-tier','p2-gear1-type','p2-gear1-observed','p2-gear3'])
  assert.equal(values[key].value,'',key);
assert.equal(values['p2-gear1-observed'].dataset.observedId,undefined);
assert.equal(values['p2-gear3'].dataset.workshopCommitted,'');
assert.equal(values['p2-gear2'].value,'Clothes');
assert.equal(values['p2-gear2-observed'].value,'def=10');
assert.equal(values['p2-trust-stones'].value,'existing-stones');
assert.equal(values['p2-trust-perks'].value,'existing-perks');
assert.equal(values['p2-esper'].value,'Dark Odin');
assert.equal(values['p2-card1'].value,'The card');
assert.equal(values.gear1.value,'Sword','different member is untouched');
values['p2-gear1'].value='Sword';
assert.equal(clear(unit).length,0,'same unit selection is not a swap');
unit.value='unfinished search';
assert.equal(clear(unit).length,0,'unresolved input does not destroy gear');
assert.equal(values['p2-gear1'].value,'Sword');
assert.equal(clear(otherUnit).length,0,'unchanged other member is untouched');
console.log('Gear swap clears incompatible weapon and TMR metadata, preserving compatible gear, stones and other members.');
