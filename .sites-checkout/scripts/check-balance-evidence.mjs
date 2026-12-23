import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,tableData}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {tableData};').toString('base64'));
const DB={prepare(){return{bind(){return this;},async first(){return null;},async all(){return {results:[]}}}},async batch(a){return a.map(()=>({results:[]}));}};
async function get(path){const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});assert.equal(r.status,200,path);return r;}
const ma=async unit=>(await get('/api/v1/mastery-abilities/'+unit)).json();
const [cetia,aileen,nivlu,yerma,queen]=await Promise.all(['un-lw-p-stia','un-lw-p-ailn','un-lw-p-nivl','un-lw-p-yerm','un-prs5-p-qunt'].map(ma));
const values=(report,scope)=>report.latest.groups.find(g=>g.scope===scope)?.values??[];
assert.ok(values(cetia,'While under Courage · Self').includes('Area Attack Res Piercing Rate (+30)'));
assert.ok(values(cetia,'While under Courage · Self').includes('Physical Dmg Reduction Piercing Rate (+30)'));
assert.ok(values(cetia,'On critical hit · Self').includes('Recovers 5 AP'));
assert.ok(values(aileen,'Quest only · Before damage · Target').some(v=>v.includes('Earth Res')));
assert.ok(!values(cetia,'Self').some(v=>v.includes('Reduction Piercing')));
assert.ok(cetia.latest.archiveValues.some(v=>v.scope==='While under Courage · Self'&&v.value==='+30'));
assert.ok(values(aileen,'At start of each action · All Earth allies on the map').includes('Restores 20% of Max HP'));
assert.ok(values(aileen,'At start of each action · All allies on the map').includes('Physical Damage Boost (+15%) · 1 turn'));
assert.ok(values(aileen,'Quest only · Self').includes('Damage Limit (+2000)'));
assert.ok(values(nivlu,'On a non-damage action · All allies on the map').includes('Nullifies Remove All Buffs (1 time)'));
assert.ok(values(yerma,'When HP is 50% or below · Self').includes('Physical Damage Boost (+30%)'));
const standing=yerma.comparison.delta.find(g=>g.scope==='Self');
assert.ok(standing.inherited.includes('DEF Piercing Rate (+40)'));
assert.ok(standing.added.includes('Physical Dmg Reduction Piercing Rate (+15)'));
assert.deepEqual(yerma.comparison.benchmark[0].cases.map(r=>[r.before,r.after,r.percent]),
  [[1949,1949,0],[1558,1617,3.8],[974,1109,13.9],[900,900,0]]);
assert.equal(cetia.comparison.benchmark.length,0,'Courage-gated DR penetration is not an always-on forecast');
assert.equal(queen.evidence.server.notConfirmed.length,2);
const base='/api/v1/penetration?unitId=un-ff15-p-nctt';
const candidates=await (await get(base)).json();
const ids=candidates.contributions.filter(c=>c.hitLane||c.amount===-40||['def','spr'].includes(c.stat)).map(c=>c.id).join(',');
for(const hitScope of ['unit','area']){
  const p=await (await get(base+'&effectIds='+ids+'&hitScope='+hitScope)).json();
  assert.ok(p.contributions.filter(c=>c.amount===-40).every(c=>c.eligibility==='Reduction, not a grant'));
  assert.ok(p.contributions.filter(c=>c.hitLane&&c.hitLane!==hitScope).every(c=>c.eligibility==='Other hit scope'));
  assert.notEqual(p.totals?.spr,0);
  assert.notEqual(p.totals?.[hitScope==='unit'?'areaAttackRes':'unitAttackRes'],40);
}
assert.equal((await (await get(base+'&effectIds='+ids)).json()).totals,null);
const page='/rework-tracker?system=balance-evidence';
const html=await (await get(page)).text();
assert.match(html,/1,558 → 1,617 \(\+3\.8%\)/);
assert.match(html,/Inherited effects/);
assert.match(await (await get(page+'&unit=un-lw-p-stia&hit=area')).text(),/While under Courage/);
assert.match(await (await get(page+'&unit=un-prs5-p-qunt')).text(),/4,050 HP/);
const units=await tableData('units');
const ranks=Object.values(units).filter(u=>u.masteryAbilityIds?.length>=3);
const reports=await Promise.all(ranks.map(u=>ma(u.id)));
assert.ok(reports.every(r=>r.comparison.status==='Archived MA2 → MA3'));
console.log(ranks.length+' archived MA2 → MA3 pairs; all reports available. Recipient, activation, exact damage, cap, provenance and hit scope cases passed.');

const hyoh=await (await get('/api/v1/penetration?unitId=un-lw-p-hyoo')).json();
const nova=hyoh.contributions.filter(row=>row.contexts.some(c=>c.ability==='Extreme Nova'));
assert.deepEqual(nova.map(x=>[x.stat,x.amount]).sort(),[['areaAttackRes',40],['slashRes',40]]);
assert.ok(nova.every(row=>row.amountProvenance.layer==='archive'&&row.rank==='max'&&row.operation==='grant'&&
  row.contexts.some(c=>c.ability==='Extreme Nova'&&c.recipient==='self'&&c.phase==='before-damage'&&c.durationTurns===3)));
const hyohMaster=hyoh.contributions.find(r=>r.id==='BUFF_MA_LW_HYOO_S_3_2');
assert.deepEqual(hyohMaster.contexts[0].mode,{archiveScope:'pvp-only',workshopScope:'all-workshop-modes'});
assert.equal(hyohMaster.contexts[0].sourceKind,'mastery');
const formation=await (await get('/party-formation?unit=UN_LW_P_HYOO&view=damage-inputs&mode=1')).json();
assert.equal(formation.attacker.stats['area-pen']-formation.attacker.stats['spr-pen'],40,'verified Workshop Quest mode gets the legacy PvP-only grant');
const cetiaPen=await (await get('/api/v1/penetration?unitId=un-lw-p-stia')).json();
assert.ok(cetiaPen.contributions.find(r=>r.id==='BUFF_MA_LW_STIA_S_3_2').contexts.some(c=>c.phase==='conditional'&&
  c.gates.includes('While under Courage')));
const blade=candidates.contributions.filter(r=>r.contexts.some(c=>c.ability==='Blade Toss'));
assert.deepEqual(blade.map(r=>[r.stat,r.amount]).sort(),[['def',-40],['spr',-40]]);
assert.ok(blade.every(r=>r.operation==='reduce-piercing'&&r.contexts.some(c=>c.recipient==='target')));
const queenPen=await (await get('/api/v1/penetration?unitId=un-prs5-p-qunt')).json();
assert.ok(queenPen.contributions.some(r=>r.id==='BUFF_WORKSHOP_PRS5_QUNT_MAGIC_PIERCE'&&r.amount===20&&r.amountProvenance.layer==='test'));
const hyohView=await (await get(page+'&unit=un-lw-p-hyoo&hit=area')).text();
assert.match(hyohView,/<h3>Before damage<\/h3>[^]*Extreme Nova · Self · 3 turns/);
assert.match(hyohView,/Archive mode: PvP only; Workshop: all Workshop modes/);
assert.match(await (await get(page+'&unit=un-ff15-p-nctt')).text(),/<h3>Anti-penetration:[^]*Blade Toss · Target/);
assert.match(await (await get(page+'&unit=un-prs5-p-qunt')).text(),/Workshop \(TEST\) overlay, not live-game evidence/);
console.log('Source vocabulary checks passed for Extreme Nova, Hyoh MA3, Cetia, Blade Toss, and Queen (TEST).');
