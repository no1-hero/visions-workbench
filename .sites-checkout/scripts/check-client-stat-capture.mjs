import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const url=new URL('../dist/server/index.js',import.meta.url);
const module=(await readFile(url,'utf8'))+'\nexport {partyBuilder, tableData, permanentStatColumns};';
const {partyBuilder,tableData,permanentStatColumns}=await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
const db={prepare(){return {bind(){return this},async first(){return null}}},async batch(s){return s.map(()=>({results:[]}))}};
// User's December 6 in-game Stats Details capture. Each column is transcribed
// independently: 130 AGI is not replaced with 129 (sum of displayed columns).
const capture={
 hp:[15862,4579,10228,1055,0],mp:[283,136,112,35,0],ap:[269,142,86,41,0],
 atk:[446,85,314,47,0],mag:[2278,463,1605,210,0],def:[53,12,41,0,0],
 mnd:[17,5,12,0,0],hit:[101,22,76,3,0],avd:[31,0,31,0,0],
 spd:[130,59,36,19,15],dex:[565,208,277,80,0],luk:[474,197,null,null,null],
 brv:[97,97,null,null,null],fai:[97,97,null,null,null],mov:[3,3,0,0,0],jmp:[2,2,0,0,0],range:[1,1,0,0,0]
};
// Controlled follow-up: main VC slot empty; visible Esper and party layers unchanged.
const noMainCard={
 hp:[15380,4579,9746,1055,0],mp:[283,136,112,35,0],ap:[269,142,86,41,0],
 atk:[446,85,314,47,0],mag:[1977,463,1304,210,0],def:[50,12,38,0,0],
 mnd:[17,5,12,0,0],hit:[101,22,76,3,0],avd:[31,0,31,0,0],
 spd:[125,59,31,19,15],dex:[515,208,227,80,0],luk:[474,197,null,null,null],
};
const ships=(await tableData('vision-cards')).VC_LW_JEDN_04;
const shipsRaw=ships.data.status.at(-1);
for(const [stat,without] of Object.entries(noMainCard)) {
 const withCard=capture[stat];
 assert.equal(withCard[1],without[1],stat+' Basic unchanged');
 assert.equal(withCard[3],without[3],stat+' Esper unchanged');
 assert.equal(withCard[4],without[4],stat+' Party unchanged');
 assert.equal(withCard[0]-without[0],(shipsRaw[stat]||0)+(stat==='mag'?139:0),stat+' observed main card delta');
 if(without[2]!==null)assert.equal(withCard[2]-without[2],withCard[0]-without[0],stat+' main card delta stays in equipment column');
}
// 139 is consistent with nearest OR ceil of 30% of Basic MAG 463.
// The pair alone cannot distinguish them or qualify different percentage layers.
assert.equal(capture.mag[0]-noMainCard.mag[0]-shipsRaw.mag,Math.round(noMainCard.mag[1]*0.30));
// Separate ShareX capture: main card restored; sub slot cleared.
const noSubCard={hp:[15656,4579,10022,1055,0],mag:[2240,463,1567,210,0],def:[52,12,40,0,0]};
for(const [key,delta] of Object.entries({hp:206,mag:38,def:1})){
 const row=noSubCard[key],full=capture[key];
 assert.equal(full[0]-row[0],delta,key+' observed sub-card delta');
 assert.equal(full[2]-row[2],delta,key+' sub-card delta stays in equipment');
 assert.deepEqual([row[1],...row.slice(3)],[full[1],...full.slice(3)],key+' other stat sources unchanged');
}
const req=new URL('https://workshop.test/unit-builder?'+new URLSearchParams({
 unit:'un-lw-p-strn-10',esper:'UN_LW_S_MDEN','esper-stage':'3','esper-resonance':'9','esper-board':'1,2,11,24,25'
}));
const report=await (await partyBuilder(req,db,true)).json();
const stats=new Map(report.permanent.stats.map(r=>[r.key,r]));
const basicSource=s=>['Unit record','Max job rank projection','Basic attack record'].includes(s.source);
const esperSource=s=>/^Esper /.test(s.source);
const sum=(key,which)=>stats.get(key)?.sources.filter(which).reduce((x,y)=>x+y.value,0)??0;
for(const [key,row] of Object.entries(capture)){
 if(key==='brv'||key==='fai')continue; // Account-selected values aren't in the reference archive.
 assert.equal(sum(key,basicSource),row[1],key+' Basic');
 if(row[3]!==null)assert.equal(sum(key,esperSource),row[3],key+' Esper Effects');
}
assert.ok(report.permanent.unresolved.some(row=>/^Guild statues$/.test(row.name)));
assert.equal(stats.get('hp').sources.find(s=>s.source.startsWith('Unit ability board'))?.value,100);
assert.equal(stats.get('mag').sources.find(s=>s.source.startsWith('Unit ability board'))?.value,87);
assert.equal(stats.get('mag').sources.find(s=>s.source.startsWith('Esper Board'))?.value,92);
const exSource='EX job board · max nodes';
assert.equal(stats.get('mag').sources.find(s=>s.source===exSource)?.value,30);
assert.equal(stats.get('dmax').sources.find(s=>s.source===exSource)?.value,2000);
assert.equal(stats.get('dmax').sources.find(s=>s.source==='Unit record')?.value,9999);
assert.equal(stats.get('dmax').value,11999);
const noReincarnation=await (await partyBuilder(new URL(req.href+'&reincarnation=off'),db,true)).json();
assert.equal(noReincarnation.permanent.stats.find(s=>s.key==='mag').sources.find(s=>s.source===exSource)?.value,30);

