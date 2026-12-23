import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const origin='http://127.0.0.1:4200'; const server={close(){}};
import assert from 'node:assert/strict';
const get=p=>fetch(origin+p); const query='?unit=UN_LW_P_MONT&gear1=AF_FF7R_ACC_003_5&p2-unit=UN_FF10_P_YUNA&p3-unit=UN_LW_P_BELS&mode=4&vision-mastery=0&statue-lion=10&p2-esper=UN_LW_S_ODIN&p2-reincarnation=max';
const width=Number(process.argv[3]||390);
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'formation-qa-'));
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--user-data-dir='+profile,'--headless=new','--disable-background-networking','--disable-extensions','--no-first-run','--remote-debugging-pipe','about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
let sequence=0,buffer='',sessionId;
const pending=new Map();
function call(method,params={},sid=sessionId){
 return new Promise((resolve,reject)=>{
 const id=++sequence;pending.set(id,r=>r.error?reject(Error(r.error.message)):resolve(r.result));
 chrome.stdio[3].write(JSON.stringify({id,sessionId:sid,method,params})+'\0');
 });
}
chrome.stdio[4].setEncoding('utf8').on('data',chunk=>{
 buffer+=chunk;
 for(let n;(n=buffer.indexOf('\0'))>=0;){
 const m=JSON.parse(buffer.slice(0,n));buffer=buffer.slice(n+1);
 if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
 if(m.method==='Runtime.exceptionThrown')console.log('JS error',m.params.exceptionDetails.exception?.description?.slice(0,230));
 }
});
const js=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||expression);return r.result.value};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const wait=async expr=>{for(let i=0;i<180;i++){try{if(await js(expr))return;}catch{}await delay(100);}throw Error('Timeout '+expr)};
const q=s=>'document.querySelector('+JSON.stringify(s)+')';
const click=s=>js(q(s)+'.click()');
const set=(s,v)=>js('(()=>{let e='+q(s)+';e.value='+JSON.stringify(v)+';e.dispatchEvent(new Event("change",{bubbles:true}))})()');
const key=async (key,code)=>{for(let type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key,text:type==='keyDown'?'\r':'',code:key,windowsVirtualKeyCode:code})};
const enter=async s=>{await js(q(s)+'.focus()');assert(await js('document.activeElement==='+q(s)),JSON.stringify(await js('[document.activeElement?.outerHTML?.slice(0,140),'+q(s)+'?.outerHTML?.slice(0,140)]')));await key('Enter',13)};
const go=async url=>{await call('Page.navigate',{url});await wait('location.href.startsWith('+JSON.stringify(url.split('?')[0])+')&&document.readyState==="complete"')};
const ttl=setTimeout(()=>{chrome.kill();server.close();process.exit(2)},130000);
try{
 const {targetId}=await call('Target.createTarget',{url:'about:blank'});
 sessionId=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId;
 await call('Runtime.enable');await call('Page.enable');
 await call('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:1080,deviceScaleFactor:1,mobile:width===390});
 const route=width===390?'/wbel/formation':'/party-formation';
 const draft=width===390?'visions-workshop:wbel-last-party:v1':'visions-workshop:last-party:v1';
 const saves='visions-workshop:formation-templates:v1';
 await go(origin+'/robots.txt');
 const initial='?unit=UN_LW_P_RAIN&p2-unit=UN_FF10_P_YUNA&p3-unit=UN_LW_P_BELS&mode=4&vision-mastery=0';
 const next=initial.replace('UN_LW_P_RAIN','UN_LW_P_MONT');
 const good={name:'Exact replacement',search:next},bad={name:'Invalid replacement',search:next+'&gear1=AF_ACC_LW_KTON_02_1'};
 const forms=JSON.stringify([good,bad]);
 const getStorage=k=>js('localStorage.getItem('+JSON.stringify(k)+')');
 const putStorage=(k,v)=>js('localStorage.setItem('+JSON.stringify(k)+','+JSON.stringify(v)+')');
 await putStorage(draft,initial);await putStorage(saves,forms);
 await go(origin+route+initial);
 const select='[data-formation-template]',load='[data-formation-template-load]',dialog='[data-formation-saved-diff]',confirm='[data-formation-confirm-load]';
 await wait(q(select)+'&&'+q(select)+'.options.length===3');
 const unchanged=await getStorage(draft);
 await set(select,'exact replacement');await enter(load);
 await wait(q(confirm)+'?.disabled===false');
 const rows=await js('[...document.querySelectorAll("[data-formation-saved-delta]")].map(x=>x.closest("li").innerText)');
 assert.equal(rows.length,3);assert.match(rows[0],/Rain.*Mont Leonis/s);assert.match(rows[0],/Replaces current unit/);
 assert.match(rows[1],/Yuna.*Keeps unit and loadout/s);assert.match(rows[2],/Velis.*Keeps unit and loadout/s);
 assert(await js('document.querySelector("[data-formation-saved-diff]").scrollWidth<=document.querySelector("[data-formation-saved-diff]").clientWidth+1'));
 await enter('[data-formation-cancel-load]');await wait('!'+q(dialog)+'.open');
 assert.equal(await getStorage(draft),unchanged);assert.equal(await getStorage(saves),forms);
 assert(await js('document.activeElement==='+q(load)));
 await set(select,'invalid replacement');await enter(load);
 await wait(q(dialog)+'.innerText.includes("could not be validated")');assert(await js(q(confirm)+'.disabled'));await enter('[data-formation-cancel-load]');
 await set(select,'exact replacement');await enter(load);await wait(q(confirm)+'?.disabled===false');
 await putStorage(draft,next);await enter(confirm);await wait(q(dialog)+'.innerText.includes("preview again")');
 assert(await js(q(confirm)+'.disabled'));await enter('[data-formation-cancel-load]');await putStorage(draft,unchanged);
 await enter(load);await wait(q(confirm)+'?.disabled===false');await enter(confirm);
 await wait('location.pathname==='+JSON.stringify(route)+'&&location.search.includes("UN_LW_P_MONT")&&document.readyState==="complete"'); 
 assert.match(await getStorage(draft),/UN_LW_P_MONT/);assert.equal(await getStorage(saves),forms);
 console.log('PASS',route,width,'exact 3 slots, cancel focus, invalid blocked, stale blocked, deliberate load, named saves unchanged');
}catch(e){console.error(e,await js('location.href+" "+document.querySelector("[data-formation-saved-diff]")?.innerText').catch(()=>null));process.exitCode=1;}
finally{clearTimeout(ttl);chrome.kill();}