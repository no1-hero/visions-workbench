import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,partyBuilder,equipmentIndex,gearFind}=await import('data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {partyBuilder,equipmentIndex,gearFind};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const records=await equipmentIndex();
const formScript=await (await worker.fetch(new Request('https://workshop.test/import-buffs.party-buffs-v1.js'),{DB:db})).text();
// The removed upgrade control must not be required during either form's startup.
assert.doesNotMatch(formScript,/partyForm\.querySelector\('\[name="gear-upgrade"\]'\)\.addEventListener/);
const cloud='UN_FF7AC_P_CLUD',els='UN_LW_P_ELSR',belle='UN_LW_P_BELL';
for(const path of ['/unit-builder','/party-formation']){
  const render=async params=>partyBuilder(new URL(path+'?'+new URLSearchParams(params),'https://workshop.test'),db);
  const pick=async(params,slot='gear1',unit=cloud)=>(await render({view:'party-picks',slot,'for-unit':unit,...params})).json();
  const markup=await (await render({unit:cloud})).text();
  assert.match(markup,/data-party-equipment-filters hidden><details class="gear-filters"><summary>Equipment filters/);
  for(const key of ['sort','order','category','subtype','rarity','stat','min','effect','scope']){
    assert.match(markup,new RegExp('name="'+key+'"'));
  }
  assert.doesNotMatch(markup,/data-party-pick-all-upgrades|Show all equipment upgrades|name="(?:gear-)?upgrade"/);
  if(path==='/party-formation'){
    assert.match(markup,/data-party-equip-type/);
    assert.doesNotMatch(markup,/data-party-pick-show-types/);
  }else assert.doesNotMatch(markup,/data-party-equip-type/);
  const search=await pick({category:'weapon',subtype:'Greatsword',stat:'atk',min:'100',sort:'atk',order:'desc',upgrade:'exact6'});
  assert(search.total>0);
  const atk=search.items.map(x=>records[x.id].statValues.atk);
  assert.deepEqual(atk,atk.slice().sort((a,b)=>b-a));
  assert(search.items.every(x=>records[x.id].upgrade===6&&records[x.id].subtypes.includes('Greatsword')&&records[x.id].statValues.atk>=100&&x.matchStat));
  assert.equal((await pick({category:'weapon',subtype:'Dagger',upgrade:'all'})).total,0);
  assert.equal((await pick({category:'weapon',subtype:'Dagger',upgrade:'all'})).gearEmptyReason,'not-eligible');
  assert.equal((await pick({q:'unmatched-workshop-fixture-34826'})).gearEmptyReason,'no-match');
  const aim=await pick({q:'Carnwennan',upgrade:'1'},'gear2',belle);
  assert(aim.items.some(x=>x.id==='AF_LW_DAG_020_1'));
  assert(aim.items.every(x=>records[x.id].upgrade===1));
  const defaultSet=await pick({q:'Carnwennan'},'gear2',belle);
  assert(defaultSet.items.some(x=>x.id==='AF_LW_DAG_020_5'));
  assert(!defaultSet.items.some(x=>x.id==='AF_LW_DAG_020_1'));
  const phone='AF_FF7AC_ACC_002_6';
  const limited={q:"Cloud's Phone",effect:'Reaction Block +40',scope:'limited',category:'accessory',upgrade:'exact6'};
  assert((await pick(limited)).items.some(x=>x.id===phone&&x.matchEffects.some(e=>e.includes('+40'))));
  assert(!(await pick(limited,'gear1',els)).items.some(x=>x.id===phone),'do not advertise Cloud-only effect to Elsirelle');
  assert((await pick({...limited,'own-equipment':1})).items.some(x=>x.id===phone));
  assert.equal((await pick({...limited,scope:'active'})).total,0);
  const rarity=await pick({rarity:'4',category:'armor',sort:'rarity'});
  assert(rarity.total>0&&rarity.items.every(x=>records[x.id].rarity===4&&records[x.id].category==='armor'));
  const tmr=await pick({q:'Illusory Bell',stat:'spd',min:1,mode:1,member:1,'p2-unit':els,'p2-gear3':'AF_ACC_LW_ZIZA_1'},'gear3');
  assert.equal(tmr.total,0,'already-equipped TMR cannot sneak into a filtered result');
  const tmrOpen=await pick({sort:'spd',order:'asc',stat:'spd',min:1},'gear3');
  assert(tmrOpen.total>0&&tmrOpen.items.every(x=>records[x.id].category==='tmr'));
  const agi=tmrOpen.items.map(x=>records[x.id].statValues.spd);
  assert.deepEqual(agi,agi.slice().sort((a,b)=>a-b));
  const esper=await pick({category:'armor'},'esper');
  assert(esper.total>0,'gear-only facets do not leak into Esper pickers');
  assert.equal((await pick({stat:'atk',min:99999},'esper')).total,0,'shared stat facets apply to Espers');
  console.log(path+': category/type, rarity, upgrade, stats, sorting, effect scope, unit compatibility and TMR exclusivity passed.');
}