// Client Unit Status showed 76 → 90 AGI on equipping the completed TMR.
const withSpeed=new URL(req.href);
withSpeed.searchParams.set('gear3','AF_ACC_LW_KTON_02_1');
withSpeed.searchParams.set('trust-stones',',,,IT_AW_MT_H_UR_SPD,IT_AW_MT_O_UR_SPD,IT_AW_MT_S_UR_SPD');
const reportWithSpeed=await (await partyBuilder(withSpeed,db,true)).json();
const speed=reportWithSpeed.permanent.stats.find(row=>row.key==='spd');
assert.equal(speed.sources.find(row=>row.source==='Equipment overlap')?.value,8);
assert.equal(speed.sources.find(row=>row.source==='Truststone raw AGI · in TMR')?.value,3);
assert.equal(speed.sources.find(row=>row.source==='Truststone set · Right Speed')?.value,3);
assert.equal(speed.value-stats.get('spd').value,90-76);
assert.equal(stats.get('spd').sources.find(row=>row.source.startsWith('Truststone')),undefined);
// Changing Esper affinity scales raw Esper stats only, not the purchased board.
const maxAffinity=new URL(req.href);
maxAffinity.searchParams.set('esper-resonance','10');
const maxAffinityReport=await (await partyBuilder(maxAffinity,db,true)).json();
for(const [key,base] of [['spd',21],['mag',131]]){
 const row=maxAffinityReport.permanent.stats.find(r=>r.key===key);
 assert.equal(row.sources.find(r=>r.source==='Esper · resonance 10').value,base);
 assert.deepEqual(row.sources.filter(r=>!r.source.startsWith('Esper · resonance')),
   stats.get(key).sources.filter(r=>!r.source.startsWith('Esper · resonance')));
}
// Verify this is the only match among the archived Esper stages and resonance levels
// for the six combat-sheet Esper stats that don't depend on this MAG and ACC board.
const keys=['hp','mp','ap','atk','spd','dex'];
const matches=[];
for(const e of Object.values((await tableData('team-rules')).espers))
  for(const [i,stage] of e.variants.entries())
    for(let rank=1;rank<=10;rank++)
      if(keys.every(k=>Math.ceil((stage.stats[k]||0)*rank/10)===capture[k][3]))matches.push([e.id,i+1,rank]);
assert.deepEqual(matches,[['UN_LW_S_MDEN',3,9]]);
console.log('Client fixture: 15 Basic stats and the full visible Esper column match. Missing account/loadout data still prevents full-build parity.');

