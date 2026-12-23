import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
const source=await readFile('worker/damage-calc.js','utf8');
const start=source.indexOf('export function damagePickerJobIdentity('),end=source.indexOf('export function matchesDamageAbilityFacets(');
const job=vm.runInNewContext(source.slice(start,end).replace('export ','')+'\ndamagePickerJobIdentity');
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=query=>worker.fetch(new Request('https://workshop.test/party-formation?'+new URLSearchParams(query)),{DB});
const roster=await(await get({view:'damage-roster'})).json();
const row=id=>roster.units.find(item=>item.id===id);
const cards=[['UN_LW_P_STRN_02','Winged Knight'],['UN_FFT_P_GFGR','Fell Knight'],['UN_FF5_P_LENA','Princess of Tycoon']];
for(const [id,name] of cards){
 assert.equal(job(row(id)).label,name);
 assert.equal(job({id,jobGroups:row(id).jobGroups},row(id)).label,name,'older recent build uses archived main-job fallback');
 assert.equal(job(row(id)).all,false);
}
const slime=row('UN_DQTC_P_SLIM');
assert.equal(slime.jobGroups.length,17);
assert.equal(job(slime).label,'All');
assert.equal(job(slime).all,true);
assert.equal(job({name:'Abyss Worm'}).label,'');
const built=await(await get({view:'damage-inputs',unit:cards[0][0],'p2-unit':cards[1][0],'p3-unit':cards[2][0],mode:'4'})).json();
for(const [i,[,name]] of cards.entries())assert.equal(built.attackers[i].mainJob,name);
assert.match(source,/job-group-icon job-group-all/);
assert.doesNotMatch(source,/addAttackChips\(identity,jobs\)/);
console.log('Calculator tiles: exact jobs in archive and Formation, older recent build recovery, 17 retained filter memberships and one visible All badge for Slime.');
