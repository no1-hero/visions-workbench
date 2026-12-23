import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const owner='fixture@example.test',DB={prepare(){return{bind(){return this;},async first(){return null;},async all(){return {results:[]};}}},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=(path,query={},authorized=true)=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(query),{headers:authorized?{'oai-authenticated-user-email':owner}:{}}),{DB,WORKSHOP_OWNER_EMAIL:owner});
const base={mode:'4',unit:'UN_LW_P_LSWL','p2-unit':'UN_FFT_P_GFGR','p3-unit':'UN_FF1_P_WROL',gear1:'AF_FF7R_ACC_003_5',gear3:'AF_ACC_LW_KTON_02_1',esper:'UN_LW_S_ODIN',card1:'VC_FF14_MV6'};
const panels=html=>[...html.matchAll(/data-formation-equipped-stats="([^"]+)"/g)].map(m=>JSON.parse(m[1].replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&')));
for(const route of ['/party-formation','/wbel/formation']){
 const html=await (await get(route,base)).text();
 assert.match(html,/class="client-stats-dialog party-unequip-dialog"[^>]*aria-describedby="party-unequip-message"/);
 for(const slot of ['gear1','gear3','esper','card1']){
   const row=panels(html).find(x=>x.itemId===base[slot]);assert.equal(row.wearer.name,'Lasswell');
   assert.equal(row.wearer.slot,1);assert.equal(row.wearer.field,slot);assert.match(row.wearer.art,/^\/art\//);
 }
 for(const [slot,q] of [['card1','Dawntrail'],['gear3','Reminiscent Hairpin'],['esper','Odin']]){
   const query={...base,view:'party-picks',member:'2','for-unit':base['p2-unit'],slot,q};
   assert.ok(!(await (await get(route,query)).json()).items.some(x=>x.id===base[slot]));
   const result=await (await get(route,{...query,'show-equipped':'1'})).json();
   assert.deepEqual(result.items.find(x=>x.id===base[slot])?.moveFrom.map(x=>[x.slot,x.field]),[[1,slot]]);
 }
}
const d={mode:'4',unit:'UN_LW_P_MONT','p2-unit':'UN_LW_P_MONT_01','p3-unit':'UN_FF5_P_LENA',gear1:'AF_LW_SWO_028'};
const picked=await (await get('/party-formation',{...d,view:'party-picks',member:'2','for-unit':d['p2-unit'],q:'Durandal',slot:'gear1','show-equipped':'1'})).json();
const exact=picked.items.find(x=>x.id===d.gear1);assert.ok(exact.singleCopy);assert.equal(exact.moveFrom[0].slot,1);
const duplicate=await (await get('/party-formation',{...d,view:'party-stats','p2-gear1':d.gear1})).json();
assert.equal(duplicate.canShare,false);assert.match(duplicate.loadoutConflicts['p2-gear1'],/Only one copy of Durandal/);
for(const [id,name] of [['AF_LW_SWO_016','Excalibur'],['AF_FFT_SWO_002','Lesalia Royal Guard Standard-Issue Sword']]){
 const options=await (await get('/party-formation',{...d,gear1:id,view:'party-picks',member:'2','for-unit':d['p2-unit'],q:name,slot:'gear1','show-equipped':'1'})).json();
 assert.equal(options.items.find(x=>x.id===id)?.singleCopy,true);
 const doubled=await (await get('/party-formation',{...d,view:'party-stats',gear1:id,'p2-gear1':id})).json();
 assert.match(doubled.loadoutConflicts['p2-gear1'],/Only one copy/);
}
const copies=await (await get('/party-formation',{...d,view:'party-stats',gear1:base.gear1,'p2-gear1':base.gear1})).json();
assert.equal(copies.canShare,true);assert.deepEqual(copies.loadoutConflicts,{});
assert.equal((await get('/wbel/formation',base,false)).status,403);
console.log('Wearer metadata, visible move sources, archive cap 1 rule, ordinary copies and WBEL access passed.');