// Controlled solo recapture: the two other units and their cards are removed.
// The legal Madeen path below is reconstructed from the visible Esper totals,
// not asserted to be the only exact selection.
const solo=new URL('https://workshop.test/party-formation?'+new URLSearchParams({
 unit:'UN_LW_P_STRN_10',gear1:'AF_LW_SPE_STRN_10',gear2:'AF_LW_ARM_039_1',gear3:'AF_ACC_LW_KTON_02_1',
 card1:'VC_LW_JEDN_04',card2:'VC_LW_AMNR_01',support1:'SK_LW_STRN_10_P_1',support2:'SK_LW_STRN_10_P_2',
 esper:'UN_LW_S_MDEN','esper-stage':'3','esper-resonance':'9',
 'esper-board':'1,2,3,5,6,9,10,11,13,14,17,18,21,22,24,25,27,28,33,34',
 'trust-stones':',,,IT_AW_MT_H_UR_SPD,IT_AW_MT_O_UR_SPD,IT_AW_MT_S_UR_SPD',
 mode:'2','vision-mastery':'1'
}));
const snapshot=async url=>(await (await partyBuilder(url,db,true)).json()).permanent;
const soloStats=new Map((await snapshot(solo)).stats.map(row=>[row.key,row]));
for(const [key,total] of Object.entries({spd:114,uar:66,aar:34,'def-pen':2,'spr-pen':57,'unit-pen':2,'magic-dr-pen':55})){
 assert.equal(soloStats.get(key)?.value,total,key+' solo client parity');
}
assert.deepEqual(soloStats.get('mag').sources.filter(r=>r.source.startsWith('Main VC bestowed')).map(r=>r.value),[139]);
assert.equal(soloStats.get('area-pen').value,62,'matches equipment/growth column only; party +15 remains open');
const stag=new URL(solo);
stag.searchParams.set('card2','VC_LW_JEDN_01');
stag.searchParams.set('sub-rank','standard');
// Matched against the 2-SP-remaining Madeen screenshot, including non-stat nodes.
const photographedMadeen=[1,2,3,4,5,6,9,10,11,13,14,16,17,18,21,22,24,25,27,28,33,34,45];
stag.searchParams.set('esper-board',photographedMadeen.join(','));
const actualMadeen=(await tableData('esper-boards')).boards.UN_LW_S_MDEN;
const budget=actualMadeen.budgets.at(-1).slice(1).reduce((sum,v)=>sum+v,0);
const spent=actualMadeen.nodes.filter(node=>photographedMadeen.includes(node[0])).reduce((sum,node)=>sum+node[1],0);
assert.equal(budget-spent,2);

const stagStats=new Map((await snapshot(stag)).stats.map(row=>[row.key,row]));
for(const [key,value] of [['hp',181],['mag',55]])assert.equal(stagStats.get(key).sources.find(row=>row.source==='Sub Vision Card · standard slot ratio')?.value,value);
stag.searchParams.set('elder-awoken','1');
const elderStagStats=new Map((await snapshot(stag)).stats.map(row=>[row.key,row]));
assert(![...elderStagStats.values()].some(row=>row.sources.some(source=>source.source==='Sub Vision Card · standard slot ratio')));
for(const [key,value] of [['hp',217],['mag',74],['dex',27],['spd',1],['luk',10]])
 assert.equal(elderStagStats.get(key).sources.find(row=>row.source==='Sub Vision Card · verified Elder Stag')?.value,value,key);
assert.equal(elderStagStats.get('mag').sources.find(row=>row.source.startsWith('Sub VC ·')&&row.source.includes('Stag of the Shining Summer'))?.value,138);
assert.equal(elderStagStats.get('hp').sources.find(row=>row.source.startsWith('Sub VC ·')&&row.source.includes('Stag of the Shining Summer'))?.value,1236);
const magColumns=permanentStatColumns(elderStagStats.get('mag'));
assert.equal(magColumns.basic,463);
assert.equal(magColumns.esper,210);
assert.equal(magColumns.party,138);
// In-game combined column rose 1605 → 1669. Stag replaces 38 Siesta
// raw MAG with 74, leaving 28 personal MAG outside the +138 party bonus.
const elderStagPersonal=elderStagStats.get('mag').sources.find(row=>row.source.startsWith('Sub VC bestowed · Stag of the Shining Summer'))?.value;
assert.equal(elderStagPersonal,28);
assert.equal(74-38+elderStagPersonal,1669-1605);
assert(stagStats.get('mag').sources.some(row=>row.source.startsWith('Sub VC bestowed · Stag')&&row.source.includes('estimated')));

