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
const enter=async s=>{await js(q(s)+'.focus()');assert(await js('document.activeElement==='+q(s)),s);await key('Enter',13)};
const go=async url=>{await call('Page.navigate',{url});await wait('location.href.startsWith('+JSON.stringify(url.split('?')[0])+')&&document.readyState==="complete"')};
const ttl=setTimeout(()=>{chrome.kill();server.close();process.exit(2)},130000);
try{
 const {targetId}=await call('Target.createTarget',{url:'about:blank'});
 sessionId=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId;
 await call('Runtime.enable');await call('Page.enable');
 await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width===390});
 const button='[data-roster-relax] button';
 for(const [route,query,param,wrong,label] of [['/equipment','Tide Ring','rarity','1','Rarity'],['/vision-cards','Dark Anima','rarity','1','Rarity'],['/espers','Odin','element','Ice','Element']]){
  const good=new URLSearchParams({q:query,view:'results'}),bad=new URLSearchParams(good);bad.set(param,wrong);
  const total=async p=>(await (await get(route+'?'+p)).json()).total;
  const count=await total(good);assert(count>0);assert.equal(await total(bad),0);
  bad.delete('view');await go(origin+route+'?'+bad);
  await wait(q(button)+'?.offsetWidth>0');
  assert.match(await js(q(button)+'.textContent'),new RegExp('Remove '+label+' filter.* '+count+' match'));
  assert.equal(await js('new URLSearchParams(location.search).get('+JSON.stringify(param)+')'),wrong);
  await enter(button);
  await wait('!new URLSearchParams(location.search).has('+JSON.stringify(param)+')');
  assert.equal(await js('new URLSearchParams(location.search).get("q")'),query);
  bad.set('q','hero-invalid-catalog-3e9c');
  await go(origin+route+'?'+bad);await delay(550);
  assert.equal(await js(q(button)+'===null'),true);
  console.log('PASS',route,width,count,'exact recovery, keyboard, query preserved; no impossible suggestion');
 }
}catch(e){console.error(e,await js('[location.href,document.querySelector("[data-roster-relax]")?.innerText]').catch(()=>null));process.exitCode=1;}finally{clearTimeout(ttl);chrome.kill();}
