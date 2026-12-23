import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import worker from '../dist/server/index.js';

const owner='formation-fixture@example.test';
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const routes=['/party-formation','/wbel/formation'];
const unit='UN_LW_P_LSWL', banned='UN_LW_P_ALIA_03';
const party={mode:'4',unit,'p2-unit':'UN_FFT_P_GFGR','p3-unit':'UN_FF1_P_WROL'};
const endpoints=async(path,params={},authorized=true)=>{
 const url=new URL(path,'https://workshop.test');
 url.search=new URLSearchParams(params);
 return worker.fetch(new Request(url,{headers:authorized?{'oai-authenticated-user-email':owner}:{}}),{DB,WORKSHOP_OWNER_EMAIL:owner});
};
const pair=async(params={},body='json')=>Promise.all(routes.map(async path=>{
 const response=await endpoints(path,params);
 assert.equal(response.status,200,path);
 return response[body]();
}));
const [regular,newLeague]=await pair({},'text');
const statueKeys=['snake','cow','giraffe','lion','hunt'];
const settings=html=>({mastery:/name="account-mastery60"[^>]* checked/.test(html),statues:statueKeys.map(key=>
  html.match(new RegExp('name="statue-'+key+'">([\\s\\S]*?)</select>'))?.[1].match(/<option value="(\d*)" selected/)?.[1])});
assert.deepEqual(settings(regular),{mastery:true,statues:['5','5','5','5','5']});
assert.deepEqual(settings(newLeague),settings(regular),'same defaults when neither view has an explicit build');
const views=await pair({...party,'statue-snake':'8','statue-cow':'0','account-mastery60':'0'},'text');
assert.deepEqual(settings(views[0]),{mastery:false,statues:['8','','','','']});
assert.deepEqual(settings(views[1]),settings(views[0]),'opening either explicit URL must not change its settings');
const common=['data-party-pick-query','data-party-pick-reset','data-party-equipment-filters','data-party-unit-filters','data-party-esper-filters','data-party-card-filters','data-party-equip-type','data-party-pick-own','data-party-pick-grid','data-party-pick-current','data-formation-template-load','data-formation-draft-adopt','data-formation-draft-undo'];
for(const name of common)for(const html of views)assert.ok(html.includes(name),name+' missing from a Formation surface');
assert.match(views[0],/data-formation-mode/);
assert.doesNotMatch(views[1],/data-formation-mode/);
assert.match(views[1],/data-party-picker-rules/);

const assertEquivalentPicker=async (slot,q,extra={})=>{
 const responses=await pair({...party,view:'party-picks',slot,q,member:'1','for-unit':unit,...extra});
 const [one,two]=responses;
 assert.ok(one.items?.length,slot+': the representative case must actually return a match');
 assert.deepEqual(two.items,one.items,slot+': same results, effects, routes, eligibility and profiles in both viewers');
 return one.items;
};
const purple=await assertEquivalentPicker('gear1','Purple Lightning',{'own-equipment':'1','equip-type':'AFGROW_ASS_50'});
assert.equal(purple[0].equipmentProfile.label,'Assault');
await assertEquivalentPicker('gear3','Sky-Soaring Boots');
for(const slot of ['card1','card2'])await assertEquivalentPicker(slot,'I Could Kiss You!');
const espers=await assertEquivalentPicker('esper','',{'stat-rule':'Aim >= 22 AND AGI >= 19'});
assert.ok(espers.some(item=>item.name==='Sahagin Prince'&&item.boardRouteStats?.agi===21&&item.boardCommit?.nodes.length));
const [stdUnits,wbelUnits]=await pair({...party,view:'party-picks',slot:'unit',q:'Lasswell'});
assert.equal(stdUnits.items[0]?.id,unit);
assert.equal(wbelUnits.items[0]?.id,unit);
assert.match(wbelUnits.items[0].detail,/T1 · 100 WBEL cost/);
assert.doesNotMatch(stdUnits.items[0].detail,/WBEL cost/);
const [seen,excluded]=await pair({...party,view:'party-picks',slot:'unit',q:banned});
assert.ok(seen.items.some(row=>row.id===banned),'negative control genuinely exists in standard catalogue');
assert.equal(excluded.items.length,0,'WBEL filtering is deliberately not an all-roster mirror');
assert.equal((await endpoints(routes[1],{...party,view:'party-picks',slot:'unit'},false)).status,403);
const [normalExport,leagueExport]=await pair({...party,view:'party-export',mode:'4',commander:'UN_LW_P_GRSR_04'});
assert.equal(leagueExport.mode,4);
assert.ok(normalExport.commander);
assert.equal(leagueExport.commander,undefined);
const overridden=await endpoints(routes[1],{...party,view:'party-export',mode:'1',commander:'UN_LW_P_GRSR_04','p4-unit':unit});
assert.equal(overridden.status,200);
const fixed=await overridden.json();
assert.equal(fixed.mode,4);
assert.equal(fixed.commander,undefined);
assert.equal(fixed.members.length,3);

const source=await readFile(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
const slice=(begin,end)=>source.slice(source.indexOf(begin),source.indexOf(end,source.indexOf(begin)));
const classify=slice('  const partyStorageKey=','  const undoDisband=');
const draftGuard=slice('  const rememberParty=','  undoDisband?.addEventListener');
for(const league of [false,true]){
 const protector=runInNewContext('(function(league,incoming,localStorage){const location={href:incoming.href},document={querySelector(){return null}},partyForm=document,formationEditor=null,paintDraftStatus=()=>{},storageFailed=()=>{},hasPartyUnit=params=>params.has("unit");let restoringParty=false,draftAvailable=true,draftStorageFailed=false;'+classify+draftGuard+';return {viewingSharedParty,rememberParty,partyStorageKey}})',{URL,URLSearchParams});
 const standard='visions-workshop:last-party:v1',wbel='visions-workshop:wbel-last-party:v1';
 const values=new Map([[standard,'?unit=OLD_STANDARD'],[wbel,'?unit=OLD_WBEL']]);
 const local={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const incoming=new URL('https://workshop.test/party-formation?unit=SHARED');
 const guard=protector(league,incoming,local);
 const original=values.get(guard.partyStorageKey);
 assert.ok(guard.viewingSharedParty,'a separate current draft is protected in both viewers');
 assert.equal(guard.rememberParty(incoming),false,'opening/exiting the link cannot overwrite the current draft');
 assert.equal(values.get(guard.partyStorageKey),original);
 assert.equal(guard.rememberParty(incoming,false,true),true,'an explicit adopt can still write to the correct draft');
 assert.equal(values.get(guard.partyStorageKey),'?unit=SHARED');
 assert.equal(values.get(league?standard:wbel),league?'?unit=OLD_STANDARD':'?unit=OLD_WBEL');
}
console.log('WBEL/normal Formation share equip/result contracts and fresh account defaults; shared links preserve independent drafts, while league bans, cost, access and Commander rules stay distinct.');