// Matched Arena recapture removed only Sterne's own two VCs. Comparing the
// two same-card selections in this fixture isolates their direct deltas.
const noSterneCards=new URL(stag);
noSterneCards.searchParams.delete('card1');
noSterneCards.searchParams.delete('card2');
const noSterneCardsStats=new Map((await snapshot(noSterneCards)).stats.map(row=>[row.key,row]));
for(const [key,observed] of Object.entries({hp:1935,mag:542,spd:6,dex:77,luk:10,uar:24})){
  const delta=elderStagStats.get(key).value-noSterneCardsStats.get(key).value;
  // The independently rounded MAG column contributions sum to 541.
  assert.equal(delta,observed-(key==='mag'?1:0),key+' observed two-VC swap');
}
assert.equal(magColumns.delta,elderStagStats.get('mag').value-463);
assert.equal(permanentStatColumns({basicKnown:false,value:228,sources:[{source:'Unit record',value:228}]}).basic,null);

// Same formation removed only Oath. The in-game red deltas were MAG -111 and Area Res -12.
const noOath=new URL(solo);noOath.searchParams.delete('support1');
const noOathStats=new Map((await snapshot(noOath)).stats.map(row=>[row.key,row]));
assert.equal(soloStats.get('mag').value-noOathStats.get('mag').value,111);
assert.equal(soloStats.get('aar').value-noOathStats.get('aar').value,12);
assert.equal(soloStats.get('mag').sources.find(r=>r.source.startsWith('Equipped support · Oath'))?.value,111);

assert.equal(soloStats.get('magic-dr-pen').sources.find(r=>r.source==='Esper Board')?.value,15);
assert.equal(soloStats.get('crt').sources.find(r=>r.source==='Esper Board')?.value,3);
assert.equal(soloStats.get('luk').sources.find(r=>r.source==='Esper · resonance 9')?.value,73);
assert.equal(soloStats.get('uar').sources.find(r=>r.source.startsWith('Dream Enhancement'))?.value,20);
assert.deepEqual(soloStats.get('area-pen').sources.filter(r=>r.value).map(r=>r.value).sort((a,b)=>a-b),[2,20,40]);
assert.equal(soloStats.get('physical-dr').sources.find(r=>r.source.startsWith('Equipped support'))?.value,20);
const conditional=(await snapshot(solo)).conditional;
for(const key of ['physical-dr','magic-dr']){
 const row=soloStats.get(key);
 assert.equal(row.value,26);
 assert.equal(row.sources.filter(r=>r.source.startsWith('Dream Enhancement')).reduce((n,r)=>n+r.value,0),5,'only the ordinary Dream passive counts');
 assert.ok(conditional.some(r=>r.name===row.name&&r.value===12&&r.source==='Maximillian +1'&&r.condition==='When HP is at least 50%'));
 assert.equal(row.value+conditional.find(r=>r.name===row.name).value,38,'conditional client snapshot, not permanent subtotal');
}
const soloTrackOff=await snapshot(new URL(solo.href+'&reincarnation=off'));
assert.equal(soloTrackOff.stats.find(r=>r.key==='magic-dr-pen').value,35);
const soloHoloOff=new URL(solo); soloHoloOff.searchParams.delete('vision-mastery');
assert.ok(!(await snapshot(soloHoloOff)).stats.some(r=>r.key==='def-pen'));
const html=await (await partyBuilder(solo,db)).text();
assert.match(html,/Piercing &amp; Damage Reduction/);
assert.match(html,/Magic Dmg Reduction Piercing Rate/);
console.log('Solo Sterne: exact AGI, Unit/Area Res, DEF/Unit piercing and Magic DR piercing; independent source checks passed.');

