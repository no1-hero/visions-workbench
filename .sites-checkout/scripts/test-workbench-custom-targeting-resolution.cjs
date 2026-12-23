// Shared resolver regression for custom and modified targeting tuples.
const assert=require('node:assert/strict');
const origin='http://127.0.0.1:4200';
const root=origin+'/_offline/wotv-record-workbench';
(async()=>{
 const dataResponse=await fetch(root+'/data');
 const revision=dataResponse.headers.get('x-workshop-local-revision');
 const model=await dataResponse.json();
 const uid='UN_FF7_P_AERT',id='SK_FF7_EC_AERT_C_01B';
 assert(model.units.some(u=>u.id===uid&&u.records.includes('Skill:'+id)));
 const tuple={range_s:10,range_m:0,range_l:5,range_h:2,eff_s:0,eff_l:1,eff_h:0};
 const query=new URLSearchParams({unit:uid,id,revision:model.revision,rawTargeting:JSON.stringify(tuple)});
 const response=await fetch(root+'/ability-detail?'+query);
 assert.equal(response.status,200);
 const body=await response.json();
 assert.deepEqual(body.tuple.range_s,10);
 assert.deepEqual(body.tuple.range_l,5);
 assert.deepEqual(body.tuple.range_h,2);
 assert.deepEqual(body.tuple.eff_s,0);
 assert.deepEqual(body.tuple.eff_l,1);
 assert.deepEqual(body.tuple.eff_h,0);
 assert.match(body.aim,/Line|line/i);
 assert.match(body.aim,/Plus|plus/i);
 assert.doesNotMatch(body.aim,/No verified tile diagram/i);
 assert.equal(body.tuple.range_m,0);
 for(const range_m of [2,4]){
  const next={...tuple,range_m,range_w:2,eff_w:1};
  query.set('rawTargeting',JSON.stringify(next));
  const result=await fetch(root+'/ability-detail?'+query);
  assert.equal(result.status,200);
  const custom=await result.json();
  for(const k of Object.keys(next))assert.equal(custom.tuple[k],next[k],k);
  assert.match(custom.aim,new RegExp(range_m+'[–-]5 tiles'));
 }
 // A new legal recipient does not require a witness for the whole combination.
 const recipientModes=[0,1,2,10,11,12,20,21,22,30,31,32,40,41,42,90];
 for(const target of recipientModes){
  for(const selectable_target_num of [null,2,3]){
   const effective={target,selfsel:0,range_s:1,range_l:3,range_m:null,range_h:2,eff_s:0,eff_l:0,eff_h:null,selectable_target_num};
   query.set('rawTargeting',JSON.stringify(effective));
   const reply=await fetch(root+'/ability-detail?'+query);
   assert.equal(reply.status,200,'Recipient '+target+', count '+selectable_target_num);
   const view=await reply.json();
   for(const k of Object.keys(effective))assert.equal(view.tuple[k],effective[k],k);
   assert.match(view.aim,/ability-tile-grid/);
  }
 }
 // Unknown native codes remain inspectable, not replaced with a guessed tile.
 query.set('rawTargeting',JSON.stringify({...tuple,range_s:999}));
 const unsupported=await (await fetch(root+'/ability-detail?'+query)).json();
 assert.match(unsupported.aim,/Native code 999/);
 assert.doesNotMatch(unsupported.aim,/ability-tile-grid/);
 query.set('rawTargeting',JSON.stringify({...tuple,range_m:6}));
 assert.equal((await fetch(root+'/ability-detail?'+query)).status,422);

 console.log('PASS',revision,'line cast 0–5 height 2 + Plus radius 1 height 0',body.tuple);
})().catch(e=>{console.error(e);process.exitCode=1});
