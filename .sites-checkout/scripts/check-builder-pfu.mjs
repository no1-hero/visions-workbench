import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Exercise the real picker and undo handlers with a minimal browser event surface.
// Deferred fetches are intentional: an earlier response completes inside the debounce.
class Event {
  constructor(type,props={}){Object.assign(this,{type,button:0},props);}
  preventDefault(){this.defaultPrevented=true;}
  stopPropagation(){this.stopped=true;}
  stopImmediatePropagation(){this.stopped=true;}
}
class Element {
  listeners=new Map();data={};attrs=new Map();children=[];dataset={};value='';disabled=false;hidden=false;
  classList={add(){},contains:()=>false};
  add(option){this.children.push(option);if(this.children.length===1)this.value=option.value;}
  prepend(node){this.children.unshift(node);}
  addEventListener(type,fn){const fns=this.listeners.get(type)||[];fns.push(fn);this.listeners.set(type,fns);}
  dispatchEvent(event){event.target??=this;for(const fn of this.listeners.get(event.type)||[])fn(event);}
  click(){this.dispatchEvent(new Event('click'));}
  querySelector(key){return this.data[key]||null;}
  querySelectorAll(key){return this.data[key]||[];}
  setAttribute(key,value){this.attrs.set(key,value);}
  toggleAttribute(key,force){if(force??!this.hasAttribute(key))this.setAttribute(key,'');else this.removeAttribute(key);}
  getAttribute(key){return this.attrs.get(key)||'';}
  hasAttribute(key){return this.attrs.has(key);}
  removeAttribute(key){this.attrs.delete(key);}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  after(...nodes){this.afterNodes=nodes;}
  focus(){this.focused=true;}
  showModal(){this.open=true;}
  close(){this.open=false;this.dispatchEvent(new Event('close'));}
}
class Option {
  constructor(text,value){Object.assign(this,{text,value});}
  cloneNode(){return new Option(this.text,this.value);}
}
const el=props=>Object.assign(new Element(),props);
function select(value){
  let selected=value, options=[new Option('None',''),new Option(value,value)];
  return el({
    replaceChildren(...items){options=items;selected=items[0]?.value||'';},
    add(option){options.push(option);}
  }).withState(()=>{
    return {get options(){return options;},get value(){return selected;},
      set value(next){selected=options.some(item=>item.value===next)?next:'';},
      get selectedOptions(){return options.filter(item=>item.value===selected);}};
  });
}
Element.prototype.withState=function(fn){Object.defineProperties(this,Object.getOwnPropertyDescriptors(fn()));return this;};
const form=el({action:'https://workshop.test/unit-builder'}), dialog=el({open:false}), member=el({dataset:{partyMember:'1'}});
const unit=el({name:'unit',type:'search',value:'Sterne'}), esper=el({name:'esper',type:'search',value:'Madeen'});
esper.setAttribute('data-workshop-suggestions','');
esper.addEventListener('input',()=>{esper.dataset.workshopCommitted=esper.value;delete esper.dataset.workshopDraft;});
const support=select('Speed Booster'), resonance=select('9');
const controls={unit,esper,support1:support,'esper-resonance':resonance,inspect:el({value:'1'})};
const carn='Carnwennan +5',gear=el({name:'gear1',value:carn}),type=el({name:'gear1-type'}),observed=el({name:'gear1-observed',value:'atk=120',dataset:{observedId:'AF_LW_DAG_020_5'}});
Object.assign(controls,{gear1:gear,'gear1-type':type,'gear1-observed':observed});
const gearPicker=el({dataset:{partySlot:'1',partyPick:'gear1'}});
const unitPicker=el({dataset:{partySlot:'1',partyPick:'unit'}});
unitPicker.setAttribute('aria-label','Browse Unit for Unit 1');
const clear=el(),loadout=el({open:true}),query=el(),results=el(),scope=el(),status=el(),prev=el(),next=el();
scope.data.input=el();
const gearControls=el();
gearControls.data['[data-party-pick-equipment-reference]']=el();
dialog.data['[data-party-pick-gear-controls]']=gearControls;
const equippedJump=dialog.data['[data-party-pick-current]']=el({hidden:true});
const searchLabel=dialog.data['[data-party-pick-search-label]']=el();
const pageLabel=dialog.data['[data-party-pick-page]']=el();
const pages=dialog.data['.party-pick-pages']=el();
const filters=el(),filterDetails=el(),filterCategory=el({name:'category',tagName:'SELECT'}),
  filterStat=el({name:'stat',tagName:'SELECT'}),filterMin=el({name:'min',tagName:'INPUT'});
