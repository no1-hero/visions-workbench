import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const origin=process.env.WORKSHOP_ORIGIN||'https://workshop.test';
let get;
if(process.env.WORKSHOP_ORIGIN)get=path=>fetch(origin+path);
else{
  const payload=await readFile(new URL('../dist/server/index.js',import.meta.url));
  const {default:worker}=await import('data:text/javascript;base64,'+payload.toString('base64'));
  const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
  get=path=>worker.fetch(new Request(origin+path),{DB});
}
const read=async(params)=>{
  const r=await get('/party-formation?view=party-stats&'+params);
  assert.equal(r.status,200);
  return (await r.json()).nativeCoverage;
};
const agrias=await read('mode=4&unit=UN_FFT_P_AGRA&swap-goal=barrier:all');
assert.match(agrias,/No all-type Barrier Break verified/);
assert.match(agrias,/Northswain.*Break Physical Barrier/);

assert.doesNotMatch(agrias,/data-swap-group[^>]+ checked/);
const noGroup=await read('mode=4&unit=UN_FF4_P_KAIN');
assert.doesNotMatch(noGroup,/Adds Barrier Break via/);
const badGroup=await read('mode=4&unit=UN_FF4_P_KAIN&swap-group=Spear&swap-group=invalid');
assert.match(badGroup,/data-swap-group value="Spear" checked/);
assert.doesNotMatch(badGroup,/Kain .* Ranell/);
const kain=await read('mode=4&unit=UN_FF4_P_KAIN&swap-group=Ninja%20Blade&swap-goal=barrier:all&swap-out=1');
assert.match(kain,/Selected group: Ninja Blade/);
const courage=await read('mode=4&unit=UN_FF4_P_KAIN&swap-goal=courage');
assert.match(courage,/Remove Courage already represented/);
const reraise=await read('mode=4&unit=UN_FF4_P_KAIN&swap-goal=reraise');
assert.match(reraise,/No Remove Reraise verified/);
const zack=await read('mode=4&unit=UN_FF7R_P_ZACK&swap-goal=reraise');
assert.match(zack,/Zack.*Embrace Your Dreams/);
assert.match(zack,/Remove Reraise already represented/);
const six=new URLSearchParams({mode:'4',unit:'UN_FF4_P_KAIN','p2-unit':'UN_FF10_P_ARON','p3-unit':'UN_DQTC_P_ZOMA',
  card1:'VC_LW_GLEM',card2:'VC_LW_IFRT','p2-card1':'VC_LW_SIRE','p2-card2':'VC_LW_RAMU','p3-card1':'VC_LW_SOKYU','p3-card2':'VC_LW_TRAINING',
  'swap-group':'Greatsword','swap-goal':'barrier:all','swap-out':'3'});
