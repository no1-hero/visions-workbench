// Build first, then run with CHROMIUM=/path/to/chromium if it is not on PATH.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const {default:worker}=await import(new URL('../dist/server/index.js',import.meta.url));
const DB={prepare(){return {bind(){return this;},async first(){return null;},async all(){return {results:[]}}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const fixture=createServer(async (req,res)=>{
  if(req.url==='/__fixture')return res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html>');
  try{
    const response=await worker.fetch(new Request(new URL(req.url,origin)),{DB});
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch(error){res.writeHead(500).end(String(error));}
});
await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+fixture.address().port;
const profile=await mkdtemp(join(tmpdir(),'workshop-team-lab-test-'));
const chrome=spawn(process.env.CHROMIUM||'chromium',['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-pipe','--user-data-dir='+profile],{stdio:['ignore','ignore','inherit','pipe','pipe']});
chrome.stdio[3].on('error',()=>{});
chrome.stdio[4].on('error',()=>{});
const pending=new Map();let id=0,buffer='';
chrome.stdio[4].setEncoding('utf8');
chrome.stdio[4].on('data',chunk=>{
  buffer+=chunk;let end;
  while((end=buffer.indexOf('\0'))!==-1){
    const message=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);
    if(!pending.has(message.id))continue;
    const {resolve,reject,timer}=pending.get(message.id);clearTimeout(timer);pending.delete(message.id);
    if(message.error)reject(new Error(message.error.message));else resolve(message.result);
  }
});
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const seq=++id,timer=setTimeout(()=>{pending.delete(seq);reject(new Error('No Chromium response for '+method));},10000);
  pending.set(seq,{resolve,reject,timer});
  chrome.stdio[3].write(JSON.stringify({id:seq,method,params,sessionId})+'\0');
});
try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const api=(method,params)=>send(method,params,sessionId);
  const evaluate=async expression=>{
    const r=await api('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    return r.result.value;
  };
  async function until(expression){
    for(let attempt=0;attempt<120;attempt++){
      try{if(await evaluate(expression))return;}catch{}
      await sleep(100);
    }
    throw new Error('Timed out waiting for '+expression+'; '+await evaluate("location.href+' · '+document.querySelector('[data-lab-status]')?.textContent"));
  }
  const navigate=path=>api('Page.navigate',{url:origin+path});
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  await api('Emulation.setDeviceMetricsOverride',{width:360,height:820,deviceScaleFactor:1,mobile:true});
  await navigate('/__fixture');
  await until("location.pathname==='/__fixture'");
  const key='visions-workshop:formation-templates:v1';
  await evaluate(`localStorage.setItem('${key}',JSON.stringify([
    {name:'Agile Delta',search:'?unit=UN_LW_P_ELDE'},
    {name:'Bulwark Echo',search:'?unit=UN_LW_P_RUFF'},
    {name:'Long Formation Name For Search Test',search:'?unit=UN_FF5_P_BATZ'}
  ]));localStorage.setItem('visions-workshop:last-party:v1','?unit=UN_LW_P_ELDE');`);
  await navigate('/matchup-lab');
  await until("!!document.querySelector('[data-lab-open-saves]')");
  await click('[data-lab-saved-picker]:has([data-lab-side=a]) [data-lab-open-saves]');
  await until("document.querySelector('[data-lab-save-dialog]')?.open");
  assert.equal(await evaluate("document.activeElement.matches('[data-lab-save-search]')"),true);
  const search=async query=>evaluate(`(()=>{const el=document.querySelector('[data-lab-save-search]');el.value=${JSON.stringify(query)};el.dispatchEvent(new Event('input',{bubbles:true}));return [...document.querySelectorAll('[data-lab-saved-value]')].map(el=>el.textContent)})()`);
  assert.deepEqual(await search('Does not exist'),[]);
  assert.match(await evaluate("document.querySelector('[data-lab-save-count]').textContent"),/No saved formations match/);
  assert.deepEqual(await search('DELTA'),['Agile Delta']);
  await api('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await api('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await until("!document.querySelector('[data-lab-save-dialog]').open && document.querySelector('[data-lab-side=a]').value==='1' && document.activeElement.matches('[data-lab-open-saves]')");
  assert.equal(await evaluate("document.activeElement.getAttribute('aria-label')"),'Formation A source: Agile Delta');
  assert.equal(await evaluate("document.querySelector('[data-lab-side=b]').value"),'');
  await click('[data-lab-saved-picker]:has([data-lab-side=b]) [data-lab-open-saves]');
  assert.deepEqual(await search('echo'),['Bulwark Echo']);
  await click('[data-lab-saved-value="2"]');
  await until("!document.querySelector('[data-lab-open-map]').disabled");
  await click('[data-lab-value="1"]');
  await until("!document.querySelector('[data-lab-open-map]').disabled && document.querySelector('[data-lab-settings-summary]').textContent.startsWith('Quest')");
  assert.equal(await evaluate("document.querySelectorAll('.formation-matchup-sides select,.lab-choice-group select').length"),0);
  assert.equal(await evaluate("document.documentElement.scrollWidth<=360"),true);
  await api('Page.reload');
  await until("!document.querySelector('[data-lab-open-map]').disabled");
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-lab-side]')].map(el=>el.value)"),['1','2']);
  await click('[data-lab-saved-picker]:has([data-lab-side=a]) [data-lab-follow-button]');
  await until("!document.querySelector('[data-lab-open-map]').disabled && document.querySelector('[data-lab-side=a]').value==='live'");
  assert.equal(await evaluate("document.querySelector('[data-lab-side=b]').value"),'2');
  await click('[data-lab-saved-picker]:has([data-lab-side=a]) [data-lab-open-saves]');
  assert.deepEqual(await search('delta'),['Agile Delta']);
  await click('[data-lab-saved-value="1"]');
  await until("!document.querySelector('[data-lab-open-map]').disabled");
  await click('[data-lab-value="1"]');
  await until("!document.querySelector('[data-lab-open-map]').disabled && document.querySelector('[data-lab-settings-summary]').textContent.startsWith('Quest')");
  await click('[data-lab-open-map]');
  await until("location.pathname==='/map-browser' && document.querySelector('.friend-map-side-portraits')");
  const token=await evaluate("JSON.parse(sessionStorage.getItem('visions-workshop:matchup-map-handoff:v1'))");
  assert.deepEqual([token.mode,token.sides.a.name,token.sides.b.name],['1','Agile Delta','Bulwark Echo']);
  assert.equal((await evaluate(`localStorage.getItem('${key}')`)).includes('Agile Delta'),true);
  console.log('Team Lab at 360px: keyboard search, focus return, separate A/B, saved/reload/current controls, Quest calculation, real Map roster import passed.');
}finally{
  chrome.kill();fixture.closeAllConnections();fixture.close();
  await new Promise(resolve=>{if(chrome.exitCode!=null||chrome.signalCode!=null)resolve();else chrome.once('exit',resolve);});
  await rm(profile,{recursive:true,force:true});
}