const commanderSolo=new URL(solo);
commanderSolo.searchParams.set('commander','UN_LW_P_GRSR_04');
const commanderPreview=async url=>(await (await partyBuilder(url,db,true)).json());
const commanderOn=await commanderPreview(commanderSolo);
const area=commanderOn.permanent.stats.find(r=>r.key==='area-pen');
assert.equal(area.value,77,'Commander closes the exact solo client gap');
assert.equal(area.sources.find(r=>r.source.startsWith('Commander · ')).value,15);
assert.deepEqual(commanderOn.commander.entries.find(r=>r.type===369).records.map(r=>r.value),[9,6]);
assert.equal(commanderOn.commander.action.name,"Wounded Wolf's Pride");
assert.ok(!commanderOn.permanent.stats.some(r=>r.name==='Haste'));
const lv120=await commanderPreview(new URL(commanderSolo.href+'&commander-rank=120'));
assert.equal(lv120.permanent.stats.find(r=>r.key==='area-pen').value,71);
const pvp=new URL(commanderSolo);pvp.searchParams.set('mode','4');
const compared=await commanderPreview(pvp);
assert.deepEqual(compared.modeBreakdown.arena.commander.groups,['1']);
assert.deepEqual(compared.modeBreakdown.guildWar.commander.groups,['1'],'Glaciela is available in all modes');
const noCommanderAuto=new URL(commanderSolo);noCommanderAuto.searchParams.set('unit','UN_LW_P_BELL'); for(const key of ['gear1','gear2','gear3','support1','support2','trust-stones'])noCommanderAuto.searchParams.delete(key);
assert.deepEqual((await commanderPreview(noCommanderAuto)).commander.groups,[]);
const manual=new URL(noCommanderAuto.href+'&commander-effects=1&commander-mode=2');
assert.deepEqual((await commanderPreview(manual)).commander.groups,['1']);
const duplicate=new URL(commanderSolo.href+'&p2-unit=UN_LW_P_GRSR_04');
assert.equal((await partyBuilder(duplicate,db,true)).status,400);
for(const path of ['/unit-builder','/party-formation']){
 const url=new URL(commanderSolo);url.pathname=path;
 const page=await (await partyBuilder(url,db)).text();
 assert.match(page,/name="commander"/);assert.match(page,/data-formation-commander/);
 assert.match(page,/Wounded Wolf/);
}
const exported=await (await partyBuilder(new URL(manual.href+'&view=party-export'),db)).json();
assert.deepEqual(exported.commander,{id:'UN_LW_P_GRSR_04',rank:'max',mode:2,recipients:['1','','']});
console.log('Commander: 62 → 77, Lv.120 vs enhanced, independent stacking, conditional action separation, mode split, both views and export passed.');

const quest=new URL(solo);
quest.searchParams.set('mode','1');
quest.searchParams.set('p4-unit','UN_LW_P_BELL');
quest.searchParams.set('p5-unit','UN_LW_P_JEDN_04');
quest.searchParams.set('p5-card1','VC_LW_JEDN_04');
quest.searchParams.set('inspect','5');
const questResult=await commanderPreview(quest);
assert.equal(questResult.members.length,5);
assert.equal(questResult.inspectedUnit.id,'UN_LW_P_JEDN_04');
assert.equal(questResult.members[4].loadout.card1,'VC_LW_JEDN_04');
const questJson=await (await partyBuilder(new URL(quest.href+'&view=party-export'),db)).json();
assert.equal(questJson.members.length,5);
quest.searchParams.set('mode','2');quest.searchParams.set('inspect','1');
const pvpResult=await commanderPreview(quest);
assert.equal(pvpResult.members.length,3);
assert.ok(pvpResult.effects.every(row=>!/Unit (4|5) · /.test(row.source)));
const locked=await (await partyBuilder(quest,db)).text();
assert.equal((locked.match(/data-party-formation-card="[45]" hidden/g)||[]).length,2);
quest.searchParams.set('mode','1');
const unlocked=await (await partyBuilder(quest,db)).text();
assert.doesNotMatch(unlocked,/data-party-formation-card="[45]" hidden/);
assert.match(unlocked,/data-party-member="5"/);
assert.doesNotMatch(unlocked,/<h3>Equipped passives<\/h3>/);
assert.match(unlocked,/<ul class="formation-supports" aria-label="Ability loadout">(?:(?!<\/ul>)[\s\S])*?data-party-formation-field="subjob"(?:(?!<\/ul>)[\s\S])*?data-party-formation-field="support1"(?:(?!<\/ul>)[\s\S])*?data-party-formation-field="support2"(?:(?!<\/ul>)[\s\S])*?data-party-formation-field="reaction"/);
assert.doesNotMatch(unlocked,/<details class="formation-ability-menu" open>/);
console.log('Quest unlocks slots 4/5; PvP locks both and excludes their cards, effects and costs.');