filters.data['select[name],input[name]']=[filterCategory,filterStat,filterMin];
filters.data.details=filterDetails;
dialog.data['[data-party-equipment-filters]']=filters;
dialog.data['[data-party-picker-remove]']=el();
const reset=dialog.data['[data-party-pick-reset]']=el();
results.data['[data-party-pick-result]']=[];
results.querySelectorAll=()=>results.children.filter(button=>Object.hasOwn(button.dataset,'partyPickResult'));
Object.assign(dialog.data,{'[data-party-pick-query]':query,'[data-party-pick-scope]':scope,'[data-party-pick-grid]':results,
  '[data-party-pick-status]':status,'[data-party-pick-prev]':prev,'[data-party-pick-next]':next,h2:el()});
Object.assign(member.data,{'[data-team-clear]':clear,'[data-party-member-name]':el(),'.team-loadout':loadout,
  '[name]':[unit,esper,support,resonance],'input[type=search]':unit});
Object.assign(form.data,{'[data-party-member="1"]':member,'[data-party-member]':[member],'[data-party-pick]':[unitPicker,gearPicker],
  '[aria-describedby^="party-error-"]':[],'[data-team-clear="1"]':clear});
form.elements={namedItem:key=>controls[key]};
const requests=[],requestURLs=[];
let pendingTimer;
vm.runInNewContext(await readFile(new URL('../worker/party-member-ux.js',import.meta.url),'utf8'),{
  document:{addEventListener(){},querySelector:key=>({'[data-party-form]':form,'.party-pick-dialog':dialog})[key],createElement:()=>el()},
  AbortController,URL,URLSearchParams,Event,CustomEvent:Event,Option,MutationObserver:class {observe(){}},
  fetch:url=>{requestURLs.push(url);return new Promise(resolve=>requests.push(resolve));},
  clearTimeout(){pendingTimer=null;},setTimeout(fn){pendingTimer=fn;return 1;}
});
const response=(value)=>({ok:true,json:async()=>({items:[{value}],page:1,pages:1,total:1})});
const flush=()=>new Promise(resolve=>setImmediate(resolve));

unitPicker.click();
assert.equal(requests.length,1);
query.value='mont';query.dispatchEvent(new Event('input'));
requests[0](response('Stale result'));await flush();
assert.equal(status.textContent,'Searching…');
assert.equal(results.children.length,0);
assert.equal(next.disabled,true);
pendingTimer();requests[1](response('Mont'));await flush();
assert.deepEqual(results.children.map(button=>button.children[0].textContent),['Mont']);

// The modal's clear action uses the normal slot clear/undo path.
dialog.data['[data-party-picker-remove]'].click();
assert.equal(unit.value,'');
assert.equal(esper.value,'');
assert.equal(esper.dataset.workshopCommitted,'');
assert.equal(loadout.open,false);
support.replaceChildren(new Option('None',''));
resonance.disabled=true;
clear.afterNodes[1].click();
assert.equal(unit.value,'Sterne');
assert.equal(esper.value,'Madeen');
assert.equal(esper.dataset.workshopCommitted,'Madeen');
assert.equal(support.value,'Speed Booster');
assert.equal(resonance.value,'9');
assert.equal(resonance.disabled,false);
assert.equal(loadout.open,true);

