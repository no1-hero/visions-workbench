import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const folder=new URL('../worker/',import.meta.url);
const source=await readFile(new URL('import-buffs.js',folder),'utf8');
const editor=source.slice(source.indexOf('function renderEsperBoardEditor('),source.indexOf('const trustClipboardKey'));
class Element {
  constructor(tag){Object.assign(this,{tag,children:[],dataset:{},style:{},attrs:{},events:{},hidden:false,textContent:'',
    classList:{add(){}}});}
  append(...children){this.children.push(...children);}
  replaceChildren(){this.children=[];}
  setAttribute(key,value){this.attrs[key]=value;}
  removeAttribute(key){delete this.attrs[key];}
  addEventListener(name,handler){this.events[name]=handler;}
  querySelector(q){return this.walk().find(node=>q==='[data-board-view]'&&Object.hasOwn(node.dataset,'boardView'))??null;}
  walk(){return [this,...this.children.flatMap(x=>x.walk())];}
  focus(){this.events.focus?.();}
}
const {renderEsperBoardEditor}=vm.runInNewContext(
  [await readFile(new URL('lookup-text.js',folder),'utf8'),await readFile(new URL('esper-path.js',folder),'utf8'),editor,'({renderEsperBoardEditor});'].join('\n'),
  {document:{querySelectorAll:()=>[],createElement:tag=>new Element(tag),createElementNS:(_ns,tag)=>new Element(tag)}});
const board={name:'Test Esper',budgets:[{stage:1,level:50,sp:14},{stage:2,level:80,sp:24}],nodes:[
  {id:1,position:[1,0],label:'Accuracy Rate +4',sp:3,awake:1},
  {id:2,position:[2,0],label:'Accuracy Rate +7',sp:5,awake:1},
  {id:3,position:[-1,0],label:'Dark Attack +10',sp:6,awake:2}],edges:[[0,1],[1,2],[0,3]]};
const ui=new Element('main'),changes=[];
renderEsperBoardEditor(board,ui,1,[],(stage,purchased,valid)=>changes.push([stage,[...purchased],valid]),true);
const search=()=>ui.walk().find(x=>Object.hasOwn(x.dataset,'esperNodeSearch'));
const nodes=()=>ui.walk().filter(x=>x.attrs['aria-pressed']!=null);
const matches=()=>nodes().filter(x=>Object.hasOwn(x.dataset,'esperNodeMatch'));
const status=()=>ui.walk().find(x=>x.attrs.role==='status').textContent;
const find=value=>{search().value=value;search().events.input();};
find('acc rate');
assert.equal(matches().length,2);
assert.equal(status(),'2 matching nodes');
assert.equal(nodes().length,3);
find('Dark Attack');
assert.equal(matches().length,1);
assert.equal(matches()[0].attrs['aria-disabled'],'true');
assert.deepEqual(changes,[[1,[],true]],'search never purchases or changes a node');
find('no such bonus');
assert.equal(status(),'No matching nodes');
find('accuracy +7');
ui.querySelector('[data-board-view]').events.click();
assert.equal(search().value,'accuracy +7');
assert.equal(status(),'1 matching node');
const visible=nodes().filter(x=>!x.hidden);
assert.equal(visible.length,1);
assert.match(visible[0].textContent,/8 SP for full path/);
visible[0].events.click();
assert.deepEqual(changes.at(-1),[1,[1,2],true]);
assert.equal(search().value,'accuracy +7');
ui.querySelector('[data-board-view]').events.click();
assert.equal(matches().length,1);
assert.equal(matches()[0].attrs['aria-pressed'],'true');
console.log('Graph and list share search, retain locked nodes and path costs, and never spend SP until a node is selected.');
