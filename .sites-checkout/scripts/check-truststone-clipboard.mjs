import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const js=source.slice(source.indexOf('const trustClipboardKey='),source.indexOf('const partyForm ='));
class Node {
  constructor(tag){this.tag=tag;this.children=[];this.hidden=false;this.disabled=false;this.dataset={};this.value='';}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  setAttribute(){}
  removeAttribute(){}
  focus(){}
  showModal(){this.open=true;}
  close(){this.open=false;this.onclose?.();}
  addEventListener(event,listener){this['on'+event]=listener;}
  find(tag,text){return this.tag===tag&&(text==null||this.textContent===text)?this:this.children.map(n=>n.find(tag,text)).find(Boolean);}
}
const storage=new Map(), durable=new Map();
let osCopy;
const context={document:{createElement:tag=>new Node(tag)},sessionStorage:{
  getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
},localStorage:{getItem:k=>durable.get(k),setItem:(k,v)=>durable.set(k,v)},navigator:{clipboard:{writeText:async value=>{osCopy=value;}}}};
const editor=()=>vm.runInNewContext(js+'\nrenderTruststoneEditor',{...context});
const data={positions:['A','B','C','D','E','F'],stones:[
  {id:'STONE_A',name:'HP',slot:'A',maxSkill:2,perks:[{id:'STOP',name:'Stop Res +25'}]},
],sets:{}};
const before=new Node('div');
let latest,intent;
const capture=(stones,perks,action)=>{latest=JSON.stringify({stones,perks});intent=action;};
editor()(data,before,['STONE_A'],['STOP'],capture,true);
const transfer=before.find('button','Copy Truststones');
transfer.onclick();
assert.equal(before.find('button','Paste Truststones'),transfer,'one button changes from Copy to Paste');
assert.deepEqual(before.children[1].children.map(node=>node.textContent),
  ['Paste Truststones','Clear stones','Clear copied set']);
assert.equal(JSON.parse(osCopy).perks[0],'STOP');
const after=new Node('div');
editor()(data,after,[],[],capture,true);
assert.equal(JSON.parse(latest).stones[0],'');
after.find('button','Paste Truststones').onclick();
assert.equal(JSON.parse(latest).stones[0],'STONE_A');
assert.equal(JSON.parse(latest).perks[0],'STOP');
assert.equal(intent,'paste');
assert.ok(after.find('p','Truststones pasted.'));
after.find('button','Clear stones').onclick();
assert.equal(intent,'edit','clearing is still a manual edit');
assert.equal(JSON.parse(latest).stones[0],'');
assert.equal(storage.size,1,'clearing stones does not erase the copied set');
after.find('button','Paste Truststones').onclick();
after.find('button','Clear copied set').onclick();
assert.ok(after.find('button','Copy Truststones'));
assert.equal(storage.size,0);
after.find('button','Copy Truststones').onclick();
const bad=new Node('div');
editor()({...data,stones:[]},bad,[],[],(stones,perks)=>{latest=JSON.stringify({stones,perks});},true);
bad.find('button','Paste Truststones').onclick();
assert.equal(JSON.parse(latest).stones[0],'');
assert.ok(bad.find('p','This copied set doesn’t match the available stones or perks. Nothing changed.'));

// Exercise the real Party Builder dialog wrapper, not just its shared editor callback.
const partyJs=source.slice(source.indexOf('  const trustDialog=document.querySelector'),source.indexOf('  const normalizeEsper='));
const partyHarness=(catalog,currentStone='',currentPerk='')=>{
  const trigger=new Node('button'),dialog=new Node('dialog'),body=new Node('div'),use=new Node('button'),title=new Node('h2');
  const tmr=new Node('input'),stones=new Node('input'),perks=new Node('input'),status=new Node('p');
  Object.assign(trigger.dataset,{partyTruststones:'1',tmrId:'TMR'});
  tmr.value='Compatible TMR';stones.value=currentStone;perks.value=currentPerk;
  dialog.querySelector=selector=>({'[data-party-truststones-body]':body,'[data-party-truststones-use]':use,h2:title})[selector];
  let saved=0,updated=0;
  vm.runInNewContext(js+partyJs,{...context,
    document:{...context.document,querySelector:()=>dialog},
    partyForm:{querySelectorAll:()=>[trigger]},
    slotField:(_,key)=>({gear3:tmr,'trust-stones':stones,'trust-perks':perks})[key],
    AbortController,URL,partyUrl:()=>new URL('https://workshop.test/unit-builder'),
    fetch:async()=>({ok:true,json:async()=>catalog}),status,partyTouched:false,
    rememberCurrentParty:()=>{saved++;},schedule:()=>{updated++;}
  });
  return {trigger,dialog,body,use,tmr,stones,perks,status,saved:()=>saved,updated:()=>updated};
};
const party=partyHarness(data);
await party.trigger.onclick();
party.body.find('button','Paste Truststones').onclick();
assert.equal(party.stones.value,'STONE_A,,,,,');
assert.equal(party.perks.value,'STOP,,,,,,,,,,,');
assert.equal(party.dialog.open,false,'paste applies directly without Use Truststones');
assert.equal(party.saved(),1);
assert.equal(party.updated(),1);
assert.equal(party.status.textContent,'Truststones pasted and applied.');

