import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder,permanentStatColumns}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {partyBuilder,permanentStatColumns};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const url=new URL('https://workshop.test/party-formation?'+new URLSearchParams({
 unit:'UN_LW_P_STRN_10',gear1:'AF_LW_SPE_STRN_10',gear2:'AF_LW_ARM_039_1',gear3:'AF_ACC_LW_KTON_02_1',card1:'VC_LW_JEDN_04',card2:'VC_LW_AMNR_01',support1:'SK_LW_STRN_10_P_1',support2:'SK_LW_STRN_10_P_2',
 esper:'UN_LW_S_MDEN','esper-stage':'3','esper-resonance':'9','esper-board':'1,2,3,5,6,9,10,11,13,14,17,18,21,22,24,25,27,28,33,34',
 mode:'2','vision-mastery':'1',commander:'UN_LW_P_GRSR_04',
 'trust-stones':'IT_AW_MT_I_UR_HP,IT_AW_MT_F_UR_HP,IT_AW_MT_W_UR_HP,IT_AW_MT_H_UR_SPD,IT_AW_MT_O_UR_SPD,IT_AW_MT_S_UR_SPD','trust-perks':'SK_TM_HP_UR',
 'gear2-observed':'AF_LW_ARM_039_1:hp=1495,def=26,mnd=9,crta=17',
 'gear3-observed':'AF_ACC_LW_KTON_02_1:hp=990,mp=39,ap=18,atk=93,mag=86,def=6,mnd=0,hit=8,avd=8,spd=11,dex=23,crt=14,crta=9,luk=11'
}));

url.searchParams.set('card2','VC_LW_JEDN_01');
url.searchParams.set('elder-awoken','1');
url.searchParams.set('unit','UN_LW_P_STRN_10');
for(const [key,v] of Object.entries({'account-light60':'1','statue-snake':'10','statue-cow':'10','statue-giraffe':'10','statue-hunt':'10','p2-unit':'UN_LW_P_BELL','p2-card1':'VC_LW_BELL','p2-card2':'VC_LW_BLDG','p3-unit':'UN_LW_P_JEDN_04','p3-card1':'VC_LW_ERKA','p3-card2':'VC_VKPF_MV3','esper-board':'1,2,3,4,5,6,9,10,11,13,14,16,17,18,21,22,24,25,27,28,33,34,45'}))url.searchParams.set(key,v)
// Client capture: the equipment column includes Maximillian's HP-gated DR.
for(const path of ['/unit-builder','/party-formation']){
 url.pathname=path;
 const r=await (await partyBuilder(url,db,true)).json();
 for(const [key,permanent,expected] of [['physical-dr',26,38],['magic-dr',38,50]]){
   const row=r.permanent.stats.find(stat=>stat.key===key);
   assert.equal(row.value,permanent);
   const effect=r.permanent.conditional.find(effect=>effect.name===row.name);
   assert.equal(effect.condition,'When HP is at least 50%');
   assert.equal(row.value+effect.value,expected);
 }
 const stats=new Map(r.permanent.stats.map(row=>[row.key,row]));
 assert.equal(stats.get('crta').value,96);
 assert.equal(stats.get('crta').sources.find(row=>row.source.startsWith('Equipment overlap')).value,21);
 assert.equal(stats.get('pierce-pen').value,45);
 const withPerk=new URL(url);
 withPerk.searchParams.set('trust-perks','SK_TM_HP_UR,,,,,,SK_TM_PETRSPEAR_UR');
 const perkRow=(await (await partyBuilder(withPerk,db,true)).json()).permanent.stats.find(row=>row.key==='pierce-pen');
 assert.equal(perkRow.sources.find(row=>row.source.startsWith('Truststone perk')).value,10);
 assert.equal(perkRow.value,55);
 const html=await (await partyBuilder(url,db)).text();
 for(const expected of [38,50])assert.match(html,new RegExp('party-conditional-total">'+expected+'% at ≥50% HP'));
}
console.log('Maximillian HP-gated totals match the client capture without inflating permanent stats.');
