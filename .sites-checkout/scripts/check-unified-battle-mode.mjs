import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,permanentPersonalMasteryRows}=await import('data:text/javascript;base64,'+
  Buffer.from(src+'\nexport {tableData,permanentPersonalMasteryRows}').toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
for(const path of ['/party-formation?unit=UN_LW_P_FINA_01','/unit-builder?unit=UN_LW_P_FINA_01&mode=2','/party-formation?unit=UN_LW_P_FINA_01&mode=3']){
  const html=await (await get(path)).text();
  const mode=html.match(/<select data-formation-mode>([\s\S]*?)<\/select>/)?.[1];
  assert.equal(mode,'<option value="4" selected>Guild War / Arena</option><option value="1">Quest</option>',path);
  assert.doesNotMatch(html,/name="mode" value="[23]"/);
}
const quest=await (await get('/party-formation?unit=UN_LW_P_FINA_01&mode=1')).text();
assert.match(quest,/<option value="1" selected>Quest<\/option>/);
assert.match(quest,/data-formation-size="5"/);
const pvp=await (await get('/party-formation?unit=UN_LW_P_FINA_01')).text();
assert.match(pvp,/data-formation-size="3"/);
const [skills,effects]=await Promise.all(['abilities','effects'].map(tableData));
const ma=(id,mode)=>permanentPersonalMasteryRows(skills[id],effects,mode);
for(const mode of [1,2,3,4])assert.ok(ma('SK_MA_LW_FINA_01_3',mode).some(r=>r.type===48&&r.calc===3&&r.value===20));
assert.ok(ma('SK_MA_FF9_ZDAN_3',1).some(r=>r.type===312&&r.value===2000));
assert.ok(!ma('SK_MA_FF9_ZDAN_3',4).some(r=>r.type===312&&r.value===2000));
assert.ok(ma('SK_MA_LW_CMLO_3',4).some(r=>r.type===311&&r.value===20),'mixed skill keeps verified PvP area resistance');
assert.ok(ma('SK_MA_LW_SAKR_3',4).some(r=>r.type===26&&r.value===20),'mixed skill keeps PvP agility');
assert.ok(!ma('SK_MA_LW_SAKR_3',4).some(r=>r.type===312&&r.value===2000),'mixed skill omits Quest cap in PvP');
assert.ok(ma('SK_MA_LW_SAKR_3',1).some(r=>r.type===312&&r.value===2000));
const dc=await (await get('/damage-calculator')).text();
assert.match(dc,/data-damage-battle-mode="4" aria-pressed="true">Guild War \/ Arena/);
assert.doesNotMatch(dc,/data-damage-battle-mode="[23]"/);
const unit=async (id,mode)=>(await (await get('/party-formation?view=damage-inputs&unit='+id+'&mode='+mode)).json()).attacker;
const [darkQuest,darkPvp,zidaneQuest,zidanePvp]=await Promise.all([unit('UN_LW_P_FINA_01',1),unit('UN_LW_P_FINA_01',4),unit('UN_FF9_P_ZDAN',1),unit('UN_FF9_P_ZDAN',4)]);
assert.equal(darkQuest.stats.esh,darkPvp.stats.esh);
assert.ok(zidaneQuest&&zidanePvp);
assert.ok(zidaneQuest.stats.dmax>zidanePvp.stats.dmax,'the Quest damage limit does not leak into the competitive forecast');
console.log('Unified mode: both builder entry points, legacy migration, 3v3/5v5, and common vs Quest Master Ability stats verified.');
