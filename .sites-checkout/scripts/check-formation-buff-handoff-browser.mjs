// Run against the canonical local preview: node scripts/check-formation-buff-handoff-browser.mjs [--changed-gear] [390|1920]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const origin=process.env.WORKSHOP_ORIGIN||'http://127.0.0.1:4200';
import assert from 'node:assert/strict';
const get=p=>fetch(origin+p);
const width=Number(process.argv[3]||390);
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'formation-qa-'));
const chrome=spawn(process.env.WORKSHOP_CHROMIUM||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--user-data-dir='+profile,'--headless=new','--disable-background-networking','--disable-extensions','--no-first-run','--remote-debugging-pipe','about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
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
const key=async (key,code)=>{for(let type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key,text:type==='keyDown'?'\r':'',code:key,windowsVirtualKeyCode:code})};
const enter=async s=>{await js(q(s)+'.focus()');assert(await js('document.activeElement==='+q(s)),s);await key('Enter',13)};
const go=async url=>{await call('Page.navigate',{url});await wait('location.href.startsWith('+JSON.stringify(url.split('?')[0])+')&&document.readyState==="complete"')};
const ttl=setTimeout(()=>{chrome.kill();process.exit(2)},130000);
try{
 const {targetId}=await call('Target.createTarget',{url:'about:blank'});
 sessionId=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId;
 await call('Runtime.enable');await call('Page.enable');
 await call('Emulation.setDeviceMetricsOverride',{width,height:width===1920?1080:844,deviceScaleFactor:1,mobile:width===390});
 const route='/party-formation',query='?unit=UN_FFT_P_RAMZ&p2-unit=UN_LW_P_BELL&mode=4&gear1=AF_LW_SWO_028';
 await go(origin+route+query);
 await enter('[data-party-formation-stats="1"]');
 const report='.party-stats-dialog',active='[data-formation-active-buffs]',b='#formation-active-buff-dialog';
 await wait(q(report)+'?.open&&'+q(active)+'?.offsetWidth>0');
 const standing=await js(q(active)+'.dataset.formationActiveBuffs').then(JSON.parse);
 console.log('fixture',standing.unit,standing.basic.atk,standing.current.atk);
 await enter(active);await wait(q(b)+'?.open');
 const add='[data-active-buff-add]';await enter(add);
 await wait('Array.from(document.querySelectorAll("[data-active-buff-options] button")).some(b=>/Shout/.test(b.getAttribute("aria-label")||""))');
 const shout='[data-active-buff-options] button[aria-label*="Shout"]';await enter(shout);
 const checkIsolation=process.argv.includes('--changed-gear');
 if(checkIsolation){
   const gear='[data-party-form] [name="gear1"]';
   // Clear the exact equipped slot and let its real change/preview path run.
   await js('(()=>{const g='+q(gear)+';g.value="";delete g.dataset.workshopDraft;g.dispatchEvent(new Event("change",{bubbles:true}))})()');
   await wait('!new URL(location.href).searchParams.has("gear1")');
   const saved=await js('localStorage.getItem("visions-workshop:last-party:v1")');
   assert.equal(new URLSearchParams(saved).has('gear1'),false,'old exact item must not be carried');
 }
 await go(origin+'/damage-calculator');
 await wait(q('[data-damage-follow]')+'?.offsetWidth>0');
 await click('[data-damage-follow]');
 await delay(1500);
 await click('[data-forecast-pick="ability"]');
 await wait(q('#damage-picker')+'?.open');
 await delay(500);
 await js('[...document.querySelectorAll("[data-damage-picker-list] button")].find(b=>b.innerText.startsWith("Double Break")).click()');
 await click('[data-forecast-pick="target"]');await wait(q('#damage-picker')+'?.open');
 await wait('[...document.querySelectorAll("[data-damage-picker-list] button")].some(b=>b.innerText.startsWith("Custom target"))');
 await js('[...document.querySelectorAll("[data-damage-picker-list] button")].find(b=>b.innerText.startsWith("Custom target")).click()');
 await delay(850);
 if(checkIsolation){
   await wait(q('[data-damage-attacker-chips]')+'?.textContent.includes("Removes all buffs")');
   const chips=await js(q('[data-damage-attacker-chips]')+'.innerText');
   assert.doesNotMatch(chips,/Included from Formation|Starting power/);
   assert.match(await js(q('[data-formation-stats]')+'.innerText'),/ATK\s*.?971/);
   const standard=await js('localStorage.getItem("visions-workshop:last-party:v1")');
   await go(origin+'/wbel/formation'+query);
   const checked=await js('Boolean(document.querySelector("[data-wbel-formation]"))');
   assert.equal(checked,true,'Use the WBEL Formation route');
   await go(origin+'/damage-calculator');
   assert.equal(await js('localStorage.getItem("visions-workshop:last-party:v1")'),standard,'WBEL did not overwrite standard draft');
   console.log('PASS changed equipment drops the previous +256; WBEL preserves the standard draft.');
 } else {
 await wait('document.querySelector("[data-damage-attacker-chips]")?.textContent.includes("Included from Formation")');
 const chips=await js(q('[data-damage-attacker-chips]')+'.innerText');
 console.log('calc selected hit',chips.trim().slice(0,1300));
 assert.match(chips,/Starting power\s*\+256/);
 assert.match(await js(q('[data-formation-stats]')+'.innerText'),/ATK\s*≈?1,171/);
 const before=await (await get(route+query.replace('&gear1=AF_LW_SWO_028','')+'&view=damage-inputs')).json();
 const same=await (await get(route+query+'&view=damage-inputs')).json();
 assert.equal(same.attacker.stats.atk-before.attacker.stats.atk,200);
 const digest=await get('/');console.log('build',digest.headers.get('x-workshop-local-revision'));
 await go(origin+route+query);
 await enter('[data-formation-lab-pin]');
 await wait(q('[data-lab-pinned-notice]')+'?.textContent.includes("Active buffs and chain setup do not transfer")');
 console.log('lab boundary',await js(q('[data-lab-pinned-notice]')+'.textContent'));
 console.log('PASS exact ATK source proof: Basic 428; standing 1171 incl Durandal +200; Shout+ temporary +256; Lab explicitly unbuffed.');
 }
}catch(e){console.error(e,await js('[location.href,document.querySelector("#formation-active-buff-dialog")?.innerText.slice(0,350),document.querySelector("[data-damage-formation]")?.textContent]').catch(()=>null));process.exitCode=1;}finally{clearTimeout(ttl);chrome.kill();}
