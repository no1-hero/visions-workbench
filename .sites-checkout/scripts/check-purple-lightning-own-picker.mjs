import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const base='AF_LW_KAT_008', max=base+'_6', assault='AFGROW_ASS_50';
const owner='UN_LW_P_LSWL';
const ask=async(path,params)=> {
 const response=await worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params)),{DB});
 assert.equal(response.status,200);
 return response.json();
};
const picks=(extra={})=>ask('/party-formation',{view:'party-picks',slot:'gear1','for-unit':owner,member:'2',q:'Purple Lightning','own-equipment':'1','p2-unit':owner,'p3-unit':'UN_LW_P_MIIA',...extra});
const plain=(await picks()).items;
assert.deepEqual(plain.map(item=>item.id),[max]);
assert.match(plain[0].detail,/Signature craftable/);
assert.deepEqual(plain[0].equipmentTypes.map(type=>type.label),['Assault','Aim','Critical']);
const typed=(await picks({'equip-type':assault})).items;
assert.deepEqual(typed.map(item=>item.id),[max]);
assert.deepEqual(typed[0].equipmentProfile,{
 label:'Assault',stats:{hp:48,atk:175,mag:5,hit:4,crt:6},typeValue:max+':'+assault
});
assert.equal((await picks({q:'Purple Lightning +5',upgrade:'all'})).items.some(item=>item.id===base+'_5'),true);
assert.equal((await picks({upgrade:'all'})).items.some(item=>item.id===base),true);
// Other katana users can equip it, but do not acquire Lasswell’s ownership marker.
const potential=['UN_LW_P_ORDE','UN_FFT_P_ORLN','UN_LW_P_VLCH','UN_LW_P_REGA','UN_LW_P_HAOK','UN_LW_P_MRGA'];
const probes=await Promise.all(potential.map(async id=>({id,match:(await picks({'for-unit':id,'own-equipment':'0'})).items.some(item=>item.id===max)})));
const compatible=probes.find(p=>p.match)?.id;
assert.ok(compatible,'negative control must prove another unit can still equip the katana');
assert.equal((await picks({'for-unit':compatible})).items.some(item=>item.id===max),false);
const full=await ask('/party-formation',{view:'party-export','p2-unit':owner,'p2-gear1':max,'p2-gear1-type':max+':'+assault,'p3-unit':'UN_LW_P_MIIA'});
assert.equal(full.members[1].loadout.gear1,max);
assert.deepEqual(full.members[1].equipmentTypes,{gear1:assault});
assert.equal(full.members[2].loadout.unit,'UN_LW_P_MIIA');
console.log('Lasswell own-equipment shows +6 and lower Purple Lightning ranks, exact Assault survives export, and other compatible katana users remain non-owners.');
