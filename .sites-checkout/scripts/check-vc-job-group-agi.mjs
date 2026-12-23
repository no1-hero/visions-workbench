import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder,teamCondition,tableData,cardConditionGroups,workshopJobGroups}=await import('data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {partyBuilder,teamCondition,tableData,cardConditionGroups,workshopJobGroups};').toString('base64'));
const [units,rules]=await Promise.all([tableData('units'),tableData('team-rules')]);
const elsirelle=units.UN_LW_P_ELSR,belle=units.UN_LW_P_BELL;
const groupId='VLC_BSW_BOW_FIS_MAC_BOK';
const condition=rules.cardConditions[groupId],quest=rules.cardConditions[groupId+'Q'];
assert(!condition.mainjobs.includes(elsirelle.jobs[0].id));
assert.equal(teamCondition(condition,elsirelle,rules,1,true),true);
assert.equal(teamCondition(condition,elsirelle,rules,1),false,'equipment still uses exact jobs');
assert.equal(teamCondition(condition,{...belle,jobs:[belle.jobs[0],elsirelle.jobs[0]]},rules,1,true),false,'subjobs do not qualify');
assert.equal(teamCondition({...condition,iname:'VLC_CUSTOM_EXACT'},elsirelle,rules,1,true),false,'unknown condition IDs remain exact');
assert.equal(teamCondition({...condition,elem:[1]},elsirelle,rules,1,true),false,'element restriction still applies');
assert.equal(teamCondition(quest,elsirelle,rules,1,true),true);
assert.equal(teamCondition(quest,elsirelle,rules,2,true),false);
// Audit every job-limited party ability in the archive. Legacy arena/map conditions do not classify as VC groups.
const used=new Set(Object.values(rules.cards).flatMap(rows=>rows.map(row=>row[0])));
const conditions=[...used].map(id=>rules.cardConditions[id]).filter(row=>row?.mainjobs?.length);
assert.equal(conditions.length,206);
for(const row of conditions){
  const groups=cardConditionGroups(row);
  assert(groups.length,row.iname+' needs an explicit job group mapping');
  for(const unit of Object.values(units)){
    const main=unit.jobs[0]?.id;
    const applies=row.mainjobs.includes(main)||(workshopJobGroups.byJob[main]||[]).some(group=>groups.includes(group));
    assert.equal(teamCondition(row,unit,rules,row.scope||1,true),applies,row.iname+' · '+unit.id);
  }
}
for(const id of ['VLC_SWORD','VLC_HEAL','VLC_ARENA_MAP_00054','LC_LGVG_MAP_046_4'])
  assert.deepEqual(cardConditionGroups(rules.cardConditions[id]),[]);
assert.deepEqual(cardConditionGroups(rules.cardConditions.VLC_GL_SWA_KAT_RDA),['SWA','KAT','RDA']);
assert.deepEqual(cardConditionGroups(rules.cardConditions.VLC_R_SR_GRP_1),['SWA','BSW','AXE','LAN']);
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(x){return x.map(()=>({results:[]}))}};
const sample={mode:'1',unit:elsirelle.id,card1:'VC_LW_SERL',card2:'VC_FFT_MV1','sub-rank':'standard',
  'p5-unit':'UN_LW_P_JUME_01','p5-card1':'VC_LW_CHCB1_01',esper:'UN_LW_S_BLDG','esper-stage':'3',
  gear1:'AF_LW_BSW_019_1',gear2:'AF_LW_ACC_077_1',gear3:'AF_ACC_LW_ELSR_02_1',
  support1:'SK_LW_EC_MSW_C_04B',support2:'SK_LW_WGN_P_2',reincarnation:'max',
  'trust-stones':'IT_AW_MT_I_UR_HP,IT_AW_MT_F_UR_HP,IT_AW_MT_W_UR_HP,IT_AW_MT_H_UR_SPD,IT_AW_MT_O_UR_SPD,IT_AW_MT_S_UR_SPD'};
for(const path of ['unit-builder','party-formation']){
  const request=async params=>await (await partyBuilder(new URL('https://workshop.test/'+path+'?'+new URLSearchParams(params)),db,true)).json();
  const agi=report=>report.permanent.stats.find(x=>x.key==='spd');
  const party=report=>agi(report).sources.filter(x=>/^(Main|Sub) VC · Unit /.test(x.source));
  const result=await request(sample);
  assert.deepEqual(party(result).map(x=>x.value),[10,4],'game capture: 14 AGI from party cards');
  assert.equal(agi(result).sources.find(x=>x.source.startsWith('Esper ·')).value,22);
  const withLion=agi(await request({...sample,'statue-lion':'10'}));
  assert.equal(withLion.value,119);
  assert.equal(withLion.sources.find(x=>x.source.includes('Lion Stone Statue')).value,2);
  assert.equal(party(await request({...sample,mode:'2'})).length,1,'inactive Quest slot cannot contribute');
  assert(!party(await request({mode:'1',unit:belle.id,'p5-unit':sample['p5-unit'],'p5-card1':sample['p5-card1']})).some(x=>x.source.includes('Delinquent Chocobo')));
  console.log(path+': Elsirelle AGI '+agi(result).value+', including the captured +14 party and +22 Esper.');
}