const estimateScenario=new URL(stag);
estimateScenario.searchParams.set('statue-hunt','5');
estimateScenario.searchParams.set('statue-snake','5');
const statueLabels=await (await partyBuilder(estimateScenario,db)).text();
for(const name of ['Serpent Stone Statue','Bull Stone Statue','Kirin Stone Statue','Lion Stone Statue','Knight Stone Statue'])assert.ok(statueLabels.includes(name));
const estimateStats=new Map((await snapshot(estimateScenario)).stats.map(row=>[row.key,row]));
assert.equal(estimateStats.get('hp').estimated,true);
assert.deepEqual(estimateStats.get('hp').sources.filter(r=>r.source.startsWith('Guild statue ·')&&r.source.includes('estimated')).map(x=>x.value),[229,229]);
const mixedStatues=new URL(estimateScenario);
mixedStatues.searchParams.set('statue-hunt','8');
const mixedStats=new Map((await snapshot(mixedStatues)).stats.map(r=>[r.key,r]));
assert.equal(mixedStats.get('hp').sources.filter(r=>r.source.startsWith('Guild statue ·')).reduce((sum,r)=>sum+r.value,0),596,
  '5% + 8% rounds only the combined statue contribution');
const withoutHunt=new URL(estimateScenario);
withoutHunt.searchParams.delete('statue-hunt');
assert.equal(estimateStats.get('hp').value-(await snapshot(withoutHunt)).stats.find(r=>r.key==='hp').value,229);
assert.equal(estimateStats.get('mag').sources.filter(r=>r.source.startsWith('Master Ability · self')&&r.source.includes('estimated')).length,1);

const agiStackUrl=new URL('https://workshop.test/party-formation?'+new URLSearchParams({
  mode:'2',unit:'UN_LW_P_BELL',card2:'VC_LW_BLDG','p2-unit':'UN_LW_P_STRN_10',
  'p3-unit':'UN_LW_P_JEDN_04','p3-card1':'VC_LW_ERKA','elder-awoken':'1'
}));
for(const [slot,basic,party] of [[1,56,14],[2,59,15]]){
  agiStackUrl.searchParams.set('inspect',String(slot));
  for(const path of ['/party-formation','/unit-builder']){
    agiStackUrl.pathname=path;
    const resp=await partyBuilder(agiStackUrl,db,true);assert.equal(resp.status,200);
    const report=await resp.json();
    const stat=report.permanent.stats.find(x=>x.key==='spd');
    assert.deepEqual(report.partyBonuses.filter(x=>x.type===26).map(x=>[x.main,x.sub,x.total]),[[18,7.5,25.5]]);
    const columns=permanentStatColumns(stat);
    assert.equal(columns.basic,basic);
    assert.equal(columns.party,party);
  }
}
console.log('Main + sub party AGI matches the client on both recipients and both Workshop views.');

// Default round-up is stat-agnostic, not special-cased for Area Res.
const roundingModule=await import('data:text/javascript;base64,'+Buffer.from(module+'\nexport {teamCardRows, teamPersonalCardRows, dossierGearTotal};').toString('base64'));
const roundingStats=[[1,2,5],[21,1,24],[42,3,24],[155,1,24],[311,1,24],[369,1,24]];
const sampleCard={id:'ROUNDING_FIXTURE',name:'Rounding fixture',data:{self_buffs:[{self_buff:'SELF'}]}};
const wearer={number:1,items:{unit:{id:'UNIT'},card2:sampleCard}};
const sampleRules={unitMeta:{},cardConditions:{},cards:{ROUNDING_FIXTURE:[['',roundingStats]]},subBuff:roundingStats.map(([buff])=>({buff,card_ratios:[300],self_ratios:[300]}))};
const buffData=Object.assign({},...roundingStats.map(([type,calc,value],i)=>({['type'+(i+1)]:type,['calc'+(i+1)]:calc,['val'+(i+1)]:value})));
for(const rows of [
  roundingModule.teamCardRows([wearer],wearer.items.unit,sampleRules,2),
  roundingModule.teamPersonalCardRows(wearer,sampleRules,2,{SELF:{effectIds:{self:['BUFF']}}},{BUFF:{data:buffData}})
]){
  assert.deepEqual(rows.map(row=>row.value),[2,8,8,8,8,8]);
  assert.ok(rows.every(row=>!row.note));
}
assert.equal(roundingModule.dossierGearTotal([20,7],'spd'),23);
assert.equal(roundingModule.dossierGearTotal([20,7],'mag'),24);
assert.equal(roundingModule.dossierGearTotal([20,6],'mag'),23,'exact integers do not increase');
console.log('Round-up covers multiple stat families in party and personal sub slots, and fractional gear overlap.');