const completeCards=await read(six.toString());
assert.match(completeCards,/<strong>Zoma<\/strong>[\s\S]*?<strong>Ranell<\/strong>[\s\S]*?Verified 6\/6 equipped Vision Cards/);
six.delete('p3-card2');
const incompleteCards=await read(six.toString());
assert.doesNotMatch(incompleteCards,/Ranell|Verified 6\/6/);
assert.match(kain,/Slot 1<\/small><strong>Kain<\/strong>[\s\S]*?<strong>Ranell<\/strong>/);
assert.match(kain,/All-type Barrier Break <strong>Gloombound Trinity<\/strong>[\s\S]*?Same role: DPS/);
assert.match(kain,/Remove Courage <small>Only source lost/);
assert.match(kain,/Preview only/);
const overlap=await read('mode=4&unit=UN_FF13_P_HOPE&p2-unit=UN_FF7_P_AERT');
assert.match(overlap,/Haste \(3 turns\): Hope .* Guard Haste; Aerith .* Guard Haste. Potential overlap/);
assert.doesNotMatch(agrias,/data-native-wbel-candidates/);
const combined=await read('mode=4&unit=UN_FFT_P_AGRA&p2-unit=UN_LW_P_STRN_10&swap-goal=barrier:all');
assert.match(combined,/Forbidden Art: Kokushin/);
assert.match(combined,/Barrier Break already represented/);
assert.doesNotMatch(combined,/Adds Barrier Break via/);
const psaroStrip=await read('mode=4&unit=UN_DQTC_P_PSAR&swap-goal=haste');
assert.match(psaroStrip,/Remove Haste already represented/);
assert.match(psaroStrip,/Psaro.*Greased Lightning/);
const psaroDispel=await read('mode=4&unit=UN_DQTC_P_PSAR&swap-goal=dispel');
assert.match(psaroDispel,/Dispel All Buffs already represented/);
const protect=await read('mode=4&unit=UN_F13L_P_SNOW&swap-goal=protect');
assert.match(protect,/Snow.*Devastation/);
const shell=await read('mode=4&unit=UN_FF14_P_GRHT&swap-goal=shell');
assert.match(shell,/Scion.*Flare Star/);
for(const [unit,goal,move] of [
  ['UN_FF13_P_SNOW','courage','Sovereign Fist'],['UN_LW_P_ALIA_01','dispel','Sphaera Historia'],
  ['UN_LW_P_ALIA_02','haste','Double Duality x Seal'],['UN_LW_P_DEAN','barrierBreak','Death Scythe'],
  ['UN_LW_P_FRVA','protect','Dual Avalanche'],['UN_LW_P_MORE','shell','Astral Guidance'],
  ['UN_LW_P_VRWB','reraise','Aquatic Retribution']
]){
  const result=await read('mode=4&unit='+unit+'&swap-goal=seal:'+goal);
  assert.ok(result.includes(move+' (3T on contact)'),unit+' '+goal);
  assert.match(result,/Seal .* already represented/);
}
for(const [unit,goal,label,move] of [
  ['UN_LW_P_ALIA_02','followUp','Seal Follow-up','Black Cat in the Night'],
  ['UN_LW_P_STRN_10','hpAbsorption','Seal HP Absorption','Shadow Art: Higanbana']
]){
  const positive=await read('mode=4&unit='+unit+'&swap-goal=seal:'+goal);
  assert.ok(positive.includes(move+' (3T on contact)'),label);
  assert.ok(positive.includes(label+' already represented'));
  const negative=await read('mode=4&unit=UN_FF4_P_KAIN&swap-goal=seal:'+goal);
  assert.ok(negative.includes('No '+label+' verified'));
}
const splitSeals=await read('mode=4&unit=UN_LW_P_ALIA_02&swap-goal=seal:hpAbsorption');
assert.doesNotMatch(splitSeals,/Black Cat in the Night|Seal HP Absorption already represented/);
const rudeEcho=await read('mode=4&unit=UN_FF7R_P_RUDE&swap-goal=protect');
assert.doesNotMatch(rudeEcho,/Remove Protect already represented|Rude.*Debilitating Fist/);
const xizaSource=await read('mode=4&unit=UN_LW_P_ZIZA&swap-goal=protect');
assert.match(xizaSource,/Xiza.*Debilitating Fist/);
assert.match(xizaSource,/Remove Protect already represented/);
const echoProviders=await read('mode=4&unit=UN_LW_P_STRN_02&p2-unit=UN_FFT_P_GFGR&p3-unit=UN_FF5_P_LENA');
assert.match(echoProviders,/<a href="\/pages\/un-lw-p-ziza">Xiza<\/a>/);
assert.doesNotMatch(echoProviders,/<a href="\/pages\/un-ff7r-p-rude">Rude<\/a>/);
const gearURL='/party-formation?mode=4&unit=UN_LW_P_STRN_02&gear1=AF_LW_SWO_037&p2-unit=UN_FFT_P_GFGR&p3-unit=UN_FF5_P_LENA&p3-gear1=AF_FF5_ROD_000_6';
const exactGear=await (await get(gearURL)).text();
const exactCoverage=await read(gearURL.split('?')[1]+'&card1=VC_LW_CACT_03&card2=VC_LW_LCIO_02&p2-card1=VC_FF13L_MV1&p2-card2=VC_FMAM_MV2&p3-card1=VC_LW_MDEN&p3-card2=VC_LW_RSNC_02');
const tradeoffs=exactCoverage.split('<ul class="pc-swap-deltas">')[1]?.split('</ul>')[0]||'';
assert.equal(tradeoffs.match(/<strong>Unit Attack Res<\/strong>/g)?.length,1);
assert.match(tradeoffs,/Critical Evasion Rate[\s\S]*?<small>Arena<\/small>[\s\S]*?<small>Guild War<\/small>/);
assert.doesNotMatch(exactCoverage,/data-pc-bestowed-item|Bestowed effects by unit/);
assert.match(exactGear,/data-formation-bestowed-open/);
assert.equal(exactGear.match(/data-pc-bestowed-item="AF_LW_SWO_037"/g)?.length,1,'one Daybreak Gloom entry');
for(const text of ['Physical Dmg Reduction Piercing Rate +30','Magic Dmg Reduction Piercing Rate +30','Slash Attack +20','All Elemental Attack +30','exact behavior is not mapped','Nightmare difficulty acquisition quest'])
  assert.ok(exactGear.includes(text),text);
