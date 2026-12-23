import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const code=await readFile(new URL('../worker/horizontal-roster.js',import.meta.url),'utf8');
const storage=new Map();
function mount(pathname,search){
  const node=()=>({handlers:new Map(),addEventListener(k,fn){this.handlers.set(k,fn);}});
  const [board,root,results,win,back,next]=Array.from({length:6},node);
  let offset=0,modal=false;
  Object.assign(board,{closest:()=>root,querySelector:()=>results,clientWidth:200,scrollWidth:1000});
  Object.defineProperty(board,'scrollLeft',{get:()=>offset,set:v=>{offset=Math.min(800,Math.max(0,v));}});
  root.querySelectorAll=()=>[back,next];
  win.matchMedia=()=>({matches:false});
  const location={pathname,search};
  runInNewContext(code,{document:{querySelector:sel=>sel==='[data-horizontal-board]'?board:modal?{}:null},
    window:win,location,URLSearchParams,sessionStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)},
    MutationObserver:class{observe(){}},ResizeObserver:class{observe(){}}});
  const wheel=(source,opts={})=>{
    let consumed=false;
    source.handlers.get('wheel')?.({target:{closest:()=>null},deltaX:0,deltaY:80,deltaMode:0,preventDefault(){consumed=true;},...opts});
    return consumed;
  };
  return {board,root,wheel,setModal:value=>{modal=value;},save:()=>win.handlers.get('pagehide')()};
}
const a=mount('/units','?layout=horizontal&element=Ice');
assert.equal(a.wheel(a.root),false);
assert.equal(a.board.scrollLeft,0);
assert.equal(a.wheel(a.board),true);
assert.equal(a.board.scrollLeft,80);
for(const bypass of [{ctrlKey:true},{shiftKey:true},{altKey:true},{metaKey:true},{deltaX:110},{defaultPrevented:true}]){
  assert.equal(a.wheel(a.board,bypass),false);
  assert.equal(a.board.scrollLeft,80);
}
a.setModal(true);
assert.equal(a.wheel(a.board),false);
a.setModal(false);
a.board.scrollLeft=800;
assert.equal(a.wheel(a.board),false);
a.board.scrollLeft=345;
a.save();
const b=mount('/custom-units','?layout=horizontal');
assert.equal(b.board.scrollLeft,0);
b.board.scrollLeft=170;
b.save();
const c=mount('/units','?element=Ice&layout=horizontal');
assert.equal(c.board.scrollLeft,345);
assert.equal(mount('/units','?layout=horizontal&element=Fire').board.scrollLeft,0);
assert.equal(mount('/custom-units','?layout=horizontal').board.scrollLeft,170);
console.log('Wheel scope, modifiers, edge handoff, and distinct roster positions passed.');