// The elemental Master Ability conditions also include the owner. Keep this
// separate from account, equipment, Truststones, and battle-only effects.
assert.equal(stats.get('hp').sources.find(row=>row.source.startsWith('Master Ability · Light eligibility'))?.value,458);
for(const [id,element] of [['UN_LW_P_BELL','Fire'],['UN_LW_P_JEDN_04','Fire'],['UN_LW_P_CHEL','Ice'],['UN_LW_P_MRLK','Lightning']]){
 const only=new URL('https://workshop.test/unit-builder?unit='+id);
 const hp=(await snapshot(only)).stats.find(row=>row.key==='hp');
 const expected=Math.ceil(permanentStatColumns(hp).basic/10);
 assert.equal(hp.sources.find(row=>row.source.startsWith('Master Ability · '+element+' eligibility'))?.value,expected);
}

// User's Black Dragon board: ATK nodes 2/11/24/25 sum to 20%, independent
// of Lv.99 raw Esper attack. Disconnected purchases remain uncounted.
const blackDragon=new URL('https://workshop.test/unit-builder?'+new URLSearchParams({
 unit:'UN_LW_P_BELL',esper:'UN_LW_S_BLDG','esper-stage':'3',
 'esper-board':'1,2,3,5,8,11,12,13,14,16,17,18,20,24,25,27,28,33,34,40,41,45'
}));
const bdStats=async url=>new Map((await snapshot(url)).stats.map(r=>[r.key,r]));
const bdFull=await bdStats(blackDragon);
const bdNoBoard=new URL(blackDragon);bdNoBoard.searchParams.delete('esper-board');
const bdNone=await bdStats(bdNoBoard);
const bdAtk=bdFull.get('atk'),bdBasic=permanentStatColumns(bdAtk).basic;
assert.equal(bdAtk.sources.find(row=>row.source==='Esper Board · ATK % of Basic · estimated')?.value,Math.floor(bdBasic*0.20));
assert.equal(bdAtk.value-bdNone.get('atk').value,Math.floor(bdBasic*0.20));
assert.ok(bdFull.get('hp').sources.some(row=>row.source.startsWith('Esper Board · HP % of Basic')));
const bdFormation=new URL(blackDragon);bdFormation.pathname='/party-formation';
assert.deepEqual((await bdStats(bdFormation)).get('atk'),bdAtk);
const bdDisconnected=new URL(blackDragon);bdDisconnected.searchParams.set('esper-board','25');
assert.equal((await partyBuilder(bdDisconnected,db,true)).status,400);
console.log('Black Dragon: '+bdBasic+' Basic ATK, '+bdNone.get('atk').value+' → '+bdAtk.value+' from 20% in both views; disconnected nodes do not count.');

// Standard sub-slot card stats are separate from the identically named Esper.
const subBlack=new URL(blackDragon);
subBlack.searchParams.set('card2','VC_LW_BLDG');
subBlack.searchParams.set('elder-awoken','1'); // Holo cards still use Standard.
for(const path of ['/unit-builder','/party-formation']){
 subBlack.pathname=path;
 const projected=await bdStats(subBlack);
 for(const [key,value] of [['atk',48],['ap',20]]){
   assert.equal(projected.get(key).sources.find(r=>r.source.startsWith('Sub Vision Card · estimated standard slot ratio'))?.value,value);
   assert.equal(projected.get(key).value-bdFull.get(key).value,value);
 }
}
console.log('Black Dragon sub card contributes 48 ATK and 20 AP separately from Esper and party bonuses.');
