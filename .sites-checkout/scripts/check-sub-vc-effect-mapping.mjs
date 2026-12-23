import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,cardIndex,teamCardRows,teamPersonalCardRows,cardSubValue}=await import(
 'data:text/javascript;base64,'+Buffer.from(source+'\nexport {tableData,cardIndex,teamCardRows,teamPersonalCardRows,cardSubValue};').toString('base64'));
const db={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=async(path)=>(await worker.fetch(new Request('https://workshop.test'+path),{DB:db})).json();

const [cards,units,effects,skills,{records,rules}]=await Promise.all([
 tableData('vision-cards'),tableData('units'),tableData('effects'),tableData('abilities'),cardIndex()
]);
assert.equal(Object.keys(records).length,334);
const numeric=Object.values(records).flatMap(card=>card.effects.filter(r=>Number.isFinite(r.value)&&['party','bestowed'].includes(r.scope[0])));
assert.ok(numeric.length>1400);
for(const row of numeric)for(const elder of [false,true])
 assert.ok(Number.isFinite(cardSubValue(row.effectType,row.calculation,row.value,rules,elder,row.scope[0]==='bestowed')),row.name);
assert.equal(cardSubValue(516,30,1,rules,false,true),null,'do not scale trigger counters');
assert.equal(cardSubValue(319,1,25,rules,false),13);
assert.equal(cardSubValue(319,1,25,rules,true),15);
const card=cards.VC_FF14_MV6,ellshra=units.UN_LW_P_ELSI,queen=units.UN_PRS5_P_QUNT;
const member={number:1,items:{unit:ellshra,card2:card},elder:false};
const forEllshra=teamCardRows([member],ellshra,rules,2,effects,skills);
assert.ok(forEllshra.some(r=>r.type===319&&r.value===13&&!r.note));
assert.ok(!teamCardRows([member],queen,rules,2,effects,skills).some(r=>r.type===319&&!r.note));
assert.ok(!forEllshra.some(r=>r.type===1&&!r.note),'Quest HP must not count in Arena');
assert.ok(teamCardRows([member],ellshra,rules,1,effects,skills).some(r=>r.type===1&&r.value===20&&!r.note));
const pv=async(slot)=>get('/party-formation?'+new URLSearchParams({view:'party-picks',member:1,slot,mode:4,unit:ellshra.id,q:'Dawntrail'}));
const [main,sub]=await Promise.all([pv('card1'),pv('card2')]);
const sprcard=x=>x.items.find(r=>r.id===card.id).mechanics.find(r=>r.name==='SPR Piercing Rate');
assert.equal(sprcard(main).amount,'+25');
assert.equal(sprcard(sub).amount,'+13');
assert.ok(sprcard(sub).recipients.includes('Ellshra'));
const wind=units.UN_FF9_P_ZDAN,windCard=cards.VC_LW_GLMS;
const windy={number:1,items:{unit:wind,card2:windCard},elder:false};
const wears=teamPersonalCardRows(windy,rules,2,skills,effects);
assert.ok(wears.some(row=>row.type===319&&row.value===10&&!row.note));
assert.ok(!teamPersonalCardRows({...windy,items:{unit:queen,card2:windCard}},rules,2,skills,effects)
 .some(row=>row.type===319&&!row.note),'the echoed elemental condition still limits wearer eligibility');
const dancer=records.VC_LW_EXIA_02.effects.find(row=>row.scope[0]==='active'&&row.name==='Christmas Triple Strike');
assert.ok(dancer&&dancer.value==null,'vision ability is not a standing Sub modifier');
console.log(`All ${numeric.length} numeric effects across 334 Vision Cards have Standard/Elder Sub values; Dawntrail, wearer restrictions and Quest eligibility agree with Formation.`);