assert.doesNotMatch(exactCoverage,/Bestowed effects by unit|Filter coverage by role|<select/);
assert.match(exactGear,/Look up alternatives by effect/);
assert.match(exactGear,/data-swap-goal/);
assert.match(exactGear,/data-swap-group/);
assert.doesNotMatch(exactGear,/data-pc-search=/);
const knightTeam=new URLSearchParams({mode:'4',unit:'UN_LW_P_STRN_02','p2-unit':'UN_FFT_P_GFGR','p3-unit':'UN_FF5_P_LENA','swap-group':'Sword (Knight)'});
const knightLookup=await read(knightTeam);
assert.match(knightLookup,/data-swap-out value="" checked/,'the player starts in lookup-only mode');
assert.doesNotMatch(knightLookup,/class="pc-effect-swap"/,'no outgoing unit is inferred');
assert.match(knightLookup,/Aegis Crush[\s\S]*?Break Physical Barrier/);
assert.match(knightLookup,/Ashen King Mont[\s\S]*?Phantom Blaze[\s\S]*?Break Physical Barrier/);
assert.match(knightLookup,/Terra[\s\S]*?Bamboo Splitter[\s\S]*?Break Magic Barrier/);
knightTeam.set('swap-goal','barrier:physical');
const physicalKnights=await read(knightTeam);
assert.doesNotMatch(physicalKnights.split('pc-effect-providers')[1],/Bamboo Splitter/,'a magic-only Knight is not a physical match');
knightTeam.set('swap-out','2');
const chosenGaff=await read(knightTeam);
assert.match(chosenGaff,/Alternatives for Gaffgarion/);
assert.doesNotMatch(chosenGaff,/Alternatives for Sterne/);
knightTeam.set('swap-group','Sword (Warrior)');
const lilythGaff=await read(knightTeam);
assert.match(lilythGaff,/Lilyth, Knight of Crimson Conviction[\s\S]*?Radiant Obliteration[\s\S]*?Game cost 50 → 70/);
const empty=await read('mode=4');
assert.match(empty,/Add a unit to inspect party coverage/);
const html=await (await get('/party-formation?mode=4&unit=UN_FFT_P_AGRA')).text();
assert.match(html,/Lesalia Royal Guard Standard-Issue Sword[^<]*<\/a><small>Gear to consider/);
assert.match(html,/data-formation-native-coverage[\s\S]{0,80}data-native-coverage/);
// Test an unlisted occupied variant without assuming authorization on a preview URL.
const nativeSource=await readFile(new URL('../worker/formation-native-coverage.js',import.meta.url),'utf8');
const unlisted={id:'UN_UNLISTED_FIXTURE',name:'Unlisted fixture',abilityIds:['SK_UNKNOWN'],jobs:[{id:'JOB'}]};
const skill={id:'SK_UNKNOWN',data:{type:1,slot:1}};
const result=vm.runInNewContext(nativeSource+"\nrenderFormationNativeCoverage([{number:1,items:{unit:unlisted},errors:[]}],[],{},{},{SK_UNKNOWN:skill},{},4,true,null,new URLSearchParams('swap-out=1'));",{
  URLSearchParams,rosterJobGroupLabels:()=>['Ninja Blade'],unitJobGroups:()=>[],unitKitDeclaration:()=>({role:'dps'}),itemRarities:{},partyUnitPortrait:()=>null,e:String,teamName:unit=>unit.name,signatureWeapon:()=>null,abilityNames:{},damageMoveRemovals:()=>[],damageMoveSeals:()=>[],wbelRoster:{},unlisted,skill
});
assert.match(result,/lack verified WBEL eligibility or cost/);
assert.doesNotMatch(result,/data-native-wbel-candidates/);
console.log('Formation native coverage: real standard empty, physical-only, full coverage, same-role recommendation, nonmutation copy, and mounted route passed.');
