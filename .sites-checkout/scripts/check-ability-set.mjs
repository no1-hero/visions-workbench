import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../worker/party-ability-set.js',import.meta.url),'utf8');

class Node {
  attributes=new Map(); handlers=new Map(); children=[]; dataset={}; hidden=false;
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  setAttribute(key,val){this.attributes.set(key,val);}
  getAttribute(key){return this.attributes.get(key);}
  hasAttribute(key){return this.attributes.has(key)||key==='data-ability-max'&&'abilityMax' in this.dataset;}
  addEventListener(type,fn){this.handlers.set(type,fn);}
  focus(){this.focused=true;}
  dispatchEvent(event){this.lastEvent=event;this.handlers.get(event.type)?.(event);}
}
class Option extends Node {constructor(name,id){super();this.textContent=name;this.value=id;}}
const max=new Option('Water-Enhancing Rune','water');max.dataset.abilityMax='';
const first=new Option('Null CT Changes','null-ct'),second=new Option('Speed Cast','speed');
second.dataset.abilityInfo=JSON.stringify({description:'Reduces activation time.',effects:['Activation Time (−25%) · Self']});
const select=(options,value)=>{
  const t=new Node();
  return Object.assign(t,{options,value,add(x){this.options.push(x);},closest(){return null;}});
};
const firstSelect=select([first,max],'null-ct'),secondSelect=select([second,max],'speed'),unit={value:'Aerith'};
const grid=new Node(),context=new Node(),selected=new Node(),clear=new Node(),dialog=new Node();
dialog.querySelector=s=>({'[data-ability-set-grid]':grid,'[data-ability-set-context]':context,'[data-ability-set-current]':selected,'[data-ability-set-clear]':clear})[s];
dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;dialog.handlers.get('close')();};
const infoDialog=new Node(),infoTitle=new Node(),infoDescription=new Node(),infoHeading=new Node(),infoEffects=new Node();
infoDialog.querySelector=s=>({'[data-passive-info-title]':infoTitle,'[data-passive-info-description]':infoDescription,
  '[data-passive-info-effects-title]':infoHeading,'[data-passive-info-effects]':infoEffects})[s];