unitPicker.click();assert.equal(query.value,'mont','the same picker remembers search');requests[2](response('Mont'));await flush();
query.dispatchEvent(new Event('keydown',{key:'Enter'}));
assert.equal(unit.value,'Mont');
assert.equal(dialog.open,false);
console.log('Main Builder: stale picker responses suppressed, removal is intentional, and full slot Undo keeps supports and Esper Resonance.');

assert.equal(gearPicker.hidden,false,'the full picker is reachable without a keyboard shortcut');
gearPicker.click();
assert.equal(searchLabel.textContent,'Find equipment');
requests[3]({ok:true,json:async()=>({items:[{id:'AF_LW_DAG_020_5',value:carn,name:carn,equipmentTypes:[
  {id:'AFGROW_VIT_50',label:'Vital',stats:{atk:128}},
  {id:'AFGROW_ASS_50',label:'Assault',stats:{atk:160}}
]}],page:1,pages:1,total:1})});
await flush();
assert.equal(pages.hidden,true,'one page needs no pagination');
assert.equal(equippedJump.hidden,false);
equippedJump.click();
const list=results.children.find(row=>row.className==='equipment-type-result');
assert.equal(list.children[0].focused,true,'jump focuses but does not equip an item');
assert.equal(gear.value,carn);
assert.equal(dialog.open,true);
const selectType=list.children[1].children[0];
assert.equal(selectType.children[0].text,'Choose type');
selectType.value='AF_LW_DAG_020_5:AFGROW_ASS_50';
selectType.dispatchEvent(new Event('change'));
assert.equal(type.value,selectType.value,'changing an equipped type commits it without a second click');
assert.equal(gear.value,carn);
assert.equal(observed.value,'');
assert.equal(dialog.open,false);
gearPicker.click();
query.value='aim';query.dispatchEvent(new Event('input'));
assert.equal(reset.disabled,false);
reset.click();
assert.equal(query.value,'');
assert.equal(reset.disabled,true);
console.log('An equipped Carnwennan type dropdown applies immediately, preserves the item, and clears a stale observed roll.');

assert.equal(filters.hidden,false);
assert.equal(filterMin.disabled,true);
filterDetails.open=true;
filterCategory.value='weapon';filterCategory.dispatchEvent(new Event('change'));
filterStat.value='atk';filterStat.dispatchEvent(new Event('change'));
assert.equal(filterMin.disabled,false);
filterMin.value='120';filterMin.dispatchEvent(new Event('input'));
pendingTimer();
assert.equal(requestURLs.at(-1).searchParams.get('page'),'1');
assert.equal(reset.textContent,'Reset filters (2)');
for(const [key,value] of Object.entries({category:'weapon',stat:'atk',min:'120'}))
  assert.equal(requestURLs.at(-1).searchParams.get(key),value);
dialog.close();
unitPicker.click();
assert.equal(filters.hidden,true);
assert.equal(requestURLs.at(-1).searchParams.has('category'),false);
dialog.close();
gearPicker.click();
assert.equal(filterCategory.value,'weapon');
assert.equal(filterDetails.open,true);
assert.equal(filterMin.value,'120');
reset.click();pendingTimer();
for(const [key,input] of Object.entries({category:filterCategory,stat:filterStat,min:filterMin})){
  assert.equal(input.value,'');assert.equal(requestURLs.at(-1).searchParams.has(key),false);
}
assert.equal(filterMin.disabled,true);
assert.equal(reset.textContent,'Reset filters');
assert.equal(requestURLs.at(-1).searchParams.get('gear-upgrade'),'6','picker always shows highest upgrades');
console.log('Equipment filters: combined query, per-slot memory, reset, and non-gear isolation passed.');

// A long paginated result shows page position without carrying a stale Equipped action.
requests.at(-1)({ok:true,json:async()=>({items:[{value:'Unselected item'}],page:1,pages:5,total:105,paginated:true})});
await flush();
assert.equal(pages.hidden,false);
assert.equal(pageLabel.textContent,'Page 1 of 5');
assert.equal(equippedJump.hidden,true);
next.click();
assert.equal(requestURLs.at(-1).searchParams.get('page'),'2');
assert.equal(next.disabled,true);
requests.at(-1)({ok:true,json:async()=>({items:[{value:'Second item'}],page:2,pages:5,total:105,paginated:true})});
await flush();
assert.equal(pageLabel.textContent,'Page 2 of 5');
assert.equal(prev.disabled,false);
console.log('Visible browse, equipped jump, active filters, and pagination passed.');

