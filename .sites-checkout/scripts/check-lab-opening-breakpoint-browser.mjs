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
 await call('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:1080,deviceScaleFactor:1,mobile:width===390});
 await go(origin+'/robots.txt');
 const draft='visions-workshop:last-party:v1',saves='visions-workshop:formation-templates:v1';
 const pin=async search=>(await (await get('/party-formation'+search+'&view=lab-pin')).json()).search;
 const initial=await pin(query);
 const teams=[{name:'Practice opponent',search:'?unit=UN_LW_P_NASR&mode=4'},{name:'Wrong two slots',search:initial.replace('AF_FF7R_ACC_003_5','AF_LW_SWO_016').replace('UN_LW_S_ODIN','UN_LW_S_IFRT')}];
 const stored=()=>js('JSON.stringify(['+[draft,saves].map(k=>'localStorage.getItem('+JSON.stringify(k)+')').join()+'])');
 await js('localStorage.setItem('+JSON.stringify(draft)+','+JSON.stringify(initial)+');localStorage.setItem('+JSON.stringify(saves)+','+JSON.stringify(JSON.stringify(teams))+')');

 await go(origin+'/party-formation'+initial);
 const link='[data-formation-lab-pin]';
 await wait(q(link)+'?.disabled===false');
 assert(await js(q(link)+'.offsetWidth>0'));
 await delay(450);
 const original=await stored();
 const invalid=await get('/party-formation'+initial.replace('AF_FF7R_ACC_003_5','AF_ACC_LW_KTON_02_1')+'&view=party-export');
 assert.equal(invalid.status,400);
 console.log('PASS illegal equipment rejected',JSON.stringify(await invalid.json()).slice(0,180));
 const assertUnchanged=async()=>assert.equal(await stored(),original);
 await enter(link);
 await wait(q('[data-guide=jump]'));
 const side='[data-lab-side=b]';
 const chooseSaved=async (s,n)=>{
  await enter('[data-lab-saved-picker]:has('+s+') [data-lab-open-saves]');
  await enter('[data-lab-saved-value="'+n+'"]');
 };
 await chooseSaved(side,1);
 const snapshot=await js('JSON.parse(sessionStorage.getItem("visions-workshop:formation-lab-baseline:v1"))');
 assert.equal(snapshot.mode,'4');assert.equal(new URLSearchParams(snapshot.search).get('statue-lion'),'10');assert.equal(snapshot.search,initial);
 await assertUnchanged();
 await wait('!'+q('[data-lab-board]')+'.hidden');
 await enter('[data-guide=jump]');await delay(350);
 assert.equal(await js('document.activeElement.tagName'),'SUMMARY');
 await chooseSaved('[data-lab-swap-variant]',2);
 await enter('[data-lab-swap-load]');
 await wait(q('[data-lab-swap-status]')+'.textContent.includes("exactly one")');
 assert(await js(q('[data-guide=return]')+'.disabled'));
 await assertUnchanged();console.log('PASS illegal two-slot variant');
 assert.match(await js(q('[data-lab-pinned-notice]')+'.textContent'),/No verified map or starting tiles/);
 const check=async term=>{
 await js(q('[data-guide=query]')+'.focus()');
 await call('Input.insertText',{text:term});
 await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 assert(await js('document.activeElement==='+q('[data-guide=find]')));
 await key('Enter',13);
 await wait('!'+q('[data-guide=check]')+'.disabled');
 await enter('[data-guide=check]');
 await wait('!'+q('[data-lab-swap-picks]')+'.hidden');
 await enter('[data-guide=pin]');
 console.log(term,await js(q('[data-guide=evidence]')+'.textContent'));
 };
 await check('Hermes Sandals');
 const noGain=await js(q('[data-guide=evidence]')+'.textContent');
 assert.match(noGain,/Damage on hit 307.*307.*Not compared: Damage taken.*Raw gain: AGI.*No gain for this outcome/);
 assert(await js(q('[data-guide=return]')+'.disabled'));


 const send='[data-guide=return]',message='[data-guide=evidence]';
 await enter('[data-guide-goal=defense]');await enter('[data-guide=pin]');
 const blocked=await js(q(message)+'.textContent');
 assert.match(blocked,/Damage taken not verified.*Missing defense inputs: Unit Attack Res/);
 assert(await js(q(send)+'.disabled'),blocked);
 const inCard=await js('[...document.querySelectorAll(".lab-swap-result")].find(n=>n.querySelector("h3")?.textContent.startsWith("Incoming"))?.textContent');
 assert.match(inCard,/Damage on hitNot verifiedNot verified[—-]/);
 assert.match(inCard,/Hit chance[0-9]/);
 await enter('[data-guide-goal=opens]');await enter('[data-guide=pin]');
 assert(!(await js(q(send)+'.disabled')),await js(q(message)+'.textContent'));
 assert.match(await js(q(message)+'.textContent'),/Two-unit CT opening: Nasha acts first.*→ acts first/);
 const incoming='[data-lab-swap-defense]',distance='input[name="panelDistance"]';
 assert.match(await js(q('[data-lab-opener-scope]')+'.textContent'),/damage, hit chance and crits.*not predicted/);
 const oldMove=await js(q(incoming)+'.selectedOptions[0].textContent');
 const oldProof=await js(q(message)+'.textContent');
 const threatProof=await js(`[...document.querySelectorAll('[data-lab-threat-matrix] td button')].filter(n=>n.getAttribute('aria-label')?.startsWith('Nasha vs. Mont Leonis')).map(n=>n.textContent)`);
 assert.equal(threatProof.length,1);
 assert.match(threatProof[0],/Damage \/ HP margin not verified/);
 await js(`document.querySelector('[data-lab-threat-matrix] details').open=true;[...document.querySelectorAll('[data-lab-threat-matrix] td button')].find(n=>n.getAttribute('aria-label')?.startsWith('Nasha vs. Mont Leonis')).click()`);
 const matrixProof=await js(q('.lab-threat-inspector')+'.textContent');
 assert.match(matrixProof,/Blade Bash.*Missing defense inputs: Unit Attack Res/);
 assert.match(matrixProof,/Unit \/ Area ResNot verified/);
 assert.match(matrixProof,/Hit chance[^0-9]*100/);
 assert.doesNotMatch(matrixProof,/Reaches target max HP|below target max HP/);
 const openingActions=await js(q('[data-lab-opening-actions]')+'.textContent');
 assert.match(openingActions,/Mont Leonis.*Nasha.*Readiness is modeled; executing these attacks is not confirmed/);
 assert(openingActions.includes('Nasha: '+oldMove+' (result not verified)'),openingActions);
 console.log('Opening Timeline',openingActions);

 assert(oldProof.includes('selected opponent attack: '+oldMove),oldProof);
 const alt=await js('[...'+q(incoming)+'.options].filter(o=>o.value&&!o.disabled&&o.value!=='+q(incoming)+'.value).map(o=>[o.value,o.textContent])[0]');
 assert(alt&&alt[1]!==oldMove,'fixture needs a second valid opponent attack, not an alias of the current selection');
 const choices='[data-lab-combat-picker]:has('+incoming+') .lab-combat-options button[value='+JSON.stringify(alt[0])+']';
 await enter(choices);
 await wait(q(send)+'.disabled&&'+q(message)+'.textContent.includes("Pin again")');
 await set(distance,'3');
 await enter('[data-guide=pin]');
 const proof=await js(q(message)+'.textContent');
 assert(!await js(q(send)+'.disabled'),proof);
 assert(proof.includes('selected opponent attack: '+alt[1]),proof);
 assert(proof.includes('Manual distance: 3 panels.'),proof);
 assert(!proof.includes('selected opponent attack: '+oldMove+'.'),proof);
 await assertUnchanged();
 await enter(send);
 await wait('location.search.includes("lab-preview=variant")&&document.readyState==="complete"');
 const summary=await js(q('[data-guide=summary]')+'.textContent');
 assert(summary.includes('selected opponent attack: '+alt[1])&&summary.includes('Manual distance: 3 panels.'),summary);
 assert.match(await js(q('[data-guide=summary]')+'.textContent'),/Two-unit CT opening: Nasha acts first.*→ acts first/);
 await assertUnchanged();
 console.log('PASS real opener threshold: Mont with Hermes Sandals readies before Nasha; exact unsaved preview');
}catch(e){
 console.log('FAIL',String(e),await js(`[location.pathname,...['[data-formation-feedback]','[data-lab-status]','[data-lab-swap-status]','[data-lab-pinned-notice]','[data-guide=evidence]'].map(s=>document.querySelector(s)?.innerText?.slice(0,180))]`).catch(()=>null));
 process.exitCode=1;
}finally{clearTimeout(ttl);chrome.kill();server.close();}
