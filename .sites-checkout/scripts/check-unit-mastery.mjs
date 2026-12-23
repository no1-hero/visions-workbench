import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder,tableData,permanentPersonalMasteryRows,permanentPartyMasteryRows,resolvedMasterAbility}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {partyBuilder,tableData,permanentPersonalMasteryRows,permanentPartyMasteryRows,resolvedMasterAbility};').toString('base64'));
const [units,skills,effects]=await Promise.all(['units','abilities','effects'].map(tableData));
const actual={units:0,resolved:0,matchedElement:0,universal:0,ineligibleOwnElement:0,personalTarget:0,missing:[]};
const packages=(skill)=>new Set(skill.effectIds.target);
for(const unit of Object.values(units)){
  actual.units++;
  const skill=resolvedMasterAbility(unit,skills);
  if(!skill){actual.missing.push(unit.id);continue;}
  actual.resolved++;
  const self=permanentPartyMasteryRows(skill,unit,effects);
  const hp=self.filter(({row})=>row.type===1&&row.calc===2);
  if(skill.data.target===10){
    for(const id of packages(skill)){
      const d=effects[id].data;
      const columns=Object.keys(d).filter(k=>/^type\d+$/.test(k)).map(k=>k.slice(4));
      const stat=columns.find(i=>d['type'+i]===1&&d['calc'+i]===2);
      if(!stat)continue;
      const value=d['val'+stat+'1']??d['val'+stat];
      const element=d.conds?.length?d.conds[0]-10:0;
      if(!element)actual.universal++;
      else if(!unit.elementIds.includes(element)){
        actual.ineligibleOwnElement++;
        assert(!hp.some(row=>row.element===element),unit.id+' must not buff its own mismatched element');
        continue;
      }else actual.matchedElement++;
      assert(hp.some(row=>row.element===element&&row.row.value===value),unit.id+' must receive its own target package');
    }
  }else if(skill.data.target===0){
    actual.personalTarget++;
    assert.equal(self.length,0,unit.id+' self-target ability must not be shared');
    assert(permanentPersonalMasteryRows(skill,effects).length,unit.id+' still gets its unconditional target-field passives');
  }
}
const notePatch=units.UN_FF8_P_EDEA.workshopServerPatch?.date==='2026-12-12';
assert.deepEqual(actual,{units:369,resolved:368,matchedElement:notePatch?348:324,universal:6,ineligibleOwnElement:notePatch?0:24,personalTarget:16,missing:['UN_FF9_P_ZDAN_01']});

const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const belle='UN_LW_P_BELL',jayden='UN_LW_P_JEDN_04',sterne='UN_LW_P_STRN_10',glad='UN_FF15_P_GLDS',slime='UN_DQTC_P_SLIM',edea='UN_FF8_P_EDEA';
const get=async(path,params)=>{
  const res=await partyBuilder(new URL('https://workshop.test/'+path+'?'+new URLSearchParams(params)),db,true);
  assert.equal(res.status,200);
  return (await res.json()).permanent;
};
const hp=report=>report.stats.find(row=>row.key==='hp');
const sources=(report)=>hp(report).sources.filter(row=>row.source.includes('eligibility'));
const attacks=(report,name)=>report.stats.find(row=>row.name===name)?.sources.filter(row=>row.source.includes('eligibility'))??[];
for(const path of ['unit-builder','party-formation']){
  const b=await get(path,{unit:belle,mode:'2'});
  const j=await get(path,{unit:jayden,mode:'2'});
  const party={unit:belle,'p2-unit':jayden,'p3-unit':sterne,mode:'2'};
  const bTeam=await get(path,party);
  const jTeam=await get(path,{...party,inspect:'2'});
  const sTeam=await get(path,{...party,inspect:'3'});
  for(const [solo,team,other] of [[b,bTeam,'Jayden'],[j,jTeam,'Belle']]){
    const [first,second]=sources(team);
    assert.deepEqual(first,sources(solo)[0]);
    assert.match(second.source,new RegExp('Ally Master Ability · .*'+other+'.*Fire eligibility.*10% of Basic'));
    assert.equal(hp(team).value-hp(solo).value,second.value);
    assert.deepEqual(attacks(team,'Fire Attack').map(x=>x.value),[15,15]);
  }
  assert.equal(sources(sTeam).length,1,'no Fire mastery should land on Light Sterne');
  assert.match(sources(sTeam)[0].source,/Light eligibility/);
  const quest={unit:belle,'p4-unit':jayden,'p5-unit':glad};
  assert.equal(sources(await get(path,{...quest,mode:'2'})).length,1);
  assert.equal(sources(await get(path,{...quest,mode:'3'})).length,1);
  assert.equal(sources(await get(path,{...quest,mode:'1'})).length,4);
  const gladSolo=await get(path,{unit:glad,mode:'2'});
  assert.equal(sources(gladSolo).length,2,'Gladiolus grants all-allies HP and Fire-allies HP');
  const frost=await get(path,{unit:belle,'p2-unit':'UN_LW_P_ADLD',mode:'2'});
  assert(frost.stats.find(x=>x.key==='frz').sources.some(x=>x.value===25&&x.source.includes('Adelard')));
  const duplicate=await get(path,{unit:belle,'p2-unit':belle,mode:'2'});
  assert.equal(sources(duplicate).length,1,'invalid duplicate unit cannot stack');
  const universal=await get(path,{unit:sterne,'p2-unit':glad,mode:'2'});
  assert.equal(sources(universal).length,2);
  assert.match(sources(universal)[1].source,/All elements eligibility/);
  const soloSlime=await get(path,{unit:slime,mode:'2'});
  const slimeRow=hp(soloSlime).sources.find(x=>x.source.startsWith('Master Ability · self'));
  assert.match(slimeRow?.source??'',/30% of Basic/);
  assert.equal(sources(await get(path,{unit:belle,'p2-unit':slime,mode:'2'})).length,1,'Slime does not broadcast personal HP');
  const edeaSources=sources(await get(path,{unit:edea,mode:'2'}));
  assert.equal(edeaSources.length,notePatch?1:0);
  if(notePatch)assert.match(edeaSources[0].source,/Light eligibility/);
  const account=await get(path,{...party,'account-mastery60':'1'});
  assert.deepEqual(sources(account),sources(bTeam),'account mastery toggle must not change unit Master Ability stacking');
  console.log(path+': solo, reciprocal buff, mismatched element, all-element, personal-only, mode isolation, duplicate and account toggle passed. Belle party HP delta:',hp(bTeam).value-hp(b).value);
}
console.log(actual);
