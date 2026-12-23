import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import(data(bundle));
const DB={prepare(){return {bind(){return this;},async first(){return null;}}},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const asset=async path=>(await get(path)).text();
const inputs=data(await asset('/calculator-inputs.js'));
const turn=data((await asset('/turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {installMatchupCombatPicker:mount}=await import(data((await asset('/formation-matchup.v9.js'))
  .replace("'/turn-calculator.js'",JSON.stringify(turn))
  .replace("'/damage-calc.forecast-assumptions-v1.js'",JSON.stringify(data(await asset('/damage-calc.forecast-assumptions-v1.js'))))
  .replace("'/matchup-map-handoff.v1.js'",JSON.stringify(data(await asset('/matchup-map-handoff.v1.js'))))));

class Fake {
  constructor(tag,text=''){
    this.tagName=tag.toUpperCase();this.textContent=text;this.value='';this.children=[];this.attrs={};this.listeners={};this.hidden=false;this.disabled=false;
    this.classList={toggle:(name,v)=>{this[name]=v;}};
  }
  append(...children){for(const child of children){child.parentElement=this;this.children.push(child);}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  addEventListener(name,listener){(this.listeners[name]??=[]).push(listener);}
  dispatchEvent(event){for(const listener of this.listeners[event.type]??[])listener(event);return true;}
  setAttribute(name,value){this.attrs[name]=value;}
  getAttribute(name){return this.attrs[name];}
  hasAttribute(name){return Object.hasOwn(this.attrs,name);}
  querySelectorAll(tag){return this.children.flatMap(c=>[...(c.tagName===tag.toUpperCase()?[c]:[]),...c.querySelectorAll(tag)]);}
  querySelector(tag){return this.querySelectorAll(tag)[0]??null;}
  focus(){focused=this;}
  click(){this.dispatchEvent({type:'click'});}
}
let focused=null;
globalThis.document={createElement:tag=>new Fake(tag)};
function fixture(labels,search=false){
  const host=new Fake('div'),container=new Fake('div'),control=new Fake('select');
  container.querySelector=()=>host;
  if(search)container.setAttribute('data-lab-combat-search','');
  control.closest=()=>container;control.setAttribute('aria-label',search?'Incoming attack':'Focus target');
  const a=Object.assign(new Fake('optgroup'),{label:'A · Example'}),b=Object.assign(new Fake('optgroup'),{label:'B · Opponent'});
  const populate=(next)=>{control.options=next.map((name,i)=>{
    const option=new Fake('option',name);
    option.value=String(i+1);option.parentElement=i%2?a:b;return option;
  });};
  populate(labels);
  control.value='1';
  let changes=0;
  control.addEventListener('change',()=>{changes++;});
  const refresh=mount(control);
  return {host,control,refresh,populate,changes:()=>changes};
}
const short=fixture(['Elsirelle · 8,500 HP','Ruffus · 8,800 HP','Rain · 8,900 HP']);
assert.equal(short.control.hidden,true);
assert.equal(short.host.querySelector('input').hidden,true);
const targets=short.host.querySelectorAll('button');
assert.deepEqual(targets.map(b=>b.value),['1','2','3']);
assert.equal(targets[0].attrs['aria-pressed'],'true');
targets[1].click();
assert.equal(short.control.value,'2');
assert.equal(short.changes(),1);
assert.equal(targets[1].attrs['aria-pressed'],'true');
targets[1].click();
assert.equal(short.changes(),1);
short.control.value='3';short.refresh();
assert.equal(short.host.querySelectorAll('button')[2].attrs['aria-pressed'],'true');
assert.equal(short.changes(),1,'programmatic restore does not trigger an input change');

const long=fixture(['Stag Impact','Sky Hammer','Ice Strike','Flare','Aerial Dive','Radiant Brand'],true);
const field=long.host.querySelector('input');
assert.equal(field.hidden,false);
field.value='no match';field.dispatchEvent({type:'input'});
assert.equal(long.host.querySelectorAll('button').length,0);
assert.equal(long.host.querySelector('p').textContent,'No attacks match.');
assert.equal(long.control.value,'1','search never changes the compared attack');
field.value='sky';field.dispatchEvent({type:'input'});
assert.deepEqual(long.host.querySelectorAll('button').map(b=>b.textContent),['Sky Hammer']);
let prevented=0;
field.dispatchEvent({type:'keydown',key:'Enter',preventDefault(){prevented++;}});
assert.equal(prevented,1);
assert.equal(long.control.value,'2');
assert.equal(long.changes(),1);
assert.equal(focused.textContent,'Sky Hammer');
long.populate(['Flare','Sky Hammer']);long.refresh();
assert.equal(field.hidden,true);
assert.equal(field.value,'');
assert.equal(long.control.value,'2');
assert.equal(long.host.querySelectorAll('button')[1].attrs['aria-pressed'],'true');
long.control.disabled=true;long.refresh();
assert.equal(long.host.querySelectorAll('button').length,0);

const res=await get('/matchup-lab');
assert.equal(res.status,200);
const page=await res.text();
assert.equal([...page.matchAll(/class="lab-combat-picker"/g)].length,10);
assert.equal([...page.matchAll(/data-lab-combat-search/g)].length,5);
assert.match(page,/data-lab-open-map/);
console.log('Ten served combat and practice controls preserve canonical IDs. Tested selected state, single change, restored value, search, keyboard selection and empty results.');