await party.trigger.onclick();
party.body.find('button','Clear stones').onclick();
assert.equal(party.saved(),1,'manual clearing waits for Use Truststones');
assert.equal(party.stones.value,'STONE_A,,,,,');
party.use.onclick();
assert.equal(party.saved(),2);
assert.equal(party.stones.value,'');

const incompatible=partyHarness({...data,stones:[]});
await incompatible.trigger.onclick();
incompatible.body.find('button','Paste Truststones').onclick();
assert.equal(incompatible.saved(),0);
assert.equal(incompatible.dialog.open,true,'rejected paste leaves the editor open');

const changedTmr=partyHarness(data);
await changedTmr.trigger.onclick();
changedTmr.tmr.value='Another TMR';
changedTmr.body.find('button','Paste Truststones').onclick();
assert.equal(changedTmr.saved(),0,'do not apply to a different TMR than the dialog was opened for');
assert.ok(changedTmr.body.find('p','The equipped TMR changed. Reopen Truststones before pasting.'));
// Presets persist independently of the temporary clipboard and apply only when confirmed.
const named=new Node('div');
editor()(data,named,['STONE_A'],['STOP'],capture,true);
const panel=named.find('details');
const input=panel.find('input');input.value='  PvP   Stop  ';input.oninput();
assert.equal(panel.find('button','Save set').disabled,false);
panel.find('button','Save set').onclick();
assert.ok(panel.find('p','Saved “PvP Stop”.'));
input.value='pvp stop';input.oninput();
panel.find('button','Save set').onclick();
assert.ok(panel.find('p','That name already exists. Choose a different name; the saved set was not replaced.'));
assert.equal(JSON.parse(durable.values().next().value).length,1);
const presetParty=partyHarness(data);
await presetParty.trigger.onclick();
const reopen=presetParty.body.find('details'),picker=reopen.find('select');
picker.value='PvP Stop';picker.onchange();
reopen.find('button','Import set').onclick();
assert.equal(presetParty.dialog.open,true,'import previews the draft instead of applying it immediately');
assert.equal(presetParty.saved(),0);
assert.equal(presetParty.stones.value,'');
presetParty.use.onclick();
assert.equal(presetParty.stones.value,'STONE_A,,,,,');
assert.equal(presetParty.perks.value,'STOP,,,,,,,,,,,');
assert.equal(presetParty.saved(),1);
const rejected=partyHarness({...data,stones:[]});
await rejected.trigger.onclick();
const incompatiblePanel=rejected.body.find('details');
incompatiblePanel.find('select').value='PvP Stop';
incompatiblePanel.find('select').onchange();
incompatiblePanel.find('button','Import set').onclick();
assert.ok(incompatiblePanel.find('p','This saved set doesn’t match the available stones or perks. Nothing changed.'));
assert.equal(rejected.saved(),0);
const dossier=new Node('div');
editor()(data,dossier,[],[],capture);
const dossierPanel=dossier.find('details');dossierPanel.find('select').value='PvP Stop';
dossierPanel.find('button','Import set').onclick();
assert.equal(intent,'preset');
assert.equal(JSON.parse(latest).perks[0],'STOP');
dossierPanel.find('button','Remove saved set').onclick();
assert.equal(JSON.parse(durable.values().next().value).length,1);
dossierPanel.find('button','Confirm remove').onclick();
assert.equal(JSON.parse(durable.values().next().value).length,0);
assert.equal(JSON.parse(latest).perks[0],'STOP','removing the saved copy does not change equipped perks');
console.log('Truststones: named presets persist, validate, preview, apply, and remove without changing existing equipment.');
console.log('Truststones: shared Copy/Paste, independent Clear, immediate compatible paste, staged manual edits, perk retention and stale-set rejection passed.');
