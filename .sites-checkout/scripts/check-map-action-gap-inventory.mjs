import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {archiveMechanicGraph,buildMechanicInventory,compareMechanicInventories} from './map-action-gap-inventory.mjs';
const archive=async name=>JSON.parse(gunzipSync(await readFile('worker/api-data/'+name+'.json.gz')));
const [abilities,effects,{triggered}]=await Promise.all(['abilities','effects','mastery-links'].map(archive));
const archiveData={abilities,effects,triggered};
const root='SK_LW_EC_GRSR_03_C_01B_B', graph=archiveMechanicGraph(root,archiveData);
assert.ok(graph['Dynamic aura']?.length>0);
assert.ok(graph['Conditional trigger']?.length>0);
assert.ok(graph['Physical/magic damage reduction']?.some(row=>row.path.includes('SK_LW_GRSR_03_M_2_BB')));
assert.ok(graph['Timed stat modifiers']?.some(row=>row.path.includes('SK_LW_EC_GRSR_03_C_01B_B_C')));
assert.ok(graph['HP healing']?.some(row=>row.path.includes('SK_LW_EC_GRSR_03_C_01BB')));
assert.equal(graph['HP healing'][0].path[0],root);

const fixture={
  abilities:{SK_A:{data:{hp_cost:20,kback:{val:1},pierce:1,range_w:2},effectIds:{self:['BUFF_A']}}},
  effects:{BUFF_A:{data:{type1:512,calc1:30,id1:'SK_A',type2:514,calc2:30,id2:'SK_MISSING'}}}
};
const loop=archiveMechanicGraph('SK_A',fixture);
assert.deepEqual(loop['Follow-up attack'].map(x=>x.path),[['SK_A','self','BUFF_A']]);
assert.ok(loop['Reference not found in loaded archive sources'].some(row=>row.value==='SK_MISSING'));
assert.equal(loop['HP costs'][0].value,20);
assert.equal(loop['Wide-line footprint'][0].value,2);
assert.equal(loop['Knockback or pull'][0].value,1);

const action={id:root,name:'Unfalling Maiden',blocked:3,partial:0,blockerReasons:{'The simulator can’t yet apply all of this action’s effects.':3}};
const before=buildMechanicInventory([action],archiveData);
const aura=before.find(row=>row.family==='Dynamic aura');
assert.equal(aura.runtimeBlocked,0,'Archive flag is not a runtime defect assertion');
assert.equal(aura.archiveBehindBlocker,1,'Same action counts once across configurations');
assert.equal(aura.examples.archiveBehindBlocker[0].name,'Unfalling Maiden');
const after=buildMechanicInventory([{...action,blocked:0,partial:3,blockerReasons:{},partialReasons:{'Other effects on this support move':3}}],archiveData);
assert.ok(compareMechanicInventories(before,after).some(x=>x.family==='Unclassified effects'&&x.runtimeBlocked===-1&&x.runtimePartial===1));
assert.ok(compareMechanicInventories(before,after).some(x=>x.family==='Dynamic aura'&&x.archiveBehindBlocker===-1&&x.archiveOnPartial===1&&x.archivePresent===0));
assert.deepEqual(compareMechanicInventories([],[]),[]);
assert.throws(()=>compareMechanicInventories(undefined,[]),/recursive inventory/);
console.log('Recursive Map Browser audit follows nested effects, terminates cycles, distinguishes runtime blockers and archive evidence, and compares snapshots.');

const conditions=JSON.parse(await readFile('worker/damage-skill-conditions.json','utf8'));
const sniper=archiveMechanicGraph('SK_FF15_PRMT_M_1',{...archiveData,conditions});
assert.ok(sniper['Resolved archive condition record'].some(row=>row.path.includes('SKE_FF15_PRMT_M_1')));
assert.ok(sniper['Conditional strength predicate'].some(row=>row.value.type===85&&row.value.recipient===1));
assert.equal(sniper['Condition reference outside loaded extracts'],undefined);
const {indexSkillExceptions}=await import('./map-action-gap-inventory.mjs');
const capture=process.env.SKILL_EXC_SOURCE?JSON.parse(await readFile(process.env.SKILL_EXC_SOURCE,'utf8')):[
  // Minimal case from the December 6 archive, not part of the executable index.
  {iname:'SKE_ADSN_ADSN_S_3',strcnd:[{tar:1,type:100,calc:4}],targetBuff:[{iname:'BUFF_ADSN_ADSN_S_3_2'}]},
  {iname:'SKE_F13L_LTNG_M_1',serialSkill:['SK_F13L_LTNG_M_1_AD']}
];
const uncatalogued=archiveMechanicGraph('SK_ADSN_ADSN_S_3',{...archiveData,conditions});
assert.ok(uncatalogued['Condition reference outside loaded extracts']?.length);
assert.equal(uncatalogued['Reference not found in loaded archive sources'],undefined);
const full={...archiveData,conditions,skillExceptions:indexSkillExceptions(capture)};
const twirl=archiveMechanicGraph('SK_ADSN_ADSN_S_3',full);
assert.ok(twirl['Resolved archive condition record'].some(row=>row.value==='SkillExc'));
assert.ok(twirl['Conditional granted effect'].some(row=>row.value==='BUFF_ADSN_ADSN_S_3_2'));
assert.ok(twirl['Conditional strength predicate'].some(row=>row.value.type===100));
assert.equal(twirl['Condition reference outside loaded extracts'],undefined);
const powerSlash=archiveMechanicGraph('SK_F13L_EC_LTNG_C_01C',full);
assert.ok(powerSlash['Chained or additional action'].some(row=>row.value==='SK_F13L_LTNG_M_1_AD'));
assert.ok(!powerSlash['Reference not found in loaded archive sources']?.some(row=>row.value==='SKE_F13L_LTNG_M_1'));
assert.throws(()=>indexSkillExceptions({wrong:true}),/SkillExc JSON array/);
console.log('Executable condition index and full archive condition records are distinct from unlocated references.');
