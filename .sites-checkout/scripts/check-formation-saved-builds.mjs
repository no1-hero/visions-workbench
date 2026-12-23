import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Run the actual browser handlers with a minimal DOM and controlled browser prompts.
class Control {
  value='';hidden=false;disabled=false;children=[];listeners={};
  replaceChildren(...children){this.children=children;this.value=children[0]?.value||'';}
  addEventListener(name,fn){this.listeners[name]=fn;}
  click(){this.listeners.click?.();}
  change(value){this.value=value;this.listeners.change?.();}
  focus(){this.focused=true;}
}
const elements=Object.fromEntries(['','-load','-manage','-rename','-remove','-preview'].map(s=>[s,new Control()]));
const feedback={};
const key='visions-workshop:formation-templates:v1';
const legacy={name:'Old Guard',search:'?mode=2&unit=UN_LW_P_STRN_10&p3-unit=Belle'};
const modern={name:'Quest team',search:'?mode=1&unit=UN_LW_P_BELL&esper=Madeen',units:['Belle',null,null]};
let stored=JSON.stringify([legacy,modern]), prompts=[],permissions=[],confirmations=[],requests=[],navigated,remembered,disableStorage=false;
let current=new URL('https://workshop.test/party-formation?mode=4&unit=Mont&p2-unit=Cloud');
const page={
  document:{querySelector:selector=>elements[selector.slice('[data-formation-template'.length,-1)]||null},
  formationFeedback:feedback,
  partyForm:{action:'https://workshop.test/party-formation'},
  window:{
    prompt:()=>prompts.shift(),confirm:message=>{confirmations.push(message);return permissions.shift()??false;},
    addEventListener(name,fn){this[name]=fn;}
  },
  localStorage:{
    getItem(name){assert.equal(name,key);return stored;},
    setItem(name,value){assert.equal(name,key);if(disableStorage)throw Error('Storage blocked');stored=value;}
  },
  hasPartyUnit:params=>['unit','p2-unit','p3-unit'].some(k=>params.get(k)?.trim()),
  partyUrl:()=>current,rememberParty:url=>{remembered=url;},location:{assign:url=>{navigated=url;}},
  slotField:i=>({value:['Mont','Cloud',''][i-1]}),
  shareable:true,previewPending:false,URL,URLSearchParams,
  Option:class Option{constructor(text,value){Object.assign(this,{text,value});}},
  fetch:path=>new Promise(resolve=>requests.push({path,resolve}))
};
const source=await readFile(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const block=source.slice(source.indexOf("  const templateSelect="),source.indexOf("  const fileInput="));
const save=source.slice(source.indexOf("    if(command==='save'){"),source.indexOf("    if(command==='clear'"));
const context=vm.createContext(page);
vm.runInContext(block,context);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const select=elements[''], load=elements['-load'], manage=elements['-manage'], preview=elements['-preview'];
const rename=elements['-rename'],remove=elements['-remove'];
const saved=()=>JSON.parse(stored);
assert.deepEqual(select.children.map(o=>o.text),['Choose a saved formation','Old Guard','Quest team']);
assert.equal(load.disabled,true);assert.equal(manage.hidden,true);

select.change('old guard');
assert.match(preview.textContent,/Arena.*3\. Belle/);
assert.equal(requests[0].path,'/api/v1/units/UN_LW_P_STRN_10');
select.change('quest team');
assert.equal(preview.textContent,'Quest · 1. Belle');
requests[0].resolve({ok:true,json:async()=>({name:'Sterne, the Lion’s Blade'})});
await flush();
assert.equal(preview.textContent,'Quest · 1. Belle','late legacy lookup never overwrites the new preview');
select.change('old guard');await flush();
assert.match(preview.textContent,/Arena · 1\. Sterne, the Lion’s Blade · 3\. Belle/);

prompts.push('Quest Team');rename.click();
assert.match(feedback.textContent,/already exists/);
assert.equal(saved()[0].name,legacy.name);
prompts.push('  Old guard renamed  ');rename.click();
assert.equal(saved()[0].name,'Old guard renamed');
assert.equal(saved()[0].search,legacy.search,'rename preserves the full old build');
assert.equal(select.value,'old guard renamed');

permissions.push(false);remove.click();
assert.match(confirmations.at(-1),/current party will stay/);
assert.equal(saved().length,2);
permissions.push(true);remove.click();
assert.equal(saved().length,1);
assert.equal(remembered,undefined);assert.equal(navigated,undefined);
assert.equal(select.focused,true);assert.equal(manage.hidden,true);

select.change('quest team');
disableStorage=true;
prompts.push('New name');rename.click();
assert.match(feedback.textContent,/Couldn’t update saved formations/);
assert.equal(saved()[0].name,'Quest team');
disableStorage=false;

permissions.push(false);load.click();
assert.equal(navigated,undefined);
permissions.push(true);load.click();
assert.equal(navigated.pathname,'/party-formation');
assert.equal(navigated.search,modern.search);
assert.equal(remembered.href,navigated.href);

prompts.push('Fresh party');
vm.runInContext('(()=>{const command="save";'+save+'})()',context);
assert.equal(saved()[1].name,'Fresh party');
assert.deepEqual(saved()[1].units,['Mont','Cloud',null,null,null]);
assert.equal(preview.textContent,'Guild War / Arena · 1. Mont · 2. Cloud');
console.log('Saved formations: local legacy previews, late-response guard, rename collisions, confirmed remove and load, save, and blocked storage verified.');
