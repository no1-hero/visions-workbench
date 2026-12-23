import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=(path,params)=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params)),{DB});
const TMR='AF_ARM_F13L_LTNG_1';
for(const search of ['nullify followup','seal follow-up','Seals Follow-up Attacks']){
  for(const key of ['q','effect']){
    const catalog=await (await get('/equipment',{view:'results',category:'tmr',[key]:search})).json();
    assert.match(catalog.html,/Ambivalence Kneeguard/);
    assert.match(catalog.html,/Seals Follow-up Attacks · On hit · 3 turns/);
    for(const path of ['/party-formation','/unit-builder']){
      const data=await (await get(path,{view:'party-picks',slot:'gear3',mode:'2',member:'1','for-unit':'UN_F13L_P_LTNG',[key]:search})).json();
      const found=data.items?.find(item=>item.id===TMR);
      assert.ok(found,path+' '+key+' '+search);
      assert.match(found.matchEffects.join('; '),/Seals Follow-up Attacks · On hit · 3 turns · Activated ability/);
    }
  }
}
const named=await (await get('/equipment',{view:'results',q:'Ambivalence Seal'})).json();
assert.match(named.html,/Ambivalence Kneeguard/);
const effect=await (await get('/equipment',{effect:'Seals Follow-up Attacks'})).text();
assert.match(effect,/<option value="Seals Follow-up Attacks">/);
assert.doesNotMatch(effect,/<option value="Ambivalence Seal">/);
console.log('TMR searches by name or mechanic; Follow-up seal retains its on-hit timing and three-turn duration.');
