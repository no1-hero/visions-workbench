import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder,partyParamsFromBuild}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {partyBuilder,partyParamsFromBuild};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const url=new URL('https://workshop.test/party-formation?'+new URLSearchParams({
 unit:'UN_LW_P_STRN_10',gear1:'AF_LW_SPE_STRN_10',gear2:'AF_LW_ARM_039_1',gear3:'AF_ACC_LW_KTON_02_1',card1:'VC_LW_JEDN_04',card2:'VC_LW_AMNR_01',support1:'SK_LW_STRN_10_P_1',support2:'SK_LW_STRN_10_P_2',
 esper:'UN_LW_S_MDEN','esper-stage':'3','esper-resonance':'9','esper-board':'1,2,3,5,6,9,10,11,13,14,17,18,21,22,24,25,27,28,33,34',
 mode:'2','vision-mastery':'1',commander:'UN_LW_P_GRSR_04',
 'trust-stones':'IT_AW_MT_I_UR_HP,IT_AW_MT_F_UR_HP,IT_AW_MT_W_UR_HP,IT_AW_MT_H_UR_SPD,IT_AW_MT_O_UR_SPD,IT_AW_MT_S_UR_SPD','trust-perks':'SK_TM_HP_UR',
 'gear2-observed':'AF_LW_ARM_039_1:hp=1495,def=26,mnd=9,crta=17',
 'gear3-observed':'AF_ACC_LW_KTON_02_1:hp=990,mp=39,ap=18,atk=93,mag=86,def=6,mnd=0,hit=8,avd=8,spd=11,dex=23,crt=14,crta=9,luk=11'
}));
const preview=async url=>(await(await partyBuilder(url,db,true)).json());
const actual=await preview(url);
const stats=new Map(actual.permanent.stats.map(row=>[row.key,row]));
const certain={spd:114,uar:66,aar:34,'def-pen':2,'spr-pen':57,'unit-pen':2,'area-pen':77,'magic-dr-pen':55};
for(const [k,v] of Object.entries(certain))assert.equal(stats.get(k).value,v);
assert.equal(stats.get('mnd').value,15,'actual Shield SPR is 9, archive generic is 18');
assert.equal(stats.get('mag').value-stats.get('mag').sources.filter(r=>r.source.includes('estimated')).reduce((s,r)=>s+r.value,0),1858,'verified MAG subtotal still matches the prior reconciliation');
assert.equal(stats.get('mag').sources.find(r=>r.source.includes('Siesta')).value,38);
assert.ok(stats.get('mag').sources.some(r=>r.source.startsWith('Vision Mastery')&&r.source.includes('estimated')));
const cardOff=new URL(url);cardOff.searchParams.delete('card2');
const cardOffStats=(await preview(cardOff)).permanent.stats;
for(const [key,delta] of [['hp',206],['mag',38],['def',1]])
 assert.equal(stats.get(key).value-cardOffStats.find(r=>r.key===key).value,delta);
const exported=new URL(url);exported.searchParams.set('view','party-export');
const build=await(await partyBuilder(exported,db)).json();
assert.equal(partyParamsFromBuild(build).get('gear3-observed'),url.searchParams.get('gear3-observed'));
const mismatch=new URL(url);mismatch.searchParams.set('gear2-observed','AF_LW_SPE_STRN_10:hp=800');
assert.equal((await partyBuilder(mismatch,db,true)).status,400);

const game={hp:15862,mp:283,ap:269,atk:446,mag:2278,def:53,mnd:17,hit:101,avd:31,spd:114,dex:565,luk:474,mov:3,jmp:2,range:1,crt:83,crta:96,uar:66,aar:34,
 'def-pen':2,'spr-pen':57,'slash-pen':7,'pierce-pen':55,'strike-pen':5,'missile-pen':5,'magic-pen':7,'unit-pen':2,'area-pen':77,
 'physical-dr-pen':0,'magic-dr-pen':55,'physical-dr':38,'magic-dr':38};
console.log('Stat | game | projected | conditional | residual');
for(const [key,target] of Object.entries(game)){
 const row=stats.get(key),condition=actual.permanent.conditional.find(r=>r.name===row?.name)?.value||0;
 console.log([key,target,row?.value??'not modeled',condition,row?target-row.value-condition:'unresolved'].join(' | '));
}

// Explicit account selections; tests do not claim these statue levels are the player's.
const light=new URL(url);light.searchParams.set('account-light60','1');
const lightReport=await preview(light);
const ls=new Map(lightReport.permanent.stats.map(row=>[row.key,row]));
for(const key of ['slash-pen','pierce-pen','strike-pen','missile-pen','magic-pen'])
 assert.equal(ls.get(key).sources.find(r=>r.source.startsWith('Light Elemental Mastery')).value,5);
assert.equal(ls.get('crta').value,96);
assert.equal(ls.get('mag').value-stats.get('mag').value,79,'Light MAG +17% adds its own estimated Basic-based layer');
for(const [key,level] of [['snake','5'],['cow','5'],['giraffe','5'],['hunt','5']])light.searchParams.set('statue-'+key,level);
const gs=new Map((await preview(light)).permanent.stats.map(row=>[row.key,row]));
for(const [key,n] of [['def',53],['mnd',17],['crt',83],['hit',101],['avd',32]])assert.equal(gs.get(key).value,n);
console.log('Account layers independently verified. Candidate Lv. 5 statues match DEF, SPR, CRIT and ACC but predict +1 EVADE; not accepted as account defaults.');
// Detect false parity: Oath and the main card both move MAG based on Basic.
// Multiplying the two factors together would introduce ~33 MAG cross-term.
const offSupport=new URL(url);offSupport.searchParams.delete('support1');
const offCard=new URL(url);offCard.searchParams.delete('card1');
const offBoth=new URL(offCard);offBoth.searchParams.delete('support1');
const mag=async u=>(await preview(u)).permanent.stats.find(r=>r.key==='mag').value;
const [on,noOath,noCard,neither]=await Promise.all([mag(url),mag(offSupport),mag(offCard),mag(offBoth)]);
assert.deepEqual([on-noOath,noCard-neither,on-noCard,noOath-neither],[111,111,301,301]);
console.log('Main-card and support MAG use separate Basic-based additions. The fixture does not multiply those bonuses together.');
