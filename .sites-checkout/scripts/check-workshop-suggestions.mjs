import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';

const sql=new DatabaseSync(':memory:');
sql.exec(await readFile(new URL('../drizzle/0003_workshop_suggestions.sql',import.meta.url),'utf8'));
let reads=0,writes=0;
const DB={prepare(query){const stmt=sql.prepare(query);return {bind(...args){return {
  async first(){reads++;return stmt.get(...args)??null;},
  async all(){reads++;return {results:stmt.all(...args)};},
  async run(){writes++;return {meta:stmt.run(...args)};},
};}};}};
const host='https://workshop.test';
const endpoint='/suggestions';
const inbox='/suggestions/inbox';
const signedIn={'oai-authenticated-user-id':'player-one','oai-authenticated-user-email':'player@example.test'};
const stranger={'oai-authenticated-user-id':'player-two','oai-authenticated-user-email':'other@example.test'};
const owner={'oai-authenticated-user-id':'workshop-owner','oai-authenticated-user-email':'owner@example.test'};
const req=(path,opts={},env={DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'})=>worker.fetch(new Request(host+path,opts),env);
const post=(fields={},identity=signedIn,headers={})=>req(endpoint,{method:'POST',headers:{origin:host,...identity,...headers},
  body:typeof fields==='string'?fields:new URLSearchParams({kind:'bug',title:'A test suggestion',details:'Expected a menu.',...fields})});
const state=()=>sql.prepare('SELECT * FROM workshop_suggestions ORDER BY created_at,id').all();

for(const path of ['/', '/changelog', '/damage-calculator', endpoint]){
  const r=await req(path);
  assert.equal(r.status,200,path);
  const html=await r.text();
  assert.equal((html.match(/data-workshop-mailbox title="Suggestions" aria-label="Suggestions" href="\/suggestions"/g)||[]).length,1);
  assert.match(html,/class="workshop-sidebar-heading"[\s\S]*?data-workshop-sidebar-toggle[\s\S]*?data-workshop-mailbox[\s\S]*?<\/div>/);
  assert.match(html,/class="mailbox-open"[\s\S]*?class="mailbox-closed"/);
  if(path===endpoint)assert.doesNotMatch(html,/data-workshop-mailbox-hint/);
  else assert.match(html,/data-workshop-mailbox-hint hidden[\s\S]*?aria-label="Dismiss mailbox hint"/);
  assert.doesNotMatch(html,/href="\/suggestions\/inbox"/,path+' does not reveal the inbox to public visitors');
}
const anon=await req(endpoint);
assert.equal(anon.headers.get('x-robots-tag'),'noindex, nofollow');
assert.match(await anon.text(),/href="\/signin-with-chatgpt\?return_to=%2Fsuggestions"/);
const form=await (await req(endpoint,{headers:signedIn})).text();
assert.match(form,/<form[^>]*method="post" action="\/suggestions"/);
for(const name of ['Balance idea','Bug report','Feature request'])assert.ok(form.includes(name));
assert.doesNotMatch(form,/player@example\.test|player-one/);

const before=reads;
assert.equal((await req(inbox)).status,403);
assert.equal((await req(inbox,{headers:signedIn})).status,403);
assert.equal((await req(inbox,{headers:{'oai-authenticated-user-email':'owner@example.test'}})).status,403);
assert.equal(reads,before,'private access check runs before database read');
assert.equal((await post({},{})).status,401);
assert.equal((await post({},signedIn,{origin:'https://other.test'})).status,403);
assert.equal((await post({},signedIn,{origin:''})).status,403);
assert.equal((await post({},signedIn,{'content-type':'text/plain'})).status,415);
assert.equal((await post('a'.repeat(27001),signedIn,{'content-type':'application/x-www-form-urlencoded'})).status,413);
for(const fields of [{kind:'toString'},{title:' '.repeat(6)},{title:'x'.repeat(101)},{details:'x'.repeat(1501)},
  {reference:'javascript:alert(1)'},{reference:'http://replays.test/round-1'},{reference:'https://user:secret@replays.test/'},
  {reference:'https://host.test/'+ 'a'.repeat(520)}]){
  assert.equal((await post(fields)).status,400);
}
assert.equal(state().length,0);
assert.equal(writes,0);

const first=await post({title:'A <portrait> disappears',details:'Case: <b>Unique regression</b>\nExpected: stays visible.',reference:'https://replays.test/a?b=1&c=2'});
assert.equal(first.status,303);
const receipt=first.headers.get('location');
assert.match(receipt,/^\/suggestions\?sent=[0-9a-f-]{36}$/);
assert.equal(first.headers.get('cache-control'),'no-store');
assert.equal(state().length,1);
assert.equal(state()[0].submitter_id,'player-one');
assert.doesNotMatch(JSON.stringify(state()),/player@example\.test/);
assert.match(await (await req(receipt,{headers:signedIn})).text(),/Letter delivered/);
for(const identity of [undefined,stranger]){
  assert.doesNotMatch(await (await req(receipt,{headers:identity})).text(),/Letter delivered|Unique regression/);
}
const inboxResponse=await req(inbox,{headers:owner});
assert.equal(inboxResponse.status,200);
assert.equal(inboxResponse.headers.get('cache-control'),'no-store');
assert.equal(inboxResponse.headers.get('referrer-policy'),'no-referrer');
const queue=await inboxResponse.text();
assert.match(queue,/A &lt;portrait&gt; disappears/);
assert.match(queue,/&lt;b&gt;Unique regression&lt;\/b&gt;/);
assert.match(queue,/href="https:\/\/replays\.test\/a\?b=1&amp;c=2" rel="nofollow noopener noreferrer"/);
assert.match(queue,/class="workshop-suggestion-reference-host">replays\.test<\/span>/);
assert.doesNotMatch(queue,/player-one|player@example\.test|<portrait>|<b>Unique regression|sent=/);
assert.equal((await req(inbox,{method:'DELETE',headers:owner})).status,405);
assert.equal((await req(endpoint,{method:'PATCH',headers:signedIn})).status,405);

const bursts=await Promise.all(Array.from({length:8},()=>post({kind:'feature'})));
assert.equal(bursts.filter(r=>r.status===303).length,4);
assert.equal(bursts.filter(r=>r.status===429).length,4);
assert.equal(state().length,5);
assert.equal((await post({},stranger)).status,303);
assert.equal((await req('/api/v1/suggestions')).status,404);

console.log('Suggestions form, migration, private receipts and owner inbox, body/origin limits, escaping, and atomic per-account limit passed.');

// Exercise the production behavior with fresh, dismissed and storage-disabled visitors.
const {runInNewContext}=await import('node:vm');
const navigation=(await (await req('/workshop-navigation.mailbox-v1.js')).text());
const mailboxScript=navigation.slice(navigation.lastIndexOf('// The hint is local'));
assert.ok(mailboxScript.includes('mailbox-hint-dismissed'));
const storage=new Map();
const visit=({hasHint=true,blocked=false}={})=>{
  const events={},attributes=new Set(),windows={};
  const dismiss={addEventListener(key,cb){events[key]=cb;}};
  const hint={hidden:true,querySelector(){return dismiss;}};
  const link={focused:false,addEventListener(key,callback){events['link-'+key]=callback;},
    toggleAttribute(key,show){if(show)attributes.add(key);else attributes.delete(key);},focus(){this.focused=true;}};
  runInNewContext(mailboxScript,{document:{querySelector(selector){return selector.includes('-hint')?(hasHint?hint:null):link;}},
    localStorage:{getItem(key){if(blocked)throw Error('blocked');return storage.get(key);},setItem(key,value){if(blocked)throw Error('blocked'); storage.set(key,value);}},
    window:{addEventListener(key,cb){windows[key]=cb;}}});
  return {hint,link,events,attributes,windows};
};
const one=visit(),other=visit();
assert.equal(one.hint.hidden,false);
assert.ok(one.attributes.has('data-mailbox-unread'));
one.events.click();
assert.equal(one.hint.hidden,true);
assert.ok(one.link.focused);
assert.ok(!one.attributes.has('data-mailbox-unread'));
assert.equal(visit().hint.hidden,true,'Dismissal survives reload/navigation');
other.windows.storage({key:'visions-workshop:mailbox-hint-dismissed:v1'});
assert.equal(other.hint.hidden,true,'Other tabs pick up dismissal');
const blocked=visit({blocked:true});
assert.equal(blocked.hint.hidden,false);
blocked.events.click();
assert.equal(blocked.hint.hidden,true);
assert.ok(!visit({hasHint:false}).attributes.has('data-mailbox-unread'));
console.log('Mailbox first-visit, dismissal, reload, cross-tab behavior, and blocked storage passed.');
