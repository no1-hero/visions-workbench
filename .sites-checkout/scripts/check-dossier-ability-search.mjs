import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(process.argv[2]||new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('const reportTabList ='), source.indexOf('const fullArtLink='));
assert.ok(code.startsWith('const reportTabList'));
class Element {
  constructor(text=''){
    this.textContent=text;this.dataset={};this.hidden=false;this.attrs={};this.events={};this.children=[];
    this.classList={add(){}};
  }
  append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
  setAttribute(name,value){this.attrs[name]=value;}
  getAttribute(name){return this.attrs[name];}
  addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
  emit(name,properties={}){(this.events[name]||[]).forEach(fn=>fn({target:this,preventDefault(){},...properties}));}
  querySelectorAll(s){if(s.startsWith('['))return this.children.filter(node=>Object.hasOwn(node.attrs,s.slice(1,-1)));return [];}
  querySelector(s){return this.querySelectorAll(s)[0];}
  focus(){} getBoundingClientRect(){return {top:0};}
}
const inspector=new Element(),tabList=new Element(),command=new Element();
let search=null;
command.before=node=>{search=node;};
tabList.closest=s=>s==='.client-inspector'?inspector:command;
const ability=(name,...readable)=>{
  const card=new Element();card.dataset.skillName=name;
  card.querySelectorAll=()=>readable.map(label=>new Element(label));
  return card;
};
const spike=ability('Blade Spike','Deals Ice Dmg.'), pulse=ability('Blade Pulse','Restores 20 AP.');
const glamour=ability('Sléép Defence','Raises Sleep Resistance.'), ward=ability('Backline Ward','Raises Fire Resistance.');
ward.hidden=true; // Existing one-at-a-time job selector.
const makeTab=(key,title,cards,attacks)=>{
  const link=new Element(title),view=new Element(),group=new Element(),menu=new Element(),heading=new Element();
  link.hash='#'+key;view.dataset.reportView=key;
  heading.after=controls=>{view.controls=controls;};
  group.querySelectorAll=s=>s==='.profile-ability'?cards:[];
  const lookup={'.profile-ability':cards,'details.attack-report-row:not(.skill-browser > *)':attacks?cards:[],
    '.skill-menu':attacks?[]:[menu],'.attack-report-group,.subjob-group':[group],h2:[heading]};
  view.querySelectorAll=s=>lookup[s]||[];
  return {link,view,group,menu};
};
const active=makeTab('active','Active Abilities',[spike,pulse],true);
const buffs=makeTab('buffs','Buffs',[glamour,ward],false);
const tabs=[active,buffs];
tabList.querySelectorAll=()=>tabs.map(t=>t.link);inspector.querySelectorAll=()=>tabs.map(t=>t.view);
const win=new Element();const loc={hash:'#active'};
runInNewContext(code,{document:{querySelector:()=>tabList,createElement:()=>new Element(),getElementById:()=>undefined},
  window:win,location:loc,history:{pushState(_a,_b,hash){loc.hash=hash;}},requestAnimationFrame:fn=>fn()});
const [label,input,clear,status]=search.children;
assert.equal(label.htmlFor,input.id);assert.equal(active.link.children[0].textContent,'2');
const find=value=>{input.value=value;input.emit('input');};
find('restores AP');
assert.equal(active.link.children[0].textContent,'1/2');
assert.equal(buffs.link.children[0].textContent,'0/2');
assert.equal(spike.hidden,true);assert.equal(pulse.hidden,false);
active.view.controls.children[0].emit('click');
assert.equal(pulse.open,true);assert.equal(spike.open,undefined);
find('sleep resistance');
assert.equal(active.view.hidden,true);assert.equal(buffs.view.hidden,false);
assert.equal(buffs.menu.hidden,true);assert.equal(glamour.hidden,false);assert.equal(ward.hidden,true);
assert.match(status.textContent,/1 matching ability/);
find('zzz-no-ability');
assert.match(status.textContent,/No abilities match/);
assert.equal(buffs.view.children[0].hidden,false);
clear.emit('click');
assert.equal(active.view.hidden,false);assert.equal(ward.hidden,true);assert.equal(buffs.menu.hidden,false);
find('restores AP');loc.hash='#buffs';win.emit('hashchange');
assert.equal(input.value,'');assert.equal(buffs.view.hidden,false);assert.equal(ward.hidden,true);
console.log('Dossier search matches effects and accents; resets counts/job selections, expands only matches, and preserves hash navigation.');
