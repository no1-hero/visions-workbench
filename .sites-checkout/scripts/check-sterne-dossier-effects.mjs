import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {sourceAbilityReport,dossierAbilityEffectGrid,tableData}=await import('data:text/javascript;base64,'+
  Buffer.from(bundle+'\nexport {sourceAbilityReport,dossierAbilityEffectGrid,tableData};').toString('base64'));
const [skills,effects,links]=await Promise.all(['abilities','effects','mastery-links'].map(tableData));
const report=id=>sourceAbilityReport(skills[id],skills,effects,links);
const grid=id=>dossierAbilityEffectGrid(report(id));
const oath=report('SK_LW_STRN_10_P_1');
const scopes=new Map(oath.dossierGroups.map(({scope,values})=>[scope,values]));
assert.deepEqual(scopes.get('Self'),[
  'MAG (+24%)','Pierce Attack Res Piercing Rate (+40)','Area Attack Res Piercing Rate (+40)',
  'Area Attack Res (+12)','SPR Piercing Rate (+40)'
]);
assert.deepEqual(scopes.get('On hit · Target'),[
  'Area Attack Res Piercing Rate (−30) · 4 turns','Unit Attack Res Piercing Rate (−30) · 4 turns'
]);
assert.deepEqual(scopes.get('When an ally is KO’d · Self'),['CT (+25)']);
assert.ok(!scopes.has('Conditional · Self'),'There must not be a second, unlabeled CT trigger');
const oathMarkup=grid('SK_LW_STRN_10_P_1');
assert.match(oathMarkup,/data-mastery-scope="On hit · Target"/);
assert.match(oathMarkup,/Area Attack Res Piercing Rate −30 · 4 turns/);
assert.match(oathMarkup,/Unit Attack Res Piercing Rate −30 · 4 turns/);
assert.match(oathMarkup,/When an ally is KO’d · Self/);
assert.match(oathMarkup,/>CT \+25<\/span>/);
assert.match(dossierAbilityEffectGrid(oath,'Subjob: Lion’s Blade'),/<p class="ability-jobname">Subjob: Lion’s Blade<\/p>/);
assert.doesNotMatch(oathMarkup,/Full ability description/,'No repeated prose dropdown');
const self= oathMarkup.split('data-mastery-scope="Self">')[1].split('</div>')[0];
const rows=[...self.matchAll(/data-effect-row="([^"]+)">([\s\S]*?)<\/ul>/g)];
assert.deepEqual(rows.map(([,type,body])=>[type,[...body.matchAll(/<li>/g)].length]),[['core',1],['penetration',3],['defense',1]]);
assert.match(rows[1][2],/SPR Piercing Rate \+40[\s\S]*Pierce Attack Res Piercing Rate \+40[\s\S]*Area Attack Res Piercing Rate \+40/);
assert.match(dossierAbilityEffectGrid({abilityId:'TEST',groups:[{scope:'Conditional · Allies',values:['AGI (+20%)']}]}),/data-mastery-scope="Conditional · Allies"><h5><span class="attack-tag tag-scope" title="Allies">Allies<\/span>/);
assert.match(grid('SK_LW_STRN_10_P_2'),/Damage barrier · 50% reduction · 4 hits/);
assert.match(grid('SK_LW_STRN_10_S_2'),/data-mastery-scope="Another ally"[^]*Courage/);
const reaction=grid('SK_LW_STRN_10_R_1');
assert.match(reaction,/Base activation rate 15%/);
assert.match(reaction,/Perfect physical evasion/);
assert.match(reaction,/Perfect magic evasion/);
assert.match(grid('SK_LW_EC_STRN_10_C_01_B'),/data-mastery-scope="Before damage"[^]*Removes Reraise/);
assert.doesNotMatch(grid('SK_LW_STRN_10_S_2'),/Full ability description/,'No secondary prose dropdown');
assert.match(grid('SK_LW_STRN_10_M_2'),/Slow · 25% chance · 2 turns/);
assert.match(grid('SK_LW_STRN_10_EN_A_01'),/Poison · 40% chance · 3 turns[\s\S]*Frostbite · 40% chance · 2 turns/);
assert.match(grid('SK_LB_LW_STRN_10_B'),/Acquired AP \+30% · 4 turns/);
console.log('Sterne Oath, barrier, ally buff, reaction, and attack tags match the archived values and timing.');

const higanbana=grid('SK_LW_STRN_10_S_3');
assert.match(higanbana,/data-mastery-scope="Before damage"[\s\S]*>All attack-type Res −20% · Slash, Pierce, Strike, Missile, Magic · 3 turns<\/span>/);
assert.match(higanbana,/data-mastery-scope="On hit · Target"[\s\S]*Seals HP Absorption · 3 turns/);
const kokushin=grid('SK_LB_LW_STRN_10_B');
assert.match(kokushin,/data-mastery-scope="Before damage"[\s\S]*Removes all buffs[\s\S]*Remove All Buffs seal flag · no duration recorded/);
assert.match(kokushin,/data-mastery-scope="Self"[\s\S]*Nullifies Remove All Buffs \(1 time\)/);
assert.doesNotMatch(kokushin,/Seals Remove All Buffs/);
assert.match(kokushin,/Description says AP Auto-Restore; effect record increases AP acquired/);