infoDialog.showModal=()=>{infoDialog.open=true;};infoDialog.close=()=>{infoDialog.open=false;infoDialog.handlers.get('close')();};
const pending=new Map();let timer=0;
const flushHold=()=>{for(const [id,fn] of [...pending]){pending.delete(id);fn();}};
const pointer=(x=0)=>({pointerId:1,button:0,clientX:x,clientY:0,isPrimary:true});
const form=new Node();form.querySelector=()=>null;
form.closest=()=>({querySelector:()=>({getAttribute:()=>'Change Unit 1: Aerith'})});
const maxReaction=new Option('Magic Guard','magic-guard');maxReaction.dataset.abilityMax='';
const reaction=select([new Option('Back Stronger','back-stronger'),maxReaction],'back-stronger');
const main=new Option('Nightblade','nightblade');main.dataset.abilityOrder='0';
const secondary=new Option('Arithmetician','arithmetician');secondary.dataset.abilityOrder='1';
const subjob=select([main,secondary],'nightblade');
const field=(n,k)=>n===1?{unit,support1:firstSelect,support2:secondSelect,reaction,subjob}[k]:null;
const documentEvents=new Node();
const {createPartyAbilitySet}=runInNewContext(source+'\n({createPartyAbilitySet})',{
  document:Object.assign(documentEvents,{querySelector:selector=>selector==='.party-passive-info-dialog'?infoDialog:dialog,createElement:()=>new Node()}),
  Option,Event,requestAnimationFrame:fn=>fn(),setTimeout:fn=>{pending.set(++timer,fn);return timer;},clearTimeout:id=>pending.delete(id)
});
const picker=createPartyAbilitySet(form,field);
let restored=0;
assert.equal(picker.open(1,'support1',()=>restored++),true);
assert.equal(context.textContent,'Aerith · Unit 1 · Support 1');
assert.equal(selected.textContent,'Null CT Changes');
const named=name=>grid.children.find(node=>node.children[1].textContent===name);
assert.equal(named('Null CT Changes').getAttribute('aria-pressed'),'true');
assert.equal(named('Null CT Changes').focused,true);
assert.equal(named('Speed Cast').getAttribute('aria-disabled'),'true');
assert.equal(named('Speed Cast').children[2].textContent,'Other slot');
assert.equal(named('Water-Enhancing Rune').children[2].textContent,'MAX');
assert.equal(grid.children.length,3,'only one control per passive');
const secondInfo=named('Speed Cast');
assert.equal(secondInfo.getAttribute('aria-keyshortcuts'),'Shift+F10 ContextMenu');
secondInfo.handlers.get('keydown')({key:'F10',shiftKey:true,preventDefault(){}});
assert.equal(infoDialog.open,true);
assert.equal(infoTitle.textContent,'Speed Cast');
assert.equal(infoDescription.textContent,'Reduces activation time.');
assert.equal(infoEffects.children[0].textContent,'Activation Time (−25%) · Self');
assert.equal(firstSelect.value,'null-ct','information does not equip the other-slot passive');
infoDialog.close();
assert.equal(secondInfo.focused,true);
const direct=named('Speed Cast');
direct.handlers.get('pointerdown')(pointer());
direct.handlers.get('pointermove')(pointer(20));flushHold();
assert.equal(infoDialog.open,false,'a scroll cancels the hold');
direct.handlers.get('pointerdown')(pointer());
direct.handlers.get('pointercancel')(pointer());flushHold();
assert.equal(infoDialog.open,false,'pointercancel cancels a hold');
const water=named('Water-Enhancing Rune');
water.handlers.get('pointerdown')(pointer());flushHold();
assert.equal(infoTitle.textContent,'Water-Enhancing Rune');
water.handlers.get('click')({detail:1});
assert.equal(firstSelect.value,'null-ct','the held click never equips the passive');
infoDialog.close();
water.handlers.get('pointerdown')(pointer());water.handlers.get('pointerup')(pointer());
water.handlers.get('click')({detail:1});
assert.equal(firstSelect.value,'water');
assert.equal(firstSelect.lastEvent.type,'change');
assert.equal(firstSelect.lastEvent.bubbles,true);
assert.equal(secondSelect.value,'speed');
assert.equal(restored,1);
assert.equal(picker.open(1,'support2'),true);
assert.equal(named('Water-Enhancing Rune').getAttribute('aria-disabled'),'true');
clear.handlers.get('click')();
assert.equal(secondSelect.value,'');
assert.equal(firstSelect.value,'water');
assert.equal(picker.open(1,'reaction'),true);
assert.equal(context.textContent,'Aerith · Unit 1 · Reaction');
assert.equal(named('Magic Guard').children[2].textContent,'MAX');
named('Magic Guard').handlers.get('click')();
assert.equal(reaction.value,'magic-guard');
assert.equal(picker.open(1,'subjob'),true);
assert.equal(context.textContent,'Aerith · Unit 1 · Subjob');
assert.equal(grid.children[0].children[1].textContent,'Nightblade');
assert.equal(named('Arithmetician').children.length,2,'subjob has no MAX badge');
named('Arithmetician').handlers.get('click')();
assert.equal(subjob.value,'arithmetician');
assert.equal(reaction.value,'magic-guard');
assert.equal(firstSelect.value,'water');
const tile=new Node();tile.dataset.partyFormationEdit='1';tile.dataset.partyFormationField='support1';tile.closest=()=>tile;
const tileEvent={...pointer(),target:tile};
documentEvents.handlers.get('pointerdown')(tileEvent);flushHold();
assert.equal(infoDialog.open,true);
assert.equal(dialog.open,false,'opens details from equipped tile without opening the picker');
assert.equal(infoTitle.textContent,'Water-Enhancing Rune');
let blocked=false;
documentEvents.handlers.get('click')({target:tile,detail:1,preventDefault(){},stopImmediatePropagation(){blocked=true;}});
assert.equal(blocked,true,'holding an equipped tile cannot also open the picker');
infoDialog.close();assert.equal(tile.focused,true);
documentEvents.handlers.get('pointerdown')(tileEvent);documentEvents.handlers.get('pointerup')(tileEvent);
blocked=false;
documentEvents.handlers.get('click')({target:tile,detail:1,preventDefault(){},stopImmediatePropagation(){blocked=true;}});
assert.equal(blocked,false,'tap opens the regular picker');
tile.dataset.partyFormationField='support2';
documentEvents.handlers.get('pointerdown')(tileEvent);flushHold();
assert.equal(infoDialog.open,false,'empty passive slot does not inspect');
console.log('Ability Set: current focus, keyboard and long-press details, cancellation, two support limit, shared edit and clear passed.');