// A full scroll list should not require hundreds of Tab presses to leave.
unitPicker.click();
requests.at(-1)({ok:true,json:async()=>({items:[{value:'First'},{value:'Middle'},{value:'Mont'}],page:1,pages:1,total:3,paginated:false})});
await flush();
const full=results.children;
assert.deepEqual(full.map(button=>button.tabIndex),[0,-1,-1]);
assert.equal(pages.hidden,true);
console.log('Unpaginated pickers use one tab stop, with existing arrow-key navigation.');

// Run the real portable import handlers through paste → preview → confirm.
const importMarkup=await readFile(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const importCode=importMarkup.slice(importMarkup.indexOf("  const importEntry=importDialog"),importMarkup.indexOf("  let boardRequest="));
const importDialog=el(), importButton=el(), fileInput=el(), fileMode=el({dataset:{partyImportMode:'file'}}),
  pasteMode=el({dataset:{partyImportMode:'paste'}}), filePanel=el(), pastePanel=el({hidden:true}), pasteField=el(),
  pasteCheck=el(), importPreview=el({hidden:true}), importActions=el({hidden:true}), confirmImport=el(), importStatus=el();
const attr=name=>'[data-party-'+name+']';
Object.assign(importDialog.data,{
  [attr('import-entry')]:el(),[attr('import-status')]:importStatus,[attr('import-preview')]:importPreview,
  [attr('import-actions')]:importActions,[attr('import-file-panel')]:filePanel,[attr('import-paste-panel')]:pastePanel,
  [attr('import-paste-toggle')]:pasteMode,
  [attr('import-confirm')]:confirmImport,[attr('import-back')]:el()
});
importDialog.data[attr('import-browse')]=fileMode;
pastePanel.data[attr('json-paste')]=pasteField;
pastePanel.data[attr('import-check')]=pasteCheck;
const posted=[], destinations=[];
vm.runInNewContext(importCode,{
  importDialog,importButton,fileInput,location:{origin:'https://workshop.test',assign:url=>destinations.push(url.href)},
  formationEditor:true,rememberParty(){},document:{createElement:()=>el()},URL,Blob,AbortController,
  fetch:async(_path,request)=>{posted.push(request.body);return {ok:true,json:async()=>({
    path:'/unit-builder?unit=example',mode:'Arena',members:[{slot:1,name:'Example',esper:'Madeen',awakening:3,resonance:9,nodeCount:6}, {slot:2,name:null}, {slot:3,name:null}]
  })};}
});
importButton.click();assert.equal(fileMode.focused,true);
pasteMode.click();assert.equal(pasteField.focused,true);
pasteField.value='{"schema":1}';
pasteField.dispatchEvent(new Event('keydown',{key:'Enter'}));assert.equal(posted.length,0,'ordinary Enter stays in the textarea');
pasteField.dispatchEvent(new Event('keydown',{key:'Enter',ctrlKey:true}));await flush();
assert.deepEqual(posted,['{"schema":1}']);
assert.match(importPreview.children[1].textContent,/Arena · 1\/3 slots/);
assert.equal(importPreview.children[2].children[1].children[1].textContent,'Empty slot');
assert.match(importPreview.children[2].children[0].children[2].textContent,/Madeen \(3★, Lv\. 9 resonance, 6 board nodes\)/);
assert.equal(importPreview.children[0].focused,true);
assert.equal(importActions.hidden,false);assert.deepEqual(destinations,[],'preview never changes the draft');
confirmImport.onclick();assert.deepEqual(destinations,['https://workshop.test/party-formation?unit=example']);
console.log('Portable import: keyboard paste, focused preview, named slots and explicit Formation confirmation passed.');
