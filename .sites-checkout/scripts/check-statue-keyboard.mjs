import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const src=await readFile(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const body=src.slice(src.indexOf('  // Keyboard shortcuts for the focused statue selector'),src.indexOf('  const refreshCommanderControls='));
const fake=()=>{
  const handlers={};
  return {value:'5',changes:0,handlers,addEventListener(name,fn){handlers[name]=fn;},
    dispatchEvent(event){assert.equal(event.type,'change');assert(event.bubbles);this.changes++;}};
};
const first=fake(),second=fake();
runInNewContext(body,{partySettings:{querySelectorAll(s){assert.equal(s,'[data-statue-level]');return [first,second];}},Event});
const press=(field,key,overrides={})=>{
  let stopped=false;
  field.handlers.keydown({key,preventDefault(){stopped=true;},...overrides});return stopped;
};
assert(press(first,'8'));assert.equal(first.value,'8');assert.equal(first.changes,1);
assert(press(first,'8'));assert.equal(first.changes,1);
press(first,'1');press(first,'0');assert.equal(first.value,'10');
press(first,'0');assert.equal(first.value,'');
press(first,'1');first.handlers.blur();press(first,'0');assert.equal(first.value,'');
assert.equal(second.value,'5');
assert(!press(first,'ArrowUp'));assert(!press(first,'9',{ctrlKey:true}));
console.log('Statue shortcuts: levels 1–10, 0/off, independent focus, change events and native navigation passed.');
