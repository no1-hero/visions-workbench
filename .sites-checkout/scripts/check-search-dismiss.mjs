import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const start=source.indexOf("const workshopJump=document.getElementById(");
const end=source.indexOf('// Read-only ability reports',start);
assert.ok(start>=0 && end>start);
const handlers={};
const node=()=>({
  hidden:true, children:[], focus(){document.activeElement=this;},
  append(...children){this.children.push(...children);},
  replaceChildren(...children){this.children=children;}
});
const input={...node(),value:'Bahamut',addEventListener:(key,fn)=>handlers['input:'+key]=fn};
const popup=node(), status=node();
const form={
  action:'https://workshop.test/search',
  querySelector:s=>s==='input'?input:s.endsWith('-results]')?popup:status,
  contains:n=>n===input,
  elements:{namedItem:()=>null},
  addEventListener:(key,fn)=>handlers['form:'+key]=fn
};
const document={
  activeElement:input,createElement:node,
  getElementById:()=>input,querySelectorAll:()=>[form],
  addEventListener:(key,fn)=>handlers['document:'+key]=fn
};
let timer,next=0,requests=[];
runInNewContext(source.slice(start,end),{
  document,URL,URLSearchParams,AbortController,
  setTimeout:fn=>{timer=fn;return ++next;},
  clearTimeout:()=>{timer=undefined;},
  fetch:(url,{signal})=>new Promise(resolve=>requests.push({url,signal,resolve}))
});
const escape=(isComposing=false)=>{let stopped=false;handlers['form:keydown']({key:'Escape',isComposing,preventDefault(){stopped=true;}});return stopped;};
const type=()=>handlers['input:input']({isComposing:false});
const result={ok:true,json:async()=>({total:1,items:[{name:'Bahamut',kind:'Esper',href:'/espers/bahamut'}]})};

type();assert.equal(escape(),true);assert.equal(timer,undefined,'Escape cancels the debounce');
type();let pending=timer();
assert.equal(escape(true),false,'IME Escape is not intercepted');
assert.equal(escape(),true);
assert.equal(requests[0].signal.aborted,true);
requests[0].resolve(result);await pending;
assert.equal(popup.hidden,true,'late response cannot reopen the dropdown');

type();pending=timer();handlers['document:pointerdown']({target:{}});
requests[1].resolve(result);await pending;
assert.equal(popup.hidden,true,'an outside tap also cancels a pending response');
type();pending=timer();requests[2].resolve(result);await pending;
assert.equal(popup.hidden,false,'retyping still opens normal results');
assert.equal(status.textContent,'1 matches available.');
assert.equal(escape(),true);assert.equal(popup.hidden,true);
assert.equal(document.activeElement,input,'Escape preserves focus');
console.log('Search debounce, delayed response, tap dismissal, IME and focus passed.');
