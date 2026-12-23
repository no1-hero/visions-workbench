import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder,tableData,formationKitPenetrations}=await import('data:text/javascript;base64,'+
  Buffer.from(src+'\nexport {partyBuilder,tableData,formationKitPenetrations};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const [units,skills,effects]=await Promise.all(['units','abilities','effects'].map(tableData));
const sterne=units.UN_LW_P_STRN_10,cloud=units.UN_FF7AC_P_CLUD;
const styles=unit=>formationKitPenetrations({items:{unit}},skills,effects);
for(const key of ['pierce-pen','spr-pen','magic-dr-pen','unit-pen','area-pen'])assert(styles(sterne).has(key),key);
for(const key of ['slash-pen','magic-pen','def-pen','physical-dr-pen'])assert(!styles(sterne).has(key),key);
for(const key of ['slash-pen','def-pen','physical-dr-pen'])assert(styles(cloud).has(key),key);
assert(!styles(cloud).has('spr-pen'));
// A damage skill from an unselected subjob is not a usable attack. Scope and damage class are independent of damage type.
for(const id of ['UN_LW_P_JEDN','UN_LW_P_JEDN_01','UN_LW_P_JEDN_03']){
  const unit=units[id], kit=styles(unit);
  assert(kit.has('missile-pen')&&kit.has('spr-pen'),id+' has magic-based missile attacks');
  assert(!kit.has('pierce-pen'),id+' has no default Pierce attack');
}
assert(styles(units.UN_LW_P_JEDN_02).has('pierce-pen'),'Stag Lancer has actual Pierce attacks');
assert(styles(units.UN_LW_P_JEDN_04).has('slash-pen'),'Rainbow Wanderer uses Slash');
assert(!styles(units.UN_LW_P_JEDN_04).has('pierce-pen'),'Rainbow Wanderer does not get Pierce from an inactive Magi Striker');
assert(formationKitPenetrations({items:{unit:units.UN_LW_P_JEDN_04},combat:{subjob:{id:'JB_LW_MDA_FIRE'}}},skills,effects).has('pierce-pen'),
  'Rainbow Wanderer gets Pierce with Green Spear Rain on the selected Magi Striker subjob');
const synthetic={jobs:[{id:'J1'},{id:'J2'}],abilityIds:['SPELL','STRIKE','BUFF','TP_DRAIN','NORMAL'],
  abilityJobIndices:{SPELL:1,STRIKE:2,BUFF:1,TP_DRAIN:1,NORMAL:1}};
const attacks={SPELL:{data:{type:1,slot:1,eff_type:2,eff_val:30,atk_type:2,atk_det:1,eff_l:2}},STRIKE:{
  data:{type:1,slot:2,eff_type:2,eff_val:30,atk_type:1,atk_det:3}},
  BUFF:{data:{type:1,slot:1,eff_type:4,eff_val:30,atk_type:1,atk_det:2}},
  TP_DRAIN:{data:{type:1,slot:1,eff_type:3,eff_val:30,eff_dst:1,atk_type:2,atk_det:5}},
  NORMAL:{data:{type:0,eff_type:2,eff_val:30,atk_type:1,atk_det:2}}};
assert.deepEqual([...formationKitPenetrations({items:{unit:synthetic}},attacks,{})],['slash-pen','spr-pen','magic-dr-pen','area-pen']);
assert.deepEqual([...formationKitPenetrations({items:{unit:synthetic},combat:{subjob:{id:'J2'}}},attacks,{})],
  ['slash-pen','spr-pen','magic-dr-pen','area-pen','strike-pen','def-pen','physical-dr-pen','unit-pen']);
for(const path of ['/unit-builder','/party-formation']){
  const url=new URL('https://workshop.test'+path+'?'+new URLSearchParams({mode:2,unit:sterne.id,gear1:'AF_LW_SPE_STRN_10','vision-mastery':1}));
  const details=await(await partyBuilder(url,db,true)).json();
  const byKey=new Map(details.permanent.stats.map(row=>[row.key,row.value]));
  for(const key of ['slash-pen','magic-pen','def-pen'])assert(byKey.get(key)>0,key+' is actually nonzero from Holo Mastery');
  url.searchParams.set('view','party-stats');
  const live=await(await partyBuilder(url,db)).json();
  const card=live.formationCards[0];
  for(const key of ['physical-dr','magic-dr']){
    const dr=details.permanent.stats.find(row=>row.key===key);
    assert.equal(dr.unit,'%','the detailed stat keeps its unit');
    const statHTML=card.split('data-stat-key="'+key+'"')[1]?.split('</dd>')[0]||'';
    assert.match(statHTML,new RegExp('(?:>|≈)'+dr.value+'$'),'the card shows the same value without a percent suffix');
    assert(live.html.includes('data-stat-detail-row="'+key+'"'));
  }
  for(const key of ['slash-pen','magic-pen','def-pen','physical-dr-pen'])
    assert(!card.includes('data-stat-key="'+key+'"'),key+' must not appear in Formation');
  for(const key of ['spr-pen','area-pen','magic-dr-pen']){
    assert(card.includes('data-stat-key="'+key+'"'),key+' stays visible');
    assert(live.html.includes('data-stat-detail-row="'+key+'"'),key+' stays visible in Stats Details');
  }
}
const jaydenURL=new URL('https://workshop.test/party-formation?mode=2&unit=UN_LW_P_JEDN_03&vision-mastery=1');
jaydenURL.searchParams.set('gear3','AF_ACC_LW_ZIZA_1');
jaydenURL.searchParams.set('trust-stones',',,,IT_AW_MT_H_UR_SPD,,');
jaydenURL.searchParams.set('trust-perks',',,,,,,SK_TM_PETRSPEAR_UR');
const jaydenRaw=await(await partyBuilder(jaydenURL,db,true)).json();
assert(jaydenRaw.permanent.stats.find(row=>row.key==='pierce-pen').value>0,'Jayden really has an off-type source');
assert(jaydenRaw.permanent.stats.find(row=>row.key==='missile-pen').value>0,'Jayden has applicable Missile penetration');
const html=await(await partyBuilder(jaydenURL,db)).text();
assert.doesNotMatch(html,/data-stat-(?:key|detail-row)="pierce-pen"/);
assert.match(html,/data-stat-key="missile-pen"/);
assert.match(html,/data-stat-detail-row="missile-pen"/);
assert.match(html,/data-stat-detail-row="api"/,'Pierce resistance is not hidden');
console.log('Formation and Stats Details filter penetration by actual attacks; underlying off-type source totals are preserved.');

const aileenURL=new URL('https://workshop.test/party-formation?mode=2&unit=UN_LW_P_AILT&vision-mastery=0&reincarnation=max&support1=SK_LW_AILT_P_1&support2=SK_LW_AILT_P_2');
const aileen=await(await partyBuilder(aileenURL,db,true)).json();
const aileenStats=new Map(aileen.permanent.stats.map(row=>[row.key,row]));
assert.equal(aileenStats.get('def-pen').value,95);
assert.equal(aileenStats.get('pierce-pen').value,40);
assert.equal(aileenStats.get('area-pen').value,40);
assert.equal(aileenStats.get('physical-dr-pen').value,20);
assert.ok(aileenStats.get('def-pen').sources.some(row=>row.source==='Equipped support · Analysis'&&row.value===40));
const araneaURL=new URL('https://workshop.test/party-formation?mode=2&unit=UN_FF15_P_ARNT&vision-mastery=0&reincarnation=max&gear1=AF_FF15T_SPE_000_5&support1=SK_FF15_ARNT_P_1&support2=SK_FF15_ARNT_P_2');
const aranea=await(await partyBuilder(araneaURL,db,true)).json();
const araneaStats=new Map(aranea.permanent.stats.map(row=>[row.key,row.value]));
assert.equal(araneaStats.get('def-pen'),75);
assert.equal(araneaStats.get('pierce-pen'),60);
assert.equal(araneaStats.get('unit-pen'),20);
assert.equal(araneaStats.get('physical-dr-pen'),20);
assert.equal(aranea.warnings.length,0);
console.log('TEST solo baselines count Aileen’s archive self-targeted supports and verify the Aranea signature loadout.');
