import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script,runInNewContext as runDialogFixture} from 'node:vm';

const bundle = await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker} = await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const db = {
  prepare() { return {bind() {return this;}, async first() {return null;}}; },
  async batch(statements) { return statements.map(()=>({results:[]})); }
};
async function get(path,status=200) {
  const response = await worker.fetch(new Request('https://workshop.test'+path),{DB:db});
  assert.equal(response.status,status,path);
  return response.text();
}
// Compile the same concatenated frontend that every page receives. Execute the
// Stats Details wiring against a native-dialog-shaped fixture to guard click and focus.
const clientScript=await get('/import-buffs.js');
assert.doesNotThrow(()=>new Script(clientScript),'the full public frontend must parse');
const backdropHandlers={};
const backdropSource=clientScript.slice(clientScript.indexOf('// Shared light-dismiss fallback'),clientScript.indexOf('const importButton ='));
runDialogFixture(backdropSource,{document:{addEventListener:(type,fn)=>{backdropHandlers[type]=fn;}},Event});
let backdropClosed=0;
const oldDialog={matches:()=>true,getBoundingClientRect:()=>({left:10,right:100,top:10,bottom:100}),
  dispatchEvent:()=>true,close:()=>{backdropClosed++;}};
const pointer=(target,x,y,button=0)=>({target,clientX:x,clientY:y,button,isPrimary:true,preventDefault(){}});
backdropHandlers.pointerdown(pointer(oldDialog,15,15));
backdropHandlers.click(pointer(oldDialog,1,1));
assert.equal(backdropClosed,0,'dragging from inside does not dismiss');
backdropHandlers.pointerdown(pointer(oldDialog,1,1));
backdropHandlers.pointercancel(pointer(oldDialog,1,1));
backdropHandlers.click(pointer(oldDialog,1,1));
assert.equal(backdropClosed,0,'canceled pointers do not dismiss');
backdropHandlers.pointerdown(pointer(oldDialog,1,1));
backdropHandlers.click(pointer(oldDialog,1,1));
assert.equal(backdropClosed,1,'the legacy fallback dismisses true backdrop clicks');
const nativeDialog={...oldDialog,closedBy:'any'};
backdropHandlers.pointerdown(pointer(nativeDialog,1,1));
backdropHandlers.click(pointer(nativeDialog,1,1));
assert.equal(backdropClosed,1,'supported browsers use native dismissal');
const exception={...oldDialog,matches:()=>false};
backdropHandlers.pointerdown(pointer(exception,0,0));
backdropHandlers.click(pointer(exception,0,0));
assert.equal(backdropClosed,1,'confirmation is not light-dismissed');
backdropHandlers.pointerdown({...pointer(oldDialog,0,0),pointerId:1});
backdropHandlers.click({...pointer(oldDialog,0,0),pointerId:2});
assert.equal(backdropClosed,1,'one pointer cannot complete another pointer’s gesture');
backdropHandlers.pointerdown({...pointer(oldDialog,0,0),pointerId:1});
backdropHandlers.click({...pointer(oldDialog,0,0),pointerId:1,detail:0});
assert.equal(backdropClosed,1,'keyboard/programmatic click does not light-dismiss');
const prevented={...oldDialog,dispatchEvent:event=>{assert.equal(event.type,'cancel');return false;}};
backdropHandlers.pointerdown(pointer(prevented,0,0));
backdropHandlers.click(pointer(prevented,0,0));
assert.equal(backdropClosed,1,'prevented cancel keeps dialog open');
const other={...oldDialog};
backdropHandlers.pointerdown(pointer(oldDialog,0,0));
backdropHandlers.click(pointer(other,0,0));
assert.equal(backdropClosed,1,'drag across nested dialogs does not dismiss either');
backdropHandlers.pointerdown(pointer(oldDialog,0,0));
backdropHandlers.click(pointer(oldDialog,0,0));
assert.equal(backdropClosed,2,'a true backdrop at viewport origin dismisses');
assert.doesNotMatch(clientScript,/const outsideDialog=/,'Unit Art uses single shared backdrop handler');

const unitStatsCode=clientScript.split('// The named dialog is server-rendered')[1].split('const liveFilters')[0].split('\n').slice(1).join('\n');
const statsHandlers={};
const testOpener={addEventListener:(name,fn)=>{statsHandlers[name]=fn;},focus:()=>{testOpener.focused=true;}};
const testDialog={open:false,showModal(){this.open=true;},addEventListener:(name,fn)=>{statsHandlers[name]=fn;}};
runDialogFixture(unitStatsCode,{document:{querySelector:()=>testOpener,getElementById:id=>id==='unit-stats-dialog'?testDialog:null},location:{hash:''},window:{addEventListener(){}}});
assert.equal(testDialog.open,false);
let defaultPrevented=false;
statsHandlers.click({preventDefault(){defaultPrevented=true;}});
assert.ok(testDialog.open&&defaultPrevented);
statsHandlers.close();
assert.ok(testOpener.focused);

const boostExample=JSON.parse(await get('/effects-guide?view=results&q=Boost'));
assert.match(boostExample.html,/When Boost is active in battle:[\s\S]*?stacks with a normal modifier to the same stat/);
const accuracyExample=JSON.parse(await get('/effects-guide?view=results&q=Accuracy'));
assert.match(accuracyExample.html,/When attacking:<\/strong>[\s\S]*?Raises Accuracy Rate\./);
const innocenceEntry=JSON.parse(await get('/effects-guide?view=results&q=Innocence'));
assert.doesNotMatch(innocenceEntry.html,/<h3>Innocence<\/h3>/);
const fireEaterPage=JSON.parse(await get('/effects-guide?view=results&q=Fire+Eater'));
assert.match(fireEaterPage.html,/Element Eaters[\s\S]*When an attack hits a Fire unit/);
const fennesPage=JSON.parse(await get('/effects-guide?view=results&q=Fennes+Killer'));
assert.match(fennesPage.html,/Lilyth and Ramada each have Fennes Killer \+20/);
const unusedFaction=JSON.parse(await get('/effects-guide?view=results&q=Leonis+Killer'));
assert.doesNotMatch(unusedFaction.html,/<h3>Leonis Killer/);
assert.doesNotMatch(fennesPage.html,/<h3>Fennes Killer Upon/);
const roster = await get('/units');
const materiaRef=await get('/materia');
assert.match(materiaRef,/href="\/materia" aria-current="page"/);
assert.match(materiaRef,/Materia · Truststones/);
assert.match(materiaRef,/14 sets ·/);
assert.equal((materiaRef.match(/class="materia-stone"/g)||[]).length,42);
assert.match(materiaRef,/33–100[\s\S]*13–40 \/ 53–160/);
const archivedMateria=JSON.parse(await get('/materia?view=results&rarity=all&kind=stones'));
assert.equal((archivedMateria.html.match(/class="materia-stone"/g)||[]).length,42);
assert.equal((archivedMateria.html.match(/class="materia-stone-group"/g)||[]).length,14);
const vitalStones=archivedMateria.html.match(/data-materia-stone-group="MTT_HP"[^]*?<\/article>/)?.[0];
assert.match(vitalStones,/Shared max stats[\s\S]*?>HP<\/span> <strong>\+260/);
assert.equal((vitalStones.match(/>HP<\/span> <strong>\+260/g)||[]).length,1);
assert.match(vitalStones,/data-materia-position="I"[\s\S]*?Critical evasion<\/span> <strong>\+19/);

const stoneCards=html=>[...html.matchAll(/<details class="materia-stone" data-materia-position="([^"]+)" data-materia-form="([^"]+)">([\s\S]*?)<\/summary>/g)];
const sortedMateria=JSON.parse(await get('/materia?view=results&kind=stones&rollStat=hp'));
const hpCaps=stoneCards(sortedMateria.html).map(([, , ,body])=>Number(body.match(/>HP<\/span> <strong>\+(\d+)/)?.[1]??-1));
assert.equal(hpCaps.length,42);
assert.doesNotMatch(sortedMateria.html,/Shared max stats/);
assert.match(sortedMateria.html,/Compared by max HP/);
assert.deepEqual(hpCaps,[...hpCaps].sort((a,b)=>b-a));
const ascendingMateria=JSON.parse(await get('/materia?view=results&kind=stones&rollStat=hp&rollOrder=asc'));
const ascendingCaps=stoneCards(ascendingMateria.html).map(([, , ,body])=>Number(body.match(/>HP<\/span> <strong>\+(\d+)/)?.[1]??-1));
assert.deepEqual(ascendingCaps.filter(n=>n>=0),hpCaps.filter(n=>n>=0).reverse());
assert.equal(ascendingCaps.at(-1),-1);
const iStones=JSON.parse(await get('/materia?view=results&kind=stones&slot=I'));
assert.equal(stoneCards(iStones.html).length,7);
assert.ok(stoneCards(iStones.html).every(([,pos])=>pos==='I'));
const formStones=JSON.parse(await get('/materia?view=results&kind=stones&form=MTT_HP&form=MTT_SPD'));
assert.equal(stoneCards(formStones.html).length,6);
assert.deepEqual([...new Set(stoneCards(formStones.html).map(([, ,form])=>form))].sort(),['MTT_HP','MTT_SPD']);
const twoLeft=JSON.parse(await get('/materia?view=results&kind=stones&ability1=STOP_RES%7Cresistance&ability2=POISON_RES%7Cresistance'));
assert.equal(stoneCards(twoLeft.html).length,21);
assert.ok(stoneCards(twoLeft.html).every(([,pos])=>'IFW'.includes(pos)));
const incompatible=JSON.parse(await get('/materia?view=results&kind=stones&ability1=STOP_RES%7Cresistance&ability2=MAG%7Cpercent'));
assert.equal(stoneCards(incompatible.html).length,0);
assert.match(materiaRef,/Additional Ability 1[\s\S]*Additional Ability 2/);
assert.match(materiaRef,/Filter stone position[\s\S]*Position I[\s\S]*Position S/);

const stopRef=JSON.parse(await get('/materia?view=results&q=Stop+Res&side=left&kind=perks'));
assert.match(stopRef.html,/Stop Res[\s\S]*\+25/);
assert.doesNotMatch(JSON.parse(await get('/materia?view=results&q=Stop+Res&side=right')).html,/Stop Res/);
assert.match(JSON.parse(await get('/materia?view=results&q=Vital&slot=I')).html,/All-Elem Attack Res \+5/);
const setsRef=JSON.parse(await get('/materia?view=results&kind=sets')).html;
assert.equal(new Set([...setsRef.matchAll(/src="\/art\/(materia-set-[a-z]+\.png)"/g)].map(match=>match[1])).size,14);
assert.match(setsRef,/Active[\s\S]*Max AP \+10% \/ AP Cost Rate -10/);
assert.match(setsRef,/Technical[\s\S]*Max TP \+10% \/ Acquired AP \+25%/);
assert.match(setsRef,/Avoid[\s\S]*Critical Evasion \+25/);
assert.match(setsRef,/Speed[\s\S]*AGI \+3 \/ Evasion \+5/);
const {gunzipSync}=await import('node:zlib');
const referenceGear=JSON.parse(gunzipSync(await readFile(new URL('../worker/api-data/equipment.json.gz',import.meta.url))));
const unitTmr=Object.values(referenceGear).filter(record=>record.trustRewardUnitIds?.length);
assert.equal(unitTmr.length,360);
assert.equal(unitTmr.filter(record=>record.data.type===0).length,56);
assert.deepEqual(unitTmr.filter(record=>record.name.startsWith('Cosmetic:')).map(record=>record.displayName),['Arcadia Gun']);
const referenceMateria=JSON.parse(gunzipSync(await readFile(new URL('../worker/api-data/materia.json.gz',import.meta.url))));
assert.equal(Object.keys(referenceMateria.skillReference).length,403);

assert.match(roster,/<h1>Unit Browser<\/h1>/);
const sidebarOf = html => html.match(/<aside class="player-sidebar">([\s\S]*?)<\/aside>/)?.[1]||'';
const navigation=sidebarOf(roster);
assert.match(navigation,/<a class="brand workshop-title-plate" href="\/"><span>Visions Workshop<\/span>/);
const banner=await worker.fetch(new Request('https://workshop.test/art/workshop-sidebar-banner.webp'),{DB:db});
assert.equal(banner.status,200);
assert.equal(banner.headers.get('Content-Type'),'image/webp');
assert.ok((await banner.arrayBuffer()).byteLength>1000);
assert.match(navigation,/href="\/units" aria-current="page"/);
for(const path of ['/custom-units','/equipment','/vision-cards','/espers','/effects-guide','/party-formation'])
  assert.ok(navigation.includes('href="'+path+'"'),path);
assert.doesNotMatch(navigation,/\/new|\/edit|\/mcp|\/api\//);
assert.match(navigation,/<summary>Browse Workshop<\/summary>/);
const referenceNavigation=[...navigation.matchAll(/>Reference<\/span>([^]*?)<\/div>/g)];
assert.equal(referenceNavigation.length,2);
assert.doesNotMatch(navigation,/<span class="player-nav-label">Units<\/span>/);
const navCss=await get('/archive.css');
assert.match(navCss,/grid-template-columns:12\.75rem minmax\(0,1fr\)/);
assert.match(navCss,/\.player-sidebar \.player-nav a,\.player-sidebar \.workshop-title-plate span\{white-space:nowrap\}/);
for(const [,links] of referenceNavigation){
  assert.deepEqual([...links.matchAll(/href="([^"]+)"/g)].map(match=>match[1]),
    ['/units','/custom-units','/vision-cards','/espers','/equipment','/cosmetics','/materia','/effects-guide','/rework-tracker']);
}


assert.doesNotMatch(roster,/href="\/new"/);
assert.match(roster,/roster-browser/);
const rosterHeader=roster.split('<div class="client-titlebar">')[1].split('<section class="listing">')[0];
assert.match(roster,/class="workshop-global-search"[\s\S]*action="\/search"/);
assert.doesNotMatch(rosterHeader,/action="\/search"|Party Builder/);
assert.match(roster,/class="roster-more-filters"><summary data-roster-filter-label>More filters/);
const jump=async q=>JSON.parse(await get('/search?view=results&q='+encodeURIComponent(q)));
const higanbanaSearch=(await jump('Higanbana')).items[0];
assert.match(higanbanaSearch.href,/^\/pages\/un-lw-p-strn-10#ability-shadow-art-higanbana$/);
assert.match(higanbanaSearch.detail,/Sterne[\s\S]*Subjob/);
for(const [q,kind] of [['Oath of the Lion','Ability'],['Prescience','Ability'],['Hidden Art: Shishi','Ability'],['Warrior of Light','Unit'],['Effects Guide','Page']]) {
  const found=(await jump(q)).items.find(item=>item.kind===kind);
  assert.ok(found,q+' search result');
  const [path,id]=found.href.split('#');
  if(id)assert.ok((await get(path)).includes('id="'+id+'"'),q+' fragment');
}

assert.match(roster,/Find a unit<input type="search" name="q"/);
assert.match(roster,/Name: Z–A/);
for(const path of ['/units','/custom-units']){
 const page=await get(path);
 const sort=page.match(/<select[^>]*name="sort"[^>]*>([\s\S]*?)<\/select>/)?.[1];
 assert.ok(sort,path+' sort menu');
 assert.deepEqual([...sort.matchAll(/<option[^>]*>(.*?)<\/option>/g)].map(row=>row[1]),[
   'Name: A–Z','Name: Z–A','Rarity: highest first','Rarity: lowest first','Cost: highest first','Cost: lowest first',
   'Element: game order','Relation: A–Z','Job group: game order','Main job: A–Z'
 ]);
}
const ascRoster=JSON.parse(await get('/units?view=results&sort=name-asc'));
for(const listing of ['/units','/custom-units']){
  const sorted=await get(listing+'?sort=cost-desc');
  assert.match(sorted,/<option value="cost-desc" selected>Cost: highest first/);
  for(const option of ['rarity-desc','rarity-asc','cost-asc','element','job'])assert.ok(sorted.includes('value="'+option+'"'));
}
for(const [direction,sign] of [['asc',1],['desc',-1]]){
  const html=JSON.parse(await get('/units?view=results&sort=cost-'+direction)).html;
  const costs=[...html.matchAll(/class="roster-cost">Cost (\d+)/g)].map(m=>Number(m[1]));
  assert.ok(costs.length>300&&costs.every((v,i)=>i===0||sign*(v-costs[i-1])>=0));
}
const descRoster=JSON.parse(await get('/units?view=results&sort=name-desc'));
const names=html=>[...html.matchAll(/<h3>(.*?)<\/h3>/g)].map(m=>m[1]);
assert.deepEqual(names(descRoster.html),names(ascRoster.html).reverse());
assert.match(JSON.parse(await get('/units?view=results&q=LiGhT!&jobGroup=Gloves')).summary,/ units? of /);
assert.match(await get('/units?rarity=UR'),/<details class="roster-more-filters" open><summary data-roster-filter-label>More filters \(1\)/);
assert.equal(JSON.parse(await get('/units?view=results&rarity=UR')).filterLabel,'More filters (1)');
const jumpAbility=JSON.parse(await get('/search?view=results&q=Sterne&kind=Ability'));
assert.ok(jumpAbility.items.length);
assert.ok(jumpAbility.items.every(x=>x.kind==='Ability'));
assert.match(await get('/search?q=Sterne&kind=Ability&page=2'),/Showing 41–.*Page 2 of /s);
assert.match(await get('/search?q=UNMATCHABLE'),/0 results/);
await get('/search?q=Oath+of+the+Lion',303);
assert.match(await get('/search?q=Oath+of+the+Lion&kind=Ability'),/Oath of the Lion/);

const returnRoster=JSON.parse(await get('/units?view=results&jobGroup=Gloves&q=Hope&sort=name-desc'));
const hopeMatch=returnRoster.html.match(/href="([^"]+fromRoster=[^"]+)"[^>]*>[\s\S]*?<h3>Hope<\/h3>/);
assert.ok(hopeMatch,'filtered roster carries a return path');
const hopeFromRoster=await get(hopeMatch[1]);
assert.match(hopeFromRoster,/href="\/units\?q=Hope&amp;jobGroup=Gloves&amp;sort=name-desc"/);
const forgedReturn=await get('/pages/un-ff13-p-hope?fromRoster='+encodeURIComponent('q=Hope&other=https://external.test&view=results'));
assert.match(forgedReturn,/href="\/units\?q=Hope"/);
assert.doesNotMatch(forgedReturn,/external\.test|fromRoster=/);
assert.match(await get('/units?q=nomatches'),/Try a shorter name or remove a filter/);
assert.match(await get('/search?q=Sterne&kind=Ability&page=3'),/Units \(\d+\)[\s\S]*Abilities \(\d+\)[\s\S]*>First<\/a>[\s\S]*>Previous<\/a>/);
assert.match(await get('/search?q=Sterne'),/aria-keyshortcuts="Alt\+\/"/);
const esperCatalog=await get('/espers');
assert.match(esperCatalog,/data-filter-value="Non-elemental"/);
assert.doesNotMatch(esperCatalog,/awakening stages/);
assert.match(esperCatalog,/<dt>HP<\/dt><dd>1172<\/dd>/);
assert.match(esperCatalog,/<details class="esper-more-filters gear-filters" open>/);
assert.match(esperCatalog,/<select name="sort" data-filter-default="spd">[\s\S]*?<option value="spd" selected>AGI<\/option>/);
assert.match(esperCatalog,/<select name="board">[\s\S]*?Man Eater/);
assert.match(esperCatalog,/<select name="evocation">[\s\S]*?Cleanses status ailments/);
const esperAgility=html=>[...html.matchAll(/<dt>AGI<\/dt><dd>(\d+)<\/dd>/g)].map(m=>Number(m[1]));
const defaultAgi=esperAgility(esperCatalog);
assert.equal(defaultAgi.length,81);
assert.deepEqual(defaultAgi,[...defaultAgi].sort((a,b)=>b-a));
const ascAgi=esperAgility(JSON.parse(await get('/espers?view=results&order=asc')).html);
assert.deepEqual(ascAgi,[...defaultAgi].reverse());
const nodeFilter=JSON.parse(await get('/espers?view=results&board=area+res&element=Light'));
assert.match(nodeFilter.html,/Madeen/);
assert.doesNotMatch(nodeFilter.html,/Megaflare/);
const cleanseFilter=JSON.parse(await get('/espers?view=results&evocation=cleanse'));
assert.match(cleanseFilter.html,/Chocobo&#39;s Healing/);
assert.doesNotMatch(cleanseFilter.html,/Chaos Wave/);
const spellAndBoard=JSON.parse(await get('/espers?view=results&board=area+res&evocation=remove&q=Chaos+Wave'));
assert.equal(spellAndBoard.summary,'1 Esper of 81');
const neutralEspers=JSON.parse(await get('/espers?view=results&element=Non-elemental'));
assert.match(neutralEspers.html,/element_icon_none\.webp[^>]*>Non-elemental/);
assert.match(await get('/espers'),/aria-label="Non-elemental"[^>]*><img src="\/art\/element_icon_none\.webp"/);

assert.equal(neutralEspers.summary,'4 Espers of 81');
assert.match(neutralEspers.html,/Bahamut/);
assert.doesNotMatch(neutralEspers.html,/Madeen/);
const esperStatsFilter=JSON.parse(await get('/espers?view=results&element=Light&stat=mag&min=131'));
assert.match(esperStatsFilter.html,/Madeen/);
const nineSCard=roster.split('href="/pages/un-nier-p-n9s"')[1]?.split('</a>')[0]
  ||[...roster.matchAll(/<a class="card has-art roster-tile"[^>]*>[\s\S]*?<\/a>/g)].find(([card])=>card.includes('<h3>9S</h3>'))?.[0];
assert.match(nineSCard,/roster-rarity[^>]*alt="UR"[\s\S]*roster-element[^>]*alt="Lightning"[\s\S]*roster-cost">Cost 80/);
assert.match(roster,/aria-label="Filter by element"/);
assert.match(roster,/data-filter-key="element" data-filter-value="Ice"/);
assert.match(roster,/aria-label="Filter by element"[\s\S]*aria-label="Filter by job group"/);
assert.match(roster,/data-filter-key="jobGroup" data-filter-value="Katana"/);
for(const group of ['Sword (Warrior)','Sword (Red Mage)','Sword (Knight)','Staff (Black Mage)','Staff (Devout)','Dagger','Ninja Blade','Greatsword','Fists','Mace','Book','Gloves'])
  assert.ok(roster.includes('data-filter-value="'+group+'"'),group);
const jobArea=roster.split('aria-label="Filter by job group"')[1].split('</nav>')[0];
const jobArt=[...new Set([...jobArea.matchAll(/src="(\/art\/job-group-[a-z]+\.webp)"/g)].map(match=>match[1]))];
assert.equal(jobArt.length,17);
for(const path of jobArt) {
  const asset=await worker.fetch(new Request('https://workshop.test'+path),{DB:db});
  assert.equal(asset.status,200,path);
  assert.equal(asset.headers.get('Content-Type'),'image/webp',path);
}
assert.match(jobArea,/aria-label="Dagger"[^>]*>[\s\S]*?job-group-dag\.webp/);
assert.match(jobArea,/aria-label="Ninja Blade"[^>]*>[\s\S]*?job-group-nin\.webp/);
assert.doesNotMatch(jobArea,/aria-label="Dagger \/ Ninja Blade"/);
const customGroupRoster=await get('/custom-units');
const rosterJobButtons=html=>[...html.split('aria-label="Filter by job group"')[1].split('</nav>')[0]
  .matchAll(/data-filter-key="jobGroup" data-filter-value="([^"]*)"/g)].map(match=>match[1]);
const fullGroups=rosterJobButtons(roster);
assert.match(roster,/<option value="job-group">Job group: game order<\/option>/);
for(const route of ['/units','/custom-units']){
  const grouped=JSON.parse(await get(route+'?view=results&sort=job-group'));
  assert.match(grouped.html,/data-sort-group="job"/,route);
  const cards=[...grouped.html.matchAll(/href="(\/pages\/[^?"]+)/g)].map(x=>x[1]);
  assert.equal(cards.length,new Set(cards).size,route+' has no duplicated units');
  const partial=JSON.parse(await get(route+'?view=results&sort=job-group&jobGroup=Spear'));
  assert.match(partial.html,/<h2><span class="job-group-icon" role="img" aria-label="Spear"/,route);
  assert.equal((partial.html.match(/data-sort-group="job"/g)||[]).length,1,route);
}
assert.match(await get('/pages/un-lw-p-strn-10?fromRoster=jobGroup%3DSpear%26sort%3Djob-group'),/href="\/custom-units\?jobGroup=Spear&amp;sort=job-group"/);
assert.deepEqual(rosterJobButtons(customGroupRoster),fullGroups);
assert.equal(fullGroups.length,18,'all 17 published game groups plus All');
assert.deepEqual(fullGroups.filter(group=>group.startsWith('Sword')),['Sword (Red Mage)','Sword (Warrior)','Sword (Knight)']);
assert.deepEqual(fullGroups.filter(group=>group.startsWith('Staff')),['Staff (Black Mage)','Staff (Devout)']);
const inactiveCustomGroup=JSON.parse(await get('/custom-units?view=results&jobGroup=Gloves'));
assert.equal(inactiveCustomGroup.summary.split(' ')[0],'0');
assert.match(inactiveCustomGroup.html,/No units match these filters/);

assert.match(JSON.parse(await get('/custom-units?view=results&jobGroup=Dagger')).html,/Joker/);
assert.match(JSON.parse(await get('/custom-units?view=results&jobGroup=Dagger%20%2F%20Ninja%20Blade')).html,/Joker/);

assert.doesNotMatch(roster,/class="job-group-label"|data-filter-value="(?:Boomerang|4-Point Shuriken|Blaster Edge|Vessel)"/);
assert.match(roster,/aria-label="All job groups"[^>]*>All<\/a>/);
const gloveRoster=JSON.parse(await get('/units?view=results&q=Hope&jobGroup=Gloves'));
assert.match(gloveRoster.html,/>Hope<\/h3>/);
const hopeHtml=(await get('/pages/un-ff13-p-hope')).split('class="unit-identity"')[1]?.split('class="client-columns"')[0]||'';
assert.match(hopeHtml,/Gloves/);
assert.doesNotMatch(hopeHtml,/Boomerang/);

assert.doesNotMatch(roster,/job-filter-menu|data-filter-value="Samurai"/);
assert.doesNotMatch(roster,/Name, job, or ID/);
const iceSamurai=JSON.parse(await get('/units?view=results&element=Ice&jobGroup=Katana'));
assert.match(iceSamurai.summary,/^\d+ units? of 325$/);
assert.ok(!iceSamurai.html.includes('dark_32.webp'));
const customRoster = await get('/custom-units');
assert.match(customRoster,/<h1>Custom Units Browser<\/h1>/);
assert.match(customRoster,/data-live-filters/);
assert.match(customRoster,/data-roster-results/);
const matchResult = JSON.parse(await get('/custom-units?view=results&q=Aileen'));
assert.equal(matchResult.summary,'1 unit of 46');
assert.match(matchResult.html,/un-lw-p-ailt/);
assert.doesNotMatch(matchResult.html,/un-lw-p-ailn/);
assert.doesNotMatch(matchResult.html,/<!doctype|roster-filters/);
assert.match(JSON.parse(await get('/units?view=results&q=impossible-search')).html,/No units match/);
assert.doesNotMatch(customRoster,/href="\/new"/);
assert.match(customRoster,/class="canvas roster-canvas wotv-roster client-frame roster-browser"/);
assert.match(customRoster,/<option value="MR">/);
assert.match(await get('/custom-units?rarity=MR'),/un-lw-p-abot/);
assert.doesNotMatch(customRoster,/<h3>Warrior of Light<\/h3><p>Warrior of Light/);
assert.match(await get("/new",403),/Owner access required/);
assert.match(customRoster,/un-lw-p-strn-10/);
assert.match(customRoster,/un-lw-p-mont-10/);
assert.match(customRoster,/High King of Ardra/);
assert.match(customRoster,/<h3 aria-label="Mont, Guardian of Ardra"><span class="roster-name">Mont<\/span><span class="roster-epithet">Guardian of Ardra<\/span><\/h3><p class="roster-job">High King of Ardra/);
assert.match(customRoster,/<span class="roster-name">Sterne<\/span><span class="roster-epithet">the Lion&#39;s Blade<\/span>/);
assert.match(roster,/<span class="roster-name">Helena<\/span><span class="roster-epithet">Black-Robed Witch<\/span>/);

assert.doesNotMatch(customRoster,/JB_[A-Z0-9_]+/);
const spearResults=JSON.parse(await get('/custom-units?view=results&q=Blade%20Sterne&jobGroup=Spear'));
assert.match(spearResults.html,/un-lw-p-strn-10/);
assert.doesNotMatch(spearResults.html,/un-lw-p-mont-10/);
const lightSpears=JSON.parse(await get('/custom-units?view=results&q=Blade%20Sterne&jobGroup=Spear&element=Light'));
assert.equal(lightSpears.summary,'1 unit of 46');
assert.match(lightSpears.html,/un-lw-p-strn-10/);
const notAGroup=JSON.parse(await get('/custom-units?view=results&jobGroup=Lion%27s%20Blade'));
assert.equal(notAGroup.summary,'46 units');
const profileLinks = html => [...html.matchAll(/href="(\/pages\/[^"]+)"/g)].map(match=>match[1]);
const testSlugs=['un-ff15-p-arnt','un-ff15-p-nctt','un-ff15-p-prmt','un-prs5-p-jokt','un-prs5-p-qunt','un-prs5-p-vltt','un-lw-p-ailt'];
const originalCustomSlugs=[...testSlugs,'un-lw-p-strn-10','un-lw-p-mont-10','un-ff15-p-glds','un-ff15-p-igns'];
const launchSlugs=["un-lw-p-abot","un-nier-p-adam","un-lw-p-bral","un-lw-p-cean","un-lw-p-drza","un-lw-p-dris","un-ff8-p-edea","un-lw-p-efng","un-lw-p-eran","un-lw-p-edrc","un-nier-p-eve","un-lw-p-fraz","un-lw-p-grth","un-lw-p-glar","un-lw-p-grso","un-lw-p-jetr","un-lw-p-gync","un-lw-p-jral","un-ffx2-p-lbln","un-vkpf-p-lzrd","un-lw-p-lvla","un-lw-p-lmid","un-lw-p-neaa","un-lw-p-lgza","un-lw-p-rzrn","un-ff7r-p-rude","un-lw-p-slva","un-lw-p-wlta","un-lw-p-igen","un-lw-p-zkal","un-lw-p-zard"];
const customSlugs=[...originalCustomSlugs,'un-lw-p-adld-01',...launchSlugs,'un-hk-p-horn','un-hk-p-lace','un-hk-p-kngt'];
const customCategoryHeadings=html=>[...html.matchAll(/<section class="roster-group"><h2>([^<]+) <small/g)].map(m=>m[1]);
assert.doesNotMatch(customRoster,/class="roster-group"/,'default custom browser is flat');
for(const customGroups of [await get('/custom-units?sort=relation'),JSON.parse(await get('/custom-units?sort=relation&view=results')).html]){
  const categoryHeadings=customCategoryHeadings(customGroups);
  assert.ok(categoryHeadings.length>5,'custom roster contains distinct categories');
  assert.deepEqual(categoryHeadings,[...categoryHeadings].sort((a,b)=>a.localeCompare(b,'en')),'custom categories are alphabetical');
}
const launchOnly=JSON.parse(await get('/custom-units?view=results&group=Server%20Launch%20Additions&sort=relation'));
const normalRelations=JSON.parse(await get('/units?view=results&q=Wing%20of%20Destiny&relation=Ariale'));
assert.match(normalRelations.html,/Relation: Ariale/);
const lionRelations=JSON.parse(await get('/custom-units?view=results&q=Lion%20Blade&relation=Leonis'));
assert.match(lionRelations.html,/un-lw-p-strn-10[\s\S]*Relation: Leonis/);
assert.equal((JSON.parse(await get('/api/v1/units/un-lw-p-ailt'))).relation,'FFBE');
assert.equal((JSON.parse(await get('/api/v1/units/un-lw-p-edrc'))).relation,'Yezagh');
for(const slug of ['un-lw-p-alia-03','un-lw-p-grsr-04','un-lw-p-jedn-04','un-lw-p-luca-02','un-lw-p-thla-03','un-lw-p-volk-01']){
  assert.equal(JSON.parse(await get('/api/v1/units/'+slug)).relation,'Ardra Fleet',slug);
}
assert.match(await get('/pages/un-lw-p-jedn-04'),/Relation: Ardra Fleet/);
assert.match(await get('/units?relation=Ardra+Fleet'),/Jayden[\s\S]*Rainbow Wanderer/);
assert.match(launchOnly.html,/<h2>Yezagh [^]*?<\/h2>[\s\S]*un-lw-p-edrc/);
const ffbeRelations=JSON.parse(await get('/custom-units?view=results&relation=FFBE'));
assert.match(ffbeRelations.html,/un-lw-p-ailt[\s\S]*Relation: FFBE/);
assert.match(launchOnly.html,/<h2>Hourne [^]*?<\/h2>[\s\S]*un-lw-p-adld-01/);
assert.match(launchOnly.html,/<h2>Valkyrie Profile [^]*?<\/h2>[\s\S]*un-vkpf-p-lzrd/);
assert.doesNotMatch(launchOnly.html,/<h2>Server Launch Additions<\/h2>/);
assert.match(await get('/pages/un-lw-p-ailt?fromRoster=relation%3DFFBE'),/href="\/custom-units\?relation=FFBE"/);
assert.deepEqual(profileLinks(launchOnly.html).map(h=>h.split('?')[0]).sort(),[...launchSlugs,'un-lw-p-adld-01'].map(slug=>'/pages/'+slug).sort());
assert.ok(profileLinks(roster).includes('/pages/un-lw-p-adld'),'Original Adelard remains in Unit Browser');
const originalSlugs=['un-prs5-p-jokr','un-prs5-p-quen','un-prs5-p-volt','un-ff1-p-wrol'];
assert.deepEqual(profileLinks(customRoster).sort(),customSlugs.map(slug=>'/pages/'+slug).sort());
for(const slug of originalSlugs) assert.ok(profileLinks(roster).includes('/pages/'+slug),slug+' in the regular roster');
for(const slug of customSlugs) assert.ok(!profileLinks(roster).includes('/pages/'+slug),slug+' not in the regular roster');
const customProfiles = [...originalCustomSlugs,...originalSlugs].map(slug=>'/pages/'+slug);
for (const path of customProfiles) {
  const page = await get(path);
  assert.match(page,/sterne-profile status-draft wotv-report client-frame/,path);
  assert.match(page,/<body class="workshop-shell workshop-client">/,path);
  assert.doesNotMatch(page,/Edit page/,path);
  assert.doesNotMatch(page.replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/g,''),/&lt;\/?(?:br|p|b|color)(?=\s|&gt;)/i,path+' has no stray localization tags');
  assert.match(page,/class="client-summary" role="region"/,path);
  assert.match(page,/class="client-inspector" role="region"/,path);
  assert.match(page,/class="canvas unit-canvas[^"]* custom-unit-dossier[^"]*"/,path);
  assert.match(page,/href="#unit-abilities">Abilities(?: &amp; Gear)?<\/a>/,path);
  assert.match(page,/aria-label="Unit (?:equipment and abilities|abilities)" id="unit-abilities"/,path);
  assert.doesNotMatch(page,/Lv\. 140<\/strong>/,path);

  const tabs = page.match(/<nav class="report-tabs"[^>]*data-report-tabs>(.*?)<\/nav>/)?.[1];
  assert.ok(tabs,path+' has report navigation');
  assert.doesNotMatch(page,/client-slot|client-equip"/,path);
  assert.equal([...page.matchAll(/href="#report-equipment"/g)].length,Number(page.includes('id="report-equipment"')),path+' has no duplicate equipment shortcut');
  const statPanel=page.split('class="client-base-stats">')[1].split('</section>')[0];
  assert.deepEqual([...statPanel.matchAll(/data-dossier-stat="([^"]+)"/g)].map(m=>m[1]),
    ['hp','spd','mp','dex','ap','luk','atk','mov','mag','jmp','def','hit','mnd','avd','uar','aar'],path);
  const ids = [...page.matchAll(/ id="(report-[^"]+)"/g)].map(match=>match[1]);
  assert.equal(new Set(ids).size,ids.length,path+' has unique report anchors');
  const viewKeys = [...page.matchAll(/data-report-view="([^"]+)"/g)].map(match=>match[1]);
  const links = [...tabs.matchAll(/href="#([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(viewKeys,links,path+' has one separate panel per report view');
  for (const anchor of links) assert.ok(ids.includes(anchor),path+' links to '+anchor);
  assert.doesNotMatch(tabs,/#report-unit-details|#report-advanced-statistics/,path);
  assert.equal([...page.matchAll(/data-stats-open/g)].length,Number(page.includes('id="report-advanced-statistics"')),path);
  if (page.includes('data-stats-open')) assert.match(page,/<dialog class="client-stats-dialog" id="unit-stats-dialog"[^>]*>[\s\S]*?id="report-advanced-statistics"[\s\S]*?<\/dialog>/,path);
  assert.doesNotMatch(page,/>Open report<|class="ability-report-trigger"/,path);
  const summary = page.split('class="client-summary"')[1].split('class="client-inspector"')[0];
  assert.match(summary,/<h2>Unit Info<\/h2>[\s\S]*?<h2>BASE STATS<\/h2>/,path);
  assert.doesNotMatch(page.split('class="client-inspector"')[1],/<h2>Unit Info<\/h2>/,path);
}
assert.match(await get('/pages/un-lw-p-strn-02'),/wotv-report[\s\S]*class="report-tabs"/);
assert.match(await get('/pages/un-lw-p-strn-10/edit',403),/Owner access required/);
assert.doesNotMatch(roster,/id="import-old"/);
const gateEnv={DB:{prepare() {throw Error('Unprivileged mutations must not reach D1');}},WORKSHOP_OWNER_EMAIL:'owner@example.test'};
for (const email of [undefined,'viewer@example.test']) {
  for (const path of ['/new','/pages/un-lw-p-strn-10/edit','/pages/un-lw-p-strn-10/delete','/import-buffs']) {
    const headers={origin:'https://workshop.test',...(email?{'oai-authenticated-user-email':email}:{})};
    const result=await worker.fetch(new Request('https://workshop.test'+path,{method:'POST',headers}),gateEnv);
    assert.equal(result.status,403,path);
  }
}
const ownerEditor=await worker.fetch(new Request('https://workshop.test/pages/un-lw-p-strn-10/edit',{
  headers:{'oai-authenticated-user-email':'owner@example.test'}
}),{DB:db,WORKSHOP_OWNER_EMAIL:'owner@example.test'});
assert.equal(ownerEditor.status,200);
assert.match(await ownerEditor.text(),/Save changes/);
const privateFixture={...db,prepare(query) {
  return {bind(){return this},async first(){return query.includes('FROM pages')?{
    slug:'un-lw-p-strn-10',title:'Sterne',kind:'unit',category:'UR · Light',details:'PRIVATE_NOTE_FIXTURE'
  }:null;}};
}};
for(const path of ['/pages/un-lw-p-strn-10','/api/v1/units/UN_LW_P_STRN_10']) {
  const response=await worker.fetch(new Request('https://workshop.test'+path),{DB:privateFixture});
  assert.equal(response.status,200,path);
  assert.doesNotMatch(await response.text(),/PRIVATE_NOTE_FIXTURE/,path);
}
for (const path of customProfiles) {
  const visible = (await get(path)).replace(/<details\b[^>]*>[\s\S]*?<\/details>/g,'').replace(/<[^>]*>/g,'');
  assert.doesNotMatch(visible,/\b(?:JB|SK|AF|UN|BUFF|SKE)_[A-Z0-9_]+\b/,path);
}
const profile = await get('/pages/un-lw-p-strn-10');
assert.match(profile,/class="unit-art large" src="\/art\/leonis_sterne_bust\.webp\?v=2"/);
const montDossier=await get("/pages/un-lw-p-mont-10");
assert.match(montDossier,/class="unit-art large" src="\/art\/leonis_mont_bust\.webp\?v=2"/);
assert.match(montDossier,/(?:pulls|draws)[^.!?]*?1 (?:panel|tile)/i);
assert.match(await get("/pages/un-nier-p-n2ta"),/(?:pulls|draws)[^.!?]*?1 (?:panel|tile)/i);
const identity=profile.split('class="unit-identity"')[1].split('class="client-columns"')[0];
assert.match(identity,/<h1><img class="unit-heading-rarity" src="\/art\/UR_32.webp" alt="UR" width="32" height="32"><span>Sterne, the Lion&#39;s Blade<\/span><\/h1>[\s\S]*Light[\s\S]*aria-label="Main job group"[\s\S]*Spear/);
assert.equal((profile.match(/src="\/art\/UR_32.webp"/g)||[]).length,1,'unit rarity displayed in the title only');
assert.match(profile,/<nav class="report-tabs"[^>]*><a href="#report-support-abilities">Supports<\/a><a href="#report-non-attack-abilities">Buffs<\/a><a href="#report-active-abilities">Active Abilities<\/a>/);
assert.equal((profile.match(/class="unit-element-icon"/g)||[]).length,1,'unit identification icon appears only in the heading');
assert.match(profile,/data-attack-job="Lion’s Blade"/);
const attackRow=(html,name)=>{
  const after=html.split('data-ability-report="'+name+'" aria-haspopup="dialog">'+name+'</button>')[1]||'';
  let depth=1;
  for(const tag of after.matchAll(/<details\b[^>]*>|<\/details>/g)){
    if(tag[0].startsWith('</'))depth--;else depth++;
    if(!depth)return after.slice(0,tag.index);
  }
  return after;
};
const zanshinMarkup=attackRow(profile,'Zanshin');
assert.match(zanshinMarkup,/tag-damage"[^>]*>DMG 165%[\s\S]*>5 uses[\s\S]*>MAG-based[\s\S]*>Pierce[\s\S]*>15 AP[\s\S]*<\/summary>[\s\S]*165% modifier[\s\S]*class="ability-tile-grid"/);
assert.doesNotMatch(zanshinMarkup,/Cost &amp; uses/);
assert.match(attackRow(profile,'Shadow Art: Higanbana'),/Cast 280[\s\S]*DMG 200%[\s\S]*20 AP/);
assert.match(profile,/tag-element"[^>]*>Non-elemental<\/span><button type="button" class="attack-row-name ability-name-button"[^>]*>Shadow Art: Higanbana/);
assert.match(profile,/tag-element"[^>]*><img[^>]*>Light<\/span><button type="button" class="attack-row-name ability-name-button"[^>]*>Zanshin/);
const suzuranSummary=attackRow(profile,'Shadow Art: Suzuran').split('</summary>')[0];
assert.match(suzuranSummary,/>3 uses[\s\S]*>24 TP/);
assert.doesNotMatch(suzuranSummary,/tag-damage|tag-element/);
assert.match(profile,/<a href="#report-non-attack-abilities">Buffs/);
assert.match(profile,/id="report-attack-abilities" aria-hidden="true"/);
assert.match(profile,/id="report-non-attack-abilities" tabindex="-1"/);
assert.doesNotMatch(profile.split('<main id="workshop-content">')[1],/href="\/(units|equipment|vision-cards)"/);
assert.doesNotMatch(profile,/Open Party Builder/);
const sectionBody = title => profile.split(new RegExp('<h2(?: class="report-tab-heading")?>'+title+'</h2>'))[1]?.split('</section>')[0] || '';
assert.match(sectionBody('Active Abilities'),/profile-ability limit-break[\s\S]*Forbidden Art: Kokushin/);
assert.doesNotMatch(profile,/<h2>Normal Attack<\/h2>/);
assert.match(sectionBody('BASE STATS'),/<dt[^>]*>ACC<\/dt><dd>22<\/dd>[\s\S]*<dt[^>]*>EVADE<\/dt><dd>0<\/dd>/);
assert.match(sectionBody('BASE STATS'),/Unit Attack Res[\s\S]*Area Attack Res/);
assert.doesNotMatch(sectionBody('BASE STATS'),/Additional base stats|Critical Hit Rate|Critical Dmg/);
assert.match(sectionBody('Advanced Statistics'),/Pick an equipment, Esper, or Vision Card slot[\s\S]*Additional base stats[\s\S]*<dt>Critical Hit Rate<\/dt><dd>0<\/dd>[\s\S]*Critical Dmg/);
assert.match(sectionBody('Buffs'),/Follow-up targeting[\s\S]*Initial cast/);
assert.doesNotMatch(profile,/href="#report-subjob-abilities"/);
assert.doesNotMatch(profile,/class="(?:section-note|source-note)"|<summary>Ability source/);
assert.doesNotMatch(profile,/No balance notes recorded/);
assert.doesNotMatch(sectionBody('Advanced Statistics'),/<dt>(?:All Debuff Res|Critical Damage|CRIT|CRIT EVADE|Bravery|Faith|Range|Cost)<\/dt>/);
const expandedStats=sectionBody('Advanced Statistics');
assert.match(expandedStats,/data-other-modifiers[\s\S]*AP Cost Reduction[\s\S]*20%/);
assert.match(expandedStats,/Reaction Block Rate<\/th><td>\+40<\/td><td>Master Ability/);
assert.match(expandedStats,/Physical Dmg Reduction[\s\S]*Magic Dmg Reduction/);
assert.doesNotMatch(expandedStats,/Reduction of Phys Dmg Taken/);
assert.match(expandedStats,/class="resistance-element-icon" src="\/art\/fire_32.webp"/);
assert.match(profile,/data-offense-modifiers[\s\S]*Attack Type Modifier[\s\S]*Elemental Ability Attack Modifier/);
assert.match(sectionBody('Buffs'),/Diamond, range 9, range height 9/);
assert.match(profile,/id="report-equipment"/);
assert.doesNotMatch(profile,/class="fang-panel signature-weapon-panel"/);
assert.match(sectionBody('Reaction Abilities'),/Prescience[\s\S]*15%[\s\S]*(?:Physical Evasion|Physical attacks|Physical Attack Evasion|evading all attacks)/i);
const sterneActive=sectionBody('Active Abilities'),sterneBuffs=sectionBody('Buffs');
assert.doesNotMatch(sterneBuffs,/Shadow Art: Suzuran/);
assert.match(profile,/class="hero profile-hero profile-hero-with-info"[\s\S]*?<h2>Unit Info<\/h2>[\s\S]*?<dt>Main Job<\/dt>/);
assert.equal(((sterneActive+sterneBuffs).replace(/<template data-full-ability-description>[\s\S]*?<\/template>/g,'').match(/class="ability-jobname">Subjob: /g)||[]).length,14);
assert.match(sterneActive,/class="attack-row-name ability-name-button"[^>]*>Shadow Art: Higanbana<\/button>[\s\S]*?<p class="ability-jobname">Subjob: Lion’s Blade<\/p>/);
assert.match(sterneActive,/<button type="button" class="attack-row-name ability-name-button"[^>]*>Shadow Art: Suzuran<\/button>[\s\S]*?<p class="ability-jobname">Subjob: Lion’s Blade<\/p>/);
assert.match(sterneActive,/Subjob: Magi Striker/);
assert.match(sterneActive,/Subjob: Conjoiner/);
for (const name of ['Hidden Art: Shishi','Hidden Art: Kurobara']) {
  assert.equal(profile.split('aria-haspopup="dialog">'+name+'</button></h3>').length-1,1,name);
}
assert.match(sectionBody('Buffs'),/<h3>(?:<button[^>]*>)?Hidden Art: Shishi(?:<\/button>)?<\/h3>[\s\S]*?an ally other than self[\s\S]*?Courage/);
assert.match(sectionBody('Buffs'),/<h3>(?:<button[^>]*>)?Hidden Art: Kurobara(?:<\/button>)?<\/h3>/);
assert.doesNotMatch(profile,/<h2>(?:Personal Buff|Buffs &amp; Other Abilities)<\/h2>/);
assert.match(profile,/<dt>Main Job<\/dt><dd>Lion’s Blade<\/dd>/);
assert.doesNotMatch(profile,/ability name unavailable/i);
assert.equal((profile.match(/>Forbidden Art: Kokushin</g) || []).length,1);
const mont = await get('/pages/un-lw-p-mont-10');
assert.match(mont,/High King of Ardra[\s\S]*Guardian of Ardra[\s\S]*Nullifies Doom(?: and|[\s\S]*?Nullifies) Poison[\s\S]*Unbound Stride[\s\S]*Bestows Float/);
assert.match(mont,/profile-ability limit-break[\s\S]*Leonis Will Never Fall!/);
assert.doesNotMatch(mont,/ability name unavailable/i);
const ignis = await get('/pages/un-ff15-p-igns');
assert.match(ignis,/<dt>Main Job<\/dt><dd>Prince&#39;s Advisor<\/dd>/);
for (const path of customProfiles) {
  const html = await get(path);
  assert.equal((html.match(/class="profile-ability limit-break client-ability-report(?: attack-detail-report attack-report-row)?"/g)||[]).length,1,path);
  assert.match(html,/<h3>Limit Break<\/h3>/,path);
  assert.doesNotMatch(html,/Unlocalized (?:support )?ability/i,path);
}
const montSection = name=>mont.split(new RegExp('<h2(?: class="report-tab-heading")?>'+name+'</h2>'))[1]?.split('</section>')[0] || '';
assert.match(montSection('Active Abilities'),/Realmscourge/);
const montCommands=montSection('Active Abilities')+montSection('Buffs');
for(const term of ['Subjob: High King of Ardra','Knight Night','Taking a Breath','Subjob: Martial Master','Subjob: Blade Knight']) assert.ok(montCommands.includes(term),term);
const standardUnit = await get('/pages/un-nier-p-n2tb');
assert.match(standardUnit,/Open in Unit Builder/);
assert.doesNotMatch(standardUnit,/href="#report-subjob-abilities"/);
assert.match(standardUnit,/<nav class="report-tabs"[^>]*><a href="#report-support-abilities">Supports<\/a>/);
assert.match(standardUnit,/<p class="ability-jobname">Subjob: [^<]+<\/p>/);
assert.match(standardUnit,/class="profile-ability limit-break client-ability-report(?: attack-detail-report attack-report-row)?"/);
assert.doesNotMatch(standardUnit,/Additional source ability records|data-equipped-id="AF_|Signature weapon equipped/);
assert.doesNotMatch(standardUnit,/Mechanical parameters &amp; effects/);
assert.doesNotMatch(profile,/data-penetration-report/);
assert.doesNotMatch(await get('/equipment?q=AF_LW_SWO_INIT'),/Apprentice&#39;s Sword/);
assert.match(await get('/equipment/AF_LW_SWO_INIT'),/Built-in fallback record/);
assert.match(await get('/vision-cards/VC_LW_SCAL'),/Linked abilities[\s\S]*Ruinja/);
assert.match(await get('/vision-cards/VC_LW_GLEM'),/<dd>UR<\/dd>[\s\S]*<td>658<\/td>/);
assert.match(await get('/equipment/DOES_NOT_EXIST',404),/Record not found/);
const vcScroll=await get('/vision-cards');
assert.match(vcScroll,/<details class="gear-filters" open><summary>Filters/);
assert.match(await get('/equipment'),/<details class="gear-filters" open><summary>Filters/);
assert.equal((vcScroll.match(/class="card workshop-item vc-catalog-tile"/g)||[]).length,334);
assert.doesNotMatch(vcScroll,/data-gear-page|Showing 1/);
assert.match(vcScroll,/vc-main-controls[\s\S]*?<select name="rarity">[\s\S]*?<option value="rarity" selected>/);
assert.ok(vcScroll.indexOf('id="vc-rarity-UR"')<vcScroll.indexOf('id="vc-rarity-MR"'));
const vcOrder=JSON.parse(await readFile(new URL('../worker/vc-release-order.json',import.meta.url),'utf8')).ranks;
const getVcOrder=html=>[...html.matchAll(/class="card workshop-item vc-catalog-tile" href="\/vision-cards\/([^"?]+)/g)].map(x=>vcOrder[x[1]]??Infinity);
for(const part of vcScroll.split('class="vc-rarity-section"').slice(1)){
  const order=getVcOrder(part);
  assert.deepEqual(order,[...order].sort((a,b)=>a-b));
}
const vcFiltered=JSON.parse(await get('/vision-cards?view=results&rarity=3'));
assert.match(vcFiltered.html,/id="vc-rarity-MR"/);
assert.doesNotMatch(vcFiltered.html,/id="vc-rarity-UR"/);
const vcRelease=JSON.parse(await get('/vision-cards?view=results&sort=release&order=asc'));
const releaseKnown=getVcOrder(vcRelease.html);
assert.equal(releaseKnown.filter(Number.isFinite).length,310);
assert.ok(releaseKnown[0]>releaseKnown[1]&&releaseKnown.at(-1)===Infinity);
assert.match(await get('/vision-cards?q=%3Cscript%3E'),/No matching records/);
const grantedCard=JSON.parse(await get('/vision-cards?view=results&scope=active&effect=Swing+Siesta'));
assert.equal(grantedCard.summary,'1 Vision Card of 334');
assert.match(grantedCard.html,/VC_LW_AMNR_01[\s\S]*Granted ability · Swing Siesta/);
const exact6Only=JSON.parse(await get('/equipment?view=results&upgrade=exact6&q=Maximillian'));
assert.match(exact6Only.summary,/^0 items/);
const exact6Found=JSON.parse(await get('/equipment?view=results&upgrade=exact6&q=Longsword'));
assert.match(exact6Found.html,/AF_LW_SWO_001_6[^<]*[\s\S]*?Longsword \+6/);
const equipmentAllLink=JSON.parse(await get('/equipment?view=results&q=Unfindable+Name&rarity=4'));
assert.match(equipmentAllLink.html,/href="\/equipment\?q=Unfindable\+Name&amp;rarity=4&amp;upgrade=all">Search all upgrades/);
assert.match(await get('/equipment'),/<option value="exact6">Exactly \+6<\/option>/);

const build = await get('/unit-builder?unit=un-lw-p-strn-10&gear1=AF_LW_SPE_STRN_10&esper=UN_LW_S_MDEN&card1=VC_LW_GLEM&card1-tier=2');
assert.match(build,/Party Builder/);
assert.equal((build.match(/class="team-member"/g)||[]).length,5);
assert.equal((build.match(/data-party-member="[45]"[^>]* hidden disabled/g)||[]).length,2);
assert.match(build,/Stats Details · Sterne/);
assert.match(build,/<td>1172<\/td><td>500<\/td>/);
assert.match(build,/Equipment stat winners/);
assert.match(build,/Lion’s Fang/);
assert.match(await get('/unit-builder?unit=un-lw-p-strn-10&gear1=bad'),/choose a matching record/);
const formation = JSON.parse(await get('/unit-builder?view=party-stats&unit=un-lw-p-strn-10&card1=VC_LW_LEOFAM&p2-unit=un-lw-p-mont-10&p2-card1=VC_FF01_DMAC&p3-unit=un-prs5-p-jokr&p3-card2=VC_LW_BELL&p3-sub-rank=elder')).html;
assert.match(formation,/<th scope="row">Area Attack Res<\/th><td>\+24<\/td><td>\+8<\/td><td>\+32<\/td>/);
assert.match(formation,/Duplicate · Unit 1/);
const inspect = JSON.parse(await get('/unit-builder?view=party-stats&unit=un-lw-p-strn-10&p2-unit=un-lw-p-mont-10&inspect=2')).html;
assert.match(inspect,/Stats Details · Mont/);
assert.match(build,/<h2>Stats Details · Sterne[^<]*<\/h2><nav class="stats-sheet-actions"[^>]*>[\s\S]*?href="#party-status-resistances"[\s\S]*?<\/nav>[\s\S]*?<h3 id="party-permanent-heading">/);
assert.match(build,/<h3 id="party-permanent-heading">Permanent Stats<\/h3>/);
assert.match(build,/class="stats-sheet-table"[^>]*>[\s\S]*Known total \(change\)[\s\S]*Basic[\s\S]*Equipment, Guild Statues, etc\.[\s\S]*Esper Effects[\s\S]*Party Abilities/);
assert.match(build,/data-stat-detail-row="brv" role="row"><th role="rowheader" scope="row">Bravery<\/th><td role="cell" class="stats-sheet-total"><span[^>]*>Known total<\/span>—<\/td>/);
assert.match(build,/data-stat-detail-row="dmax" role="row"><th role="rowheader" scope="row">Dmg Limit/);
assert.match(build,/data-stat-detail-row="stn" role="row"><th role="rowheader" scope="row">Stun Res/);
for (const key of ['cpo','cbl','csl','cmu','cpa','ccf','cch','cpe','cfr','csw','cst','stn','cdm','cda','cbe','cdo','cur','frz','insta']) {
  assert.ok(build.includes('data-stat-detail-row="'+key+'"'),key);
}
assert.match(build,/Job Lv\. Bonus[\s\S]*Job level bonuses/);
assert.match(build,/Affinity \/ Resonance[\s\S]*Esper resonance contributions/);

assert.match(build,/data-party-member-stats="1" aria-haspopup="dialog" hidden>Stats Details/);
assert.match(build,/<dialog class="client-stats-dialog party-stats-dialog"/);
assert.doesNotMatch(build,/class="party-report-members"/);
assert.match(build,/<details class="party-evidence" id="party-report-sources"><summary>Sources and calculation notes<\/summary>[\s\S]*href="#party-raw-stats"/);
assert.ok(build.indexOf('id="party-permanent-heading"')<build.indexOf('id="party-raw-stats"'));
const permanentReport=build.slice(build.indexOf('id="party-permanent-heading"'),build.indexOf('id="party-raw-stats"'));
for(const key of ['hp','api','eda','cst','dmax']) {
  assert.equal((permanentReport.match(new RegExp('data-stat-detail-row="'+key+'"','g'))||[]).length,1,key+' is represented once');
}
assert.doesNotMatch(permanentReport,/party-permanent-grid|stats-sheet-scroll|Core stat sources by effect/);
assert.match(permanentReport,/class="party-res-track" viewBox="0 0 (?:100|150) 8"/);
assert.match(permanentReport,/<rect class="party-res-fill" x="0" y="0" width="[1-9][0-9.]*"/);
assert.match(permanentReport,/party-res-meter is-negative[^>]*>[\s\S]*?<rect class="party-res-fill" x="[1-9][0-9.]*" y="0" width="[1-9][0-9.]*"/);
assert.match(permanentReport,/party-res-meter is-penetration/);
assert.doesNotMatch(permanentReport,/class="party-res-fill" style=/);
assert.match(permanentReport,/class="stats-row-sources"/,'row-level provenance stays available');
for(const label of ['Equippable items:','Attack Type Modifier','Elemental Ability Attack Modifier','Debuff Reduction Rate','Phys Dmg Taken Up','Magic Dmg Taken Up'])assert.ok(permanentReport.includes(label),label);
assert.match(permanentReport,/data-stat-detail-row="cost".*?>100<\/td>/);
assert.match(build,/type="radio" name="mode" value="4" checked><span[^>]*>Guild War \/ Arena/);
assert.match(build,/type="radio" name="mode" value="1"><span[^>]*>Quest/);
assert.doesNotMatch(build,/<select name="(?:inspect|mode)"/);
assert.match(build,/type="hidden" name="inspect" value="1"/);
assert.doesNotMatch(build,/<legend>Inspect<\/legend>/);
assert.match(await get('/unit-builder?mode=1'),/name="mode" value="1" checked/);
assert.match(await get('/unit-builder?mode=3'),/name="mode" value="3" checked/);
assert.match(build,/name="mode" value="2"><span[^>]*>Arena/);
assert.match(build,/name="mode" value="3"><span[^>]*>Guild War/);
assert.match(build,/Guild War \/ Arena comparison/);
assert.equal((build.match(/id="party-permanent-stats"/g)||[]).length,1);
assert.match(build,/id="guild-party-permanent-stats"/);

assert.match(build,/class="party-json-actions"[\s\S]*?data-party-import[\s\S]*?data-party-export/);
assert.match(build,/data-party-import-paste-toggle[^>]*>Paste JSON<\/button>/);
assert.match(build,/<textarea id="party-json-paste"[^>]*maxlength="32768"/);
assert.match(build,/Unverified layers · [0-9]+/);


assert.match(inspect,/class="party-report-context">Unit 2 · Arena/);
assert.doesNotMatch(inspect,/Populated party members/);
assert.match(inspect,/aria-label="Jump to a stat report section"[\s\S]*href="#party-raw-stats"/);
assert.match(inspect,/Sub VC \(not added\)/);
assert.match(inspect,/0 = recorded zero/);
assert.match(inspect,/Choose equipment above to see its stat contribution/);
assert.match(inspect,/Equip a main or sub Vision Card on any party member/);
assert.match(build,/strongest-gear preview, not the dossier/);
assert.match(build,/Equipment sources · \d+ stats/);
assert.match(build,/Other sources \(not added\)/);
assert.match(build,/Personal bestowed effects[\s\S]*not to the whole party/);
assert.match(formation,/id="party-effect-sources"[\s\S]*Counted effects · \d+/);
assert.match(formation,/Duplicate; another copy counts · \d+/);
const duplicateChain=JSON.parse(await get('/unit-builder?view=party-stats&mode=2&unit=un-lw-p-strn-10&card1=VC_FF01_DMAC&p2-unit=un-lw-p-mont-10&p2-card1=VC_LW_BLMN&p3-unit=un-prs5-p-jokr&p3-card1=VC_LW_LEOFAM')).html;
const defeatedAreaCopies=[...duplicateChain.matchAll(/<th scope="row">Area Attack Res<\/th><td>Main VC<\/td><td>Unit [12] · [^<]+<\/td><td>\+\d+<\/td><td>(Duplicate · Unit \d · [^<]+)<\/td>/g)];
assert.equal(defeatedAreaCopies.length,2);
assert.ok(defeatedAreaCopies.every(match=>match[1].startsWith('Duplicate · Unit 3 · ')));

assert.match(formation,/What this preview does not calculate/);
assert.match(await get('/unit-builder?style=calc'),/No unit selected[\s\S]*Choose a character in any party slot/);
assert.match(await get('/unit-builder?unit=un-lw-p-strn-10&gear1=not-an-item'),/Build choices to check/);

assert.match(await get('/api/v1/manifest'),/"openapi"/);
for(const [path,active] of [['/pages/un-lw-p-strn-10','/custom-units'],['/pages/un-lw-p-mont-10','/custom-units'],['/pages/un-lw-p-ailt','/custom-units'],['/pages/un-lw-p-adld-01','/custom-units'],['/pages/un-lw-p-abot','/custom-units'],['/equipment','/equipment'],['/effects-guide','/effects-guide'],['/party-formation','/party-formation'],['/unit-builder?style=calc','/party-formation']]) {
  const sidebar=sidebarOf(await get(path));
  assert.ok(sidebar.includes('href="'+active+'" aria-current="page"'),path);
}


async function mcp(name,args,email,exportRevision=3) {
  const request = new Request('https://workshop.test/mcp',{method:'POST',
    headers:email ? {'oai-authenticated-user-email':email} : {},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
  const DB = {...db,async batch() {
    return [{results:[{revision:exportRevision}]},{results:[{slug:'seed',details:'note'},{slug:'next'}]}];
  }};
  const response = await worker.fetch(request,{DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'});
  assert.equal(response.status,200);
  return (await response.json()).result;
}
const owner = 'owner@example.test';
assert.equal((await mcp('workshop_balance_notes',{slug:'seed'},'viewer@example.test')).isError,true);
assert.equal((await mcp('workshop_export_overlays',{section:'pages'},'viewer@example.test')).isError,true);
const first = await mcp('workshop_export_overlays',{section:'pages'},owner);
assert.deepEqual(first.structuredContent.items,[{slug:'seed',details:'note'}]);
assert.equal(first.structuredContent.nextOffset,1);
const stale = await mcp('workshop_export_overlays',{section:'pages',revision:3,offset:1},owner,4);
assert.equal(stale.isError,true);
console.log('Workshop routes, builder tiers, and private MCP export checks passed.');

const montReadable = await get('/pages/un-lw-p-mont-10');
assert.match(montReadable,/<h3>(?:<button[^>]*>)?Master Ability(?:<\/button>)?<\/h3>[\s\S]*?For Wind allies[\s\S]*?Wind Attack by 15/);
assert.match(montReadable,/<h3>(?:<button[^>]*>)?Master Ability(?:<\/button>)?<\/h3>[\s\S]*?The caster[\s\S]*?Area Attack Res Piercing Rate by 20/);
const jokerReadable = await get('/pages/un-prs5-p-jokr');
assert.match(jokerReadable,/class="ability-description-label">Dream Enhancement<\/h4>[\s\S]*?Max HP by 15%/);
assert.doesNotMatch(jokerReadable,/<dt>Upgraded abilities<\/dt>/);
assert.match(await get('/pages/un-prs5-p-jokt'),/<dt>Upgraded abilities<\/dt><dd>Eigaon and Full Power! Enhanced<\/dd>/);

assert.match(mont,/class="ability-description-label">Dream Enhancement<\/h4>[\s\S]*?magic damage taken by 27%/);
assert.match(mont,/<dt>Upgraded abilities<\/dt><dd>Guardian of Ardra<\/dd>/);
assert.match(profile,/class="ability-description-label">Dream Enhancement<\/h4>[\s\S]*?Magic Dmg Reduction Piercing Rate by 20/);
assert.match(sectionBody('Buffs'),/class="ability-description"[\s\S]*?<h4>Initial cast<\/h4>/);
for (const path of customProfiles) {
  const html = await get(path);
  assert.match(html,/<(?:dt|h4 class="ability-description-label")>Dream Enhancement<\/(?:dt|h4)>/,path);
  assert.doesNotMatch(html,/<dt>Transcendence/,path);
}

const api = async (path,status=200) => JSON.parse(await get('/api/v1'+path,status));
async function post(path,body,status=200) {
  const response=await worker.fetch(new Request('https://workshop.test'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),{DB:db});
  assert.equal(response.status,status,path);
  return response.json();
}
const manifest=await api('/manifest');
assert.equal(manifest.info.version,'1.1.0');
assert.ok(manifest.paths['/api/v1/party-preview'].post.requestBody);
assert.deepEqual((await post('/mcp',{jsonrpc:'2.0',id:1,method:'server/discover'})).result.supportedVersions,['2026-07-28']);
const listed=(await post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/list'})).result.tools;
for (const name of ['workshop_read','workshop_get_records','workshop_preview_party','workshop_search']) {
  assert.ok(listed.some(tool=>tool.name===name),name);
}
assert.ok(!listed.some(tool=>['workshop_balance_notes','workshop_export_overlays'].includes(tool.name)));
const call = async (name,args) => (await post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})).result;
const search=await call('workshop_search',{kind:'equipment',q:"lion's fang",limit:2});
assert.equal(search.structuredContent.items[0].id,'AF_LW_SPE_STRN_10');
assert.equal((await call('workshop_search',{q:'madeen',kind:'espers'})).structuredContent.items[0].id,'UN_LW_S_MDEN');
assert.equal((await call('workshop_search',{q:'  '})).isError,true);
const bundleRecords=await call('workshop_get_records',{records:[
  {resource:'unit-kit',id:'un-lw-p-strn-10'},{resource:'unit-stats',id:'UN_LW_P_STRN_10'},
  {resource:'espers',id:'UN_LW_S_MDEN'},{resource:'vision-cards',id:'VC_LW_LEOFAM'},
  {resource:'jobs',id:'JB_LW_STRN_10'},{resource:'equipment',id:'missing'}]});
const [kit,stats,esper,vc,job,missing] = bundleRecords.structuredContent.items;
assert.ok(kit.record.abilities.some(a=>a.sourceId==='SK_LB_LW_STRN_10'&&a.id==='SK_LB_LW_STRN_10_B'));
assert.equal(stats.record.raw.dmax,9999);
const ailments=stats.record.groups.find(group=>group.label==='Status Ailment Resistance').stats;
assert.equal(ailments.find(row=>row.name==='Blind').value,50);
assert.equal(ailments.find(row=>row.name==='Immobilize').value,10);
assert.equal(ailments.find(row=>row.name==='Doom').value,null);
assert.match(profile,/<dt>Immobilize<\/dt><dd>\(\+10%\)/);
assert.match(jokerReadable,/<dt>Frostbite<\/dt><dd>\(\+50%\)/);
assert.equal(esper.record.variants.at(-1).stats.hp,1172);
assert.ok(Object.keys(vc.record.ruleData.eligibility).length>0);
assert.equal(job.record.name,'Lion’s Blade');
assert.equal(missing.status,404);
assert.equal((await api('/loadout-rules')).subEffects.denominator,1000);
assert.equal((await api('/espers')).total,81);
assert.match(await get('/espers/UN_LW_S_MDEN'),/Max-level stats[\s\S]*1172/);
assert.match(profile,/Other Combat Stats[\s\S]*Dmg Limit<\/dt><dd>9999/);
assert.match(profile,/Raw archive stat inputs/);
const pArgs={members:[
  {unit:'un-lw-p-strn-10',gear1:'AF_LW_SPE_STRN_10',esper:'UN_LW_S_MDEN',card1:'VC_LW_LEOFAM'},
  {unit:'un-lw-p-mont-10',card1:'VC_FF01_DMAC'},
  {unit:'un-prs5-p-jokr',card2:'VC_LW_BELL',subRank:'elder'}
],mode:'arena',inspect:1};
const calculated=(await call('workshop_preview_party',pArgs)).structuredContent;
assert.equal(calculated.inspectedUnit.id,'UN_LW_P_STRN_10');
assert.deepEqual(calculated.partyBonuses.find(row=>row.name==='Area Attack Res'),{type:311,calculation:1,name:'Area Attack Res',main:24,sub:8,total:32});
assert.ok(calculated.effects.some(row=>row.note?.startsWith('Duplicate')));
assert.equal(calculated.rawStats.find(row=>row.name==='HP').esper,1172);
assert.deepEqual(await post('/api/v1/party-preview',pArgs),calculated);
const pvp=await post('/api/v1/party-preview',{...pArgs,mode:'pvp'});
const guildOnly=await post('/api/v1/party-preview',{...pArgs,mode:'guild'});
assert.equal(pvp.mode,4);
assert.deepEqual(pvp.modeBreakdown.arena.partyBonuses,calculated.partyBonuses);
assert.deepEqual(pvp.modeBreakdown.guildWar.partyBonuses,guildOnly.partyBonuses);

assert.match(await get(calculated.builderPath),/Stats Details · Sterne/);
assert.equal((await call('workshop_preview_party',{members:[null,{unit:'UN_LW_P_MONT_10'}],inspect:2})).structuredContent.inspectedSlot,2);
assert.equal((await call('workshop_preview_party',{members:[{unit:'UN_LW_P_STRN_10',gear1:'invalid'}]})).isError,true);
assert.equal((await call('workshop_preview_party',{members:[{unit:'UN_LW_P_STRN_10',gear1:'invalid'}],inspect:0})).isError,true);
assert.equal((await post('/api/v1/records',{records:[{resource:'effects',id:'missing'}]})).items[0].status,404);
console.log('Versioned API, structured model tools, stats sources, and live-builder parity checks passed.');

const statsPage='/pages/un-lw-p-strn-10';
assert.match(profile,/data-stat-slot="gear1" data-equipped-id="AF_LW_SPE_STRN_10"/);
assert.match(profile,/data-stat-slot="gear3"[^>]+aria-label="TMR: empty"/);
assert.match(profile,/Signature weapon equipped: <strong>Lion’s Fang/);
assert.match(profile,/Light Attack<\/th><td>\+30<\/td><td>Lion’s Fang · Unit only/);
assert.match(profile,/Removes Haste on hit/);
assert.match(mont,/Signature weapon equipped: <strong>Blade of the Guardian of Ardra/);
const zackStart=JSON.parse(await get('/pages/un-ff7r-p-zack?statsView=report'));
assert.equal(zackStart.slots[0].id,null);
const zackEquip=JSON.parse(await get('/pages/un-ff7r-p-zack?statsView=report&stat-gear1=AF_FF7R_BSW_000_5'));
assert.equal(zackEquip.slots[0].id,'AF_FF7R_BSW_000_5');
assert.equal(zackEquip.slots[0].defaultSignature,false);
const statsLab=async params=>JSON.parse(await get(statsPage+'?'+new URLSearchParams({statsView:'report',...params})));
const baseLab=await statsLab({});
assert.equal(baseLab.report.rawStats.find(r=>r.name==='MAG').equipment,215);
assert.ok(baseLab.report.otherModifiers.some(row=>row.type===316&&row.display==='20%'&&row.scope==='Always on'));
assert.ok(baseLab.report.otherModifiers.some(row=>row.type===350&&row.value===40&&row.scope==='Always on'));
assert.ok(baseLab.report.otherModifiers.some(row=>row.type===48&&row.value===30&&row.source.includes('Lion’s Fang')));
assert.ok((await statsLab({'stat-gear1':''})).report.otherModifiers.every(row=>!row.source.includes('Lion’s Fang')));
assert.match(baseLab.offenseHtml,/Light[\s\S]*\+30[\s\S]*Lion’s Fang/);
assert.match(baseLab.offenseHtml,/Other Offensive Modifiers/);
assert.ok(baseLab.report.otherModifiers.some(row=>row.type===48&&row.value===15&&row.scope==='Always on'&&row.source==='Master Ability · Light allies'));
assert.match(attackRow(profile,'Shadow Art: Higanbana'),/Fewer targets/);
const fangPage=await get('/pages/un-ff13-p-fang');
assert.match(fangPage,/tag-piercing"[^>]*>Piercing/);
const cecilPage=await get('/pages/un-ff4-p-cecl');
assert.match(cecilPage,/tag-hp"[^>]*>HP cost 25/);
assert.match(attackRow(profile,'Forbidden Art: Kokushin'),/tag-guaranteed"[^>]*>Guaranteed Hit/);

assert.equal(baseLab.report.rawStats.find(r=>r.name==='MAG').subtotal,443);
assert.equal((await statsLab({'stat-gear1':''})).slots[0].id,null);
const arsenal=JSON.parse(await get(statsPage+'?statsView=choices&slot=gear3')).items;
assert.ok(arsenal.some(row=>row.id==='AF_ACC_LW_ZIZA_1'));
assert.ok(!arsenal.some(row=>row.id==='AF_LW_SPE_STRN_10'));
assert.equal((await statsLab({'stat-gear3':'AF_LW_SPE_STRN_10'})).slots[2].id,null);
const boardCatalog=await api('/esper-board/UN_LW_S_MDEN');
assert.equal(boardCatalog.nodes.length,41);
assert.equal(boardCatalog.budgets.at(-1).sp,852);
assert.deepEqual(boardCatalog.edges[0],[0,1]);
const boardLab=await statsLab({'stat-esper':'UN_LW_S_MDEN','stat-board':'1,2'});
assert.equal(boardLab.report.esperBoard.remaining,832);
assert.equal(boardLab.report.esperBoard.totals.find(row=>row.name==='Accuracy Rate').value,3);
assert.equal((await statsLab({'stat-esper':'UN_LW_S_MDEN','stat-board':'20'})).report.esperBoard.valid,false);
assert.equal((await statsLab({'stat-esper':'UN_LW_S_MDEN','stat-board':'1,20','stat-awake':'2'})).report.esperBoard.valid,false);
assert.equal((await statsLab({'stat-esper':'UN_LW_S_MDEN','stat-board':boardCatalog.nodes.map(row=>row.id).join(',')})).report.esperBoard.valid,false);
const trustLab=await statsLab({'stat-gear3':'AF_ACC_LW_ZIZA_1','stat-stones':'IT_AW_MT_I_UR_HP,IT_AW_MT_F_UR_HP,IT_AW_MT_W_UR_HP',
  'stat-perks':'SK_TM_HP_UR,,SK_TM_HP_UR'});
assert.equal(trustLab.slots[2].id,'AF_ACC_LW_ZIZA_1');
assert.deepEqual(trustLab.report.truststones.sets[0].effects,[['HP','percent',5],['ALL_ELEMENTS_RES','resistance',5]]);
assert.equal(trustLab.report.truststones.perks.filter(row=>row.counted).length,1);
assert.match(trustLab.html,/data-stat-editor="materia"/);
assert.equal((await statsLab({'stat-stones':'IT_AW_MT_I_UR_HP'})).report.truststones.sets.length,0);
assert.equal((await api('/unit-stats/un-lw-p-strn-10')).signatureWeapon.id,'AF_LW_SPE_STRN_10');
const growthBase=await post('/api/v1/party-preview',{members:[{unit:'UN_LW_P_STRN_10',reincarnation:'off'}]});
const growthMax=await post('/api/v1/party-preview',{members:[{unit:'UN_LW_P_STRN_10',reincarnation:'max'}]});
const growthExact=await post('/api/v1/party-preview',{members:[{unit:'UN_LW_P_STRN_10',reincarnation:'hp:4500,avd:10,mag:360'}]});
const growthStat=(report,key)=>report.permanent.stats.find(stat=>stat.key===key)?.value||0;
assert.equal(growthStat(growthMax,'hp')-growthStat(growthBase,'hp'),4500);
assert.equal(growthStat(growthExact,'mag')-growthStat(growthBase,'mag'),360);
assert.equal(growthStat(growthExact,'avd')-growthStat(growthBase,'avd'),10);
assert.equal(growthStat(growthMax,'avd')-growthStat(growthBase,'avd'),11);
assert.equal(growthStat(growthMax,'spd'),growthStat(growthBase,'spd'));
await post('/api/v1/party-preview',{members:[{unit:'UN_LW_P_STRN_10',reincarnation:'avd:12'}]},400);

console.log('Unit loadout, exclusive weapon, Truststone set/duplicate, and Esper board SP path checks passed.');
const updatedIgnis=await api('/unit-stats/un-ff15-p-igns');
assert.deepEqual([updatedIgnis.raw.hp,updatedIgnis.raw.atk,updatedIgnis.raw.spd,updatedIgnis.raw.luk],[1489,222,35,103]);
const updatedPrompto=await api('/unit-stats/un-ff15-p-prmt');
assert.equal(updatedPrompto.raw.dex,121);
const promptoDossier=await get('/pages/un-ff15-p-prmt');
assert.match(promptoDossier,/Customized Scope\+[\s\S]*Acquired AP by 50%[\s\S]*Unit Attack Res Piercing Rate by 40/);
assert.match(ignis,/Advisor[\s\S]*Evasion Rate by 25[\s\S]*Unit Attack Res Piercing Rate by 40/);
const araneaDossier=await get('/pages/un-ff15-p-arnt');
assert.match(araneaDossier,/Dream Enhancement<\/h4>[^\n]*?reduces physical damage taken by 15%[^\n]*?reduces magic damage taken by 15%/);
assert.equal((await api('/abilities/SK_FF15_IGNS_S_3')).data.hit,100);
assert.deepEqual((await api('/abilities/SK_FF15_GLDS_S_1')).effectIds.target,['BUFF_FF15_GLDS_S_1_AR']);
assert.ok(!(await api('/abilities/SK_LB_FF15_NCTT_B')).effectIds.self.some(id=>id.includes('_RR')));
for(const [slug,hp] of [['un-prs5-p-jokr',1151],['un-prs5-p-jokt',1387],['un-prs5-p-qunt',2458],['un-prs5-p-vltt',1327],['un-lw-p-ailt',1890],['un-ff1-p-wrol',2179]]) {
  assert.equal((await api('/unit-stats/'+slug)).raw.hp,hp,slug);
}
assert.equal((await api('/revision')).snapshot.exportDate,'2026-12-06');
assert.equal((await api('/abilities/SK_LW_STRN_10_S_2_R')).data.range_l,9);
assert.ok(!(await api('/abilities/SK_LW_STRN_10_S_4_KO')).effectIds.target.includes('BUFF_LW_STRN_10_S_4_KO_CT'));
console.log('December 6 archive: updated unit stats, distinct TEST records, and patched ability links verified.');
const namedWeapons={
  'un-lw-p-mont-10':'AF_LW_BSW_MONT_10','un-lw-p-strn-10':'AF_LW_SPE_STRN_10',
  'un-ff15-p-arnt':'AF_FF15T_SPE_000_5','un-ff15-p-nctt':'AF_FF15T_SWO_000_5','un-ff15-p-prmt':'AF_FF15T_GUN_000_5'
};
for (const path of customProfiles) {
  const slug=path.split('/').at(-1);
  const html=await get(path);
  assert.doesNotMatch(html,/Abilities &amp; Stats|<dt>Effects<\/dt>|No balance notes recorded/,slug);
  assert.match(html,/<h2 class="report-tab-heading">Active Abilities/,slug);
  const result=await api('/unit-stats/'+slug);
  assert.equal(result.signatureWeapon?.id??null,namedWeapons[slug]??null,slug);
  assert.equal((html.match(/class="fang-panel signature-weapon-panel"/g)||[]).length,0,slug);
}
const descriptionRow=/<div class="ability-description"><h4 class="ability-description-label">Ability description<\/h4><div class="ability-description-copy ability-description-joined">/;
for (const path of customProfiles) {
  assert.match(await get(path),descriptionRow,path+' uses the shared ability description row');
}
assert.match(standardUnit,descriptionRow);
assert.match(standardUnit,/ability-description-joined[\s\S]*?\d+% modifier/i);
const dreamLines=profile.split('class="ability-description-label">Dream Enhancement</h4>')[1].split('</p>')[0];
assert.match(dreamLines,/Piercing Rate by 20[\s\S]*Unit Attack Res by 20[\s\S]*wider-area attacks by 20%/);
assert.doesNotMatch(profile,/mastery-effect-grid|data-full-ability-description/);
assert.doesNotMatch(profile,/<dt>Reincarnation passive<\/dt>/);
assert.match(profile,/<h3>(?:<button[^>]*>)?Master Ability(?:<\/button>)?<\/h3>[\s\S]*?class="ability-description"[\s\S]*?For Light allies[\s\S]*?Light Attack by 15/);
const zanshinEffects=attackRow(profile,'Zanshin');
assert.match(zanshinEffects,/Before damage[\s\S]*Removes Reraise[\s\S]*On hit[\s\S]*165% modifier[\s\S]*Absorbs 20% of damage dealt/i);
assert.doesNotMatch(profile,/Full ability description/);
const oath=profile.split('id="ability-oath-of-the-lion-s-blade"')[1].split('<div class="profile-ability')[0];
assert.match(oath,/MAG by 24%[\s\S]*On hit[\s\S]*by 30 for 4 turns[\s\S]*When an ally is KO’d[\s\S]*CT by 25/);
for(const slug of ['un-lw-p-ailn','un-lw-p-ailt','un-lw-p-edrc','un-ff7r-p-rude','un-lw-p-ramd']){
  const page=await get('/pages/'+slug);
  assert.match(page,/Pierce (?:ATK|Attack)(?: \+15| by 15| \(\+15\))/,slug);
}
for(const slug of ['un-lw-p-ailn','un-lw-p-ailt']){
  const page=await get('/pages/'+slug);
  assert.match(page,/ATK \(\+24%\)[\s\S]{0,800}Critical Hit Rate \(\+25\)/,slug);
  assert.match(page,/6% rate(?:,| ·| at) 2–5 panels/);
  assert.match(page,/restores 70% of max HP \(once\)/i);
}
const musoEffects=attackRow(profile,'Western Art: Musō');
assert.match(musoEffects,/200% modifier/);
assert.match(musoEffects,/Slow/);
assert.doesNotMatch(profile,/on hiton hit|when taking damagewhen taking damage/);
assert.doesNotMatch(profile,/>Spell Booster<\/button>|not on Sterne’s archived board/i,'Proposed passive not yet learned in archived kit');
assert.match(profile,/<h3><button[^>]*>Speed Booster<\/button><\/h3>[\s\S]*?class="ability-description"/);
assert.doesNotMatch(profile,/class="ability-effect-report"|class="ability-notes"|<dt>Before damage|<dt>On KO|<h4>Effects|5%: min 5%/);
assert.doesNotMatch(standardUnit,/class="ability-effect-report"|class="ability-notes"|<h4>Effects/);
console.log('Custom dossiers: fewer duplicate labels; signature weapon data remains available outside the dossier.');

const {runInNewContext}=await import('node:vm');
const planEsperPath=runInNewContext(await readFile(new URL('../worker/esper-path.js',import.meta.url),'utf8')+'\nplanEsperPath');
const expectedPath=[1,9,10,22,21];
const route=planEsperPath(boardCatalog,new Set(),3,21);
assert.deepEqual([...route.added],expectedPath,'clicking the end node adds every prerequisite');
assert.equal(route.cost,200);
assert.equal(planEsperPath(boardCatalog,new Set([1,9]),3,21).cost,160,'already unlocked nodes do not cost SP again');
assert.equal(planEsperPath(boardCatalog,new Set(),1,21).available,false,'do not buy part of an over-budget path');
assert.equal(planEsperPath(boardCatalog,new Set(),2,38).available,false,'do not buy an awakening-locked path');
assert.equal((await statsLab({'stat-esper':'UN_LW_S_MDEN','stat-board':route.added.join(',')})).report.esperBoard.spent,200);
assert.deepEqual(boardCatalog.nodes.slice(0,6).map(n=>n.position),[[1,-1],[1,0],[0,1],[-1,1],[-1,0],[0,-1]]);
assert.equal(boardCatalog.nodes.find(n=>n.id===38).label,'Evocation Magic Lv. 20');
assert.ok(boardCatalog.nodes.every(n=>!/^Effect \d+/.test(n.label)));
const esperIds=[...esperCatalog.matchAll(/class="card workshop-item esper-catalog-card" href="\/espers\/([^"]+)"/g)].map(m=>m[1]);
assert.equal(esperIds.length,81);
assert.equal((esperCatalog.match(/class="esper-evocation-preview"/g)||[]).length,81);
assert.doesNotMatch(esperCatalog,/removes Boost from targets/,'full spell description must not lengthen roster cards');
const bySpell=JSON.parse(await get('/espers?view=results&q=Chaos%20Wave'));
assert.equal(bySpell.summary,'1 Esper of 81');
assert.match(bySpell.html,/Madeen[\s\S]*Chaos Wave/);
const deathMachine=await get('/espers/UN_FF01_S_WRMC');
assert.match(deathMachine,/Fire damage \(200% modifier\)/);
assert.equal((await api('/abilities/SK_SMN_WRMC')).data.eff_val1,100);
const fangDetail=await get('/equipment/AF_LW_SPE_STRN_10');
assert.match(fangDetail,/<h2>Recorded effects<\/h2>[\s\S]*Magic Dmg Reduction Piercing Rate<\/th><td>\+20<\/td>/);
const madeenDetail=await get('/espers/UN_LW_S_MDEN');
assert.match(madeenDetail,/Evocation Magic[\s\S]*Chaos Wave[\s\S]*removes Boost/);
assert.match(madeenDetail,/<details class="article esper-board-picks"[^>]*>[\s\S]*General 3v3 board examples[\s\S]*SP node/);
const winterMoogle=await get('/espers/UN_LW_S_MOGL');
assert.match(winterMoogle,/Winter Moogle Dance[\s\S]*recovers HP/);
for(const esperId of esperIds) {
  const [record,board]=await Promise.all([api('/espers/'+esperId),api('/esper-board/'+esperId)]);
  assert.ok(record.evocationMagic.description.length>10,esperId);
  const picks=record.recommendedBoardNodes;
  assert.equal(picks.length,3,esperId);
  assert.equal(new Set(picks.map(p=>p.nodeId)).size,3,esperId);
  for(const pick of picks) {
    const node=board.nodes.find(n=>n.id===pick.nodeId);
    assert.equal(pick.sp,node.sp,esperId);
    assert.equal(pick.name,node.label,esperId);
    assert.ok(!node.effects.some(([type])=>type===313),esperId);
    const path=planEsperPath(board,new Set(),3,pick.nodeId);
    assert.ok(path.available,esperId);
    assert.equal(pick.pathSp,path.cost,esperId);
  }
}
console.log('All 81 Esper spell records and three legal board picks per Esper verified.');
const partyRequest=(path,options)=>worker.fetch(new Request('https://workshop.test'+path,options),{DB:db});
const makePortable=(q)=>partyRequest('/unit-builder?view=party-export&'+q);
const partyBuildQuery=new URLSearchParams({
  unit:'un-lw-p-strn-10',gear1:'AF_LW_SPE_STRN_10',esper:'UN_LW_S_MDEN','esper-stage':'3','esper-board':'1,2',
  card1:'VC_LW_GLEM','card1-tier':'2',card2:'VC_FF01_DMAC','sub-rank':'elder',
  'p2-unit':'un-lw-p-mont-10','p2-esper':'UN_LW_S_BAHM','p2-esper-stage':'3','p2-esper-board':'1,9',
  'p3-unit':'un-prs5-p-jokr','p3-esper':'UN_LW_S_BLDG','p3-esper-stage':'3','p3-esper-board':'1,2,9',
  'gear-upgrade':'all',mode:'3',inspect:'2'
});
const portableResponse=await makePortable(partyBuildQuery);
assert.equal(portableResponse.status,200);
assert.match(portableResponse.headers.get('Content-Disposition'),/attachment.*\.json/);
const portable=await portableResponse.json();
assert.equal(portable.version,1);
assert.equal(portable.mode,3);
const growthPortable=await makePortable(new URLSearchParams({unit:'UN_LW_P_STRN_10',reincarnation:'hp:4500,avd:10'}));
assert.equal((await growthPortable.json()).members[0].reincarnation,'hp:4500,avd:10');

assert.equal(portable.inspect,2);
assert.equal(portable.members[0].tiers.card1,2);
assert.equal(portable.members[0].subRank,'elder');
const equippedSupports=new URLSearchParams({unit:'UN_LW_P_STRN_10',mode:'2',support1:'SK_LW_MDA_P_1',support2:'SK_LW_DMC_P_1'});
const supportPage=await get('/unit-builder?'+equippedSupports);
assert.match(supportPage,/data-party-support-slots="1"[\s\S]*name="support1"[\s\S]*Speed Booster[\s\S]*name="support2"[\s\S]*Sensitive Savant/);
assert.match(supportPage,/Resolved to Stand Afoul Of The Gods/);
assert.doesNotMatch(supportPage,/value="SK_UN_BD_EC_DL_2000"/);
assert.match(supportPage,/Equipped supports: Speed Booster · Sensitive Savant/);
assert.match(supportPage,/Equipped support · Sensitive Savant/);
const supportBuild=await (await makePortable(equippedSupports)).json();
assert.deepEqual(supportBuild.members[0].supports,['SK_LW_MDA_P_1','SK_LW_DMC_P_1']);
const supportImport=await partyRequest('/unit-builder/import',{method:'POST',body:JSON.stringify(supportBuild)});
assert.equal(supportImport.status,200);
assert.match((await supportImport.json()).path,/support1=SK_LW_MDA_P_1[\s\S]*support2=SK_LW_DMC_P_1/);
assert.equal((await makePortable(new URLSearchParams({unit:'UN_LW_P_STRN_10',support1:'SK_LW_MDA_P_1',support2:'SK_LW_MDA_P_1'}))).status,400);
assert.equal((await makePortable(new URLSearchParams({unit:'UN_LW_P_BELL',support1:'SK_LW_DMC_P_1'}))).status,400);
const combatParty=new URLSearchParams({unit:'UN_LW_P_STRN_10',subjob:'JB_LW_MDA_SHINE',reaction:'SK_LW_STRN_10_R_1'});
const combatPage=await get('/party-formation?'+combatParty);
for(const page of [combatPage,await get('/unit-builder?'+combatParty)]){
  const loadout=page.match(/<ul class="formation-supports" aria-label="Ability loadout">([\s\S]*?)<\/ul>/);
  assert.ok(loadout);
  assert.deepEqual(Array.from(loadout[1].matchAll(/data-party-formation-field="([^"]+)"/g),match=>match[1]),
    ['subjob','support1','support2','reaction']);
  assert.doesNotMatch(page,/<h3>Equipped passives<\/h3>/);
}

assert.match(combatPage,/data-party-formation-field="subjob"[^>]*aria-label="Subjob: Magi Striker"/);
assert.match(combatPage,/data-party-formation-field="reaction"[^>]*aria-label="Reaction: Prescience"/);
const combatStats=JSON.parse(await get('/party-formation?view=party-stats&'+combatParty));
assert.equal(combatStats.combatSlots[0].choices.subjob.length,3);
assert.deepEqual(combatStats.combatSlots[0].selected,{subjob:'JB_LW_MDA_SHINE',reaction:'SK_LW_STRN_10_R_1'});
const combatBuild=await (await makePortable(combatParty)).json();
assert.equal(combatBuild.members[0].subjob,'JB_LW_MDA_SHINE');
assert.equal(combatBuild.members[0].reaction,'SK_LW_STRN_10_R_1');
const combatImport=await partyRequest('/unit-builder/import',{method:'POST',body:JSON.stringify(combatBuild)});
assert.equal(combatImport.status,200);
assert.match((await combatImport.json()).path,/subjob=JB_LW_MDA_SHINE&reaction=SK_LW_STRN_10_R_1/);
combatParty.set('reaction','SK_LW_BELL_R_1');
assert.equal((await makePortable(combatParty)).status,400);
const formationPage=await get('/party-formation?'+partyBuildQuery);
assert.doesNotMatch(formationPage,/>Edit (?:party|team)</i);
assert.match(formationPage,/<details class="party-formation-editor" data-party-formation-editor><summary hidden>Party editor<\/summary><form class="team-form"/);
assert.match(formationPage,/data-party-formation-edit="1" data-party-formation-field="unit"/);
assert.doesNotMatch(await get('/archive.css'),/\.client-frame\.wotv-report:not\(\.team-builder\)[^}]*[;{]\s*height:100dvh/);
assert.match(await get('/archive.css'),/\.client-frame\.team-builder[^}]*min-block-size:100dvh/);

const calcPage=await get('/unit-builder?style=calc&'+partyBuildQuery);
assert.match(formationPage,/View style<\/h3>[\s\S]*?data-party-style="calc" href="\/unit-builder\?[^"]*style=calc">WotV Calc mode/);
assert.match(calcPage,/View style<\/h3>[\s\S]*?data-party-style="formation" href="\/party-formation\?/);
assert.match(calcPage,/data-calc-stats-panel="1" open/);
for(const code of ['dmax','asl','api','abl','ash','ama','uar','aar','physical-dr','magic-dr','efi','eic','ewi','eea','eth','ewa','esh','eda'])
  assert.match(calcPage,new RegExp('data-calc-stat="'+code+'"'),code);
assert.doesNotMatch(formationPage,/data-calc-stats-panel/);
const calcPreview=JSON.parse(await get('/unit-builder?view=party-stats&style=calc&'+partyBuildQuery));
assert.doesNotMatch(calcPreview.alternatePath,/style=calc/);
assert.match(calcPreview.alternatePath,/unit=UN_LW_P_STRN_10/);
assert.equal(calcPreview.calcStats.length,3);

for(const path of ['/unit-builder','/party-formation']){
  const controls=JSON.parse(await get(path+'?view=party-stats&'+new URLSearchParams({
    unit:'UN_LW_P_STRN_10',esper:'UN_LW_S_MDEN',gear3:'AF_ACC_LW_ZIZA_1'
  }))).formationCards[0].split('<div class="formation-action-footer">');
  assert.equal(controls.length,2);
  assert.match(controls[1],/class="formation-card-actions"[^>]*><button[^>]+data-party-formation-field="esper-affinity"[^>]*>Esper Affinity<\/button><button[^>]+data-party-formation-stats="1"[^>]*>Stats Details<\/button>/);
  assert.match(controls[1],/class="formation-card-actions"[^>]*>[\s\S]*?<button[^>]+data-party-formation-field="reincarnation"[^>]*>Reincarnation<\/button><button[^>]+data-party-formation-field="truststones"[^>]*>Truststones<\/button><button[^>]+data-party-formation-field="esper-board"[^>]*>Esper Board<\/button>/);
  assert.doesNotMatch(controls[0],/data-party-formation-field="(?:esper-affinity|reincarnation|truststones|esper-board)"|data-party-formation-stats/);
}

for(const page of [formationPage,await get('/unit-builder?'+partyBuildQuery)]){
  const core=page.match(/<dl class="formation-core">(?:(?!<\/dl>)[\s\S])*?<\/dl><hr class="formation-stats-divider"><dl class="formation-core formation-combat-stats/);
  assert.ok(core);
  assert.match(core[0],/data-stat-key="dmax"[^]*?<\/dd><\/div><\/dl><hr/);
}
assert.doesNotMatch(formationPage,/formation-stat-note|Changes are relative to Basic/);
const formationCombatSections=[...formationPage.matchAll(/<dl class="formation-core formation-combat-stats[^"]*" aria-label="([^"]+)">([\s\S]*?)<\/dl>/g)];
const formationMirroredSection=formationCombatSections.find(m=>m[1]==='Resistances and matching piercing');
assert.ok(formationMirroredSection);
const combatKeys=markup=>[...markup.matchAll(/data-stat-key="([^"]+)"(?: data-combat-side="([^"]+)")?/g)].map(m=>[m[1],m[2]]);

const expectedCombatPairs=[['asl','slash-pen'],['api','pierce-pen'],['abl','strike-pen'],['ash','missile-pen'],['ama','magic-pen'],
  ['physical-dr','physical-dr-pen'],['magic-dr','magic-dr-pen'],['uar','unit-pen'],['aar','area-pen']];
const mirroredFormationStats=combatKeys(formationMirroredSection[2]);
assert.deepEqual(mirroredFormationStats.filter(([,side])=>side==='res').map(([key])=>key),expectedCombatPairs.map(([res])=>res));
for(let i=0;i<mirroredFormationStats.length;i++){
  const [key,side]=mirroredFormationStats[i];
  if(side==='pen')assert.deepEqual(mirroredFormationStats[i-1],[expectedCombatPairs.find(([,pen])=>pen===key)[0],'res']);
}
assert.match(formationMirroredSection[2], /data-combat-side="pen"/);
assert.doesNotMatch(formationMirroredSection[2], /data-combat-side="pen" data-stat-status="unavailable"/);

assert.match(formationPage,/formation-unit-meta[^>]*>[\s\S]*?Cost <b>/);
assert.match(formationPage,/data-formation-draft-status[^>]* hidden><\/p>/);
assert.match(formationPage,/data-formation-draft-undo hidden>Undo disband/);
assert.match(formationPage,/data-formation-name-form/);
assert.match(formationPage,/<dialog class="[^"]*formation-disband-dialog"[^>]*closedby="closerequest">[\s\S]*?value="cancel" autofocus>Cancel<\/button>[\s\S]*?value="disband">Disband<\/button>/);
assert.match(formationPage,/aria-label="Portable build"/);

assert.equal((formationPage.match(/data-party-formation-card="/g)||[]).length,5);
assert.match(formationPage,/data-formation-size="3"/);
assert.equal((formationPage.match(/data-party-formation-card="[45]" hidden><\/article>/g)||[]).length,2);
assert.match(build,/data-formation-size="3"/);
assert.doesNotMatch(formationPage,/Available in Quest/);
assert.match(formationPage,/class="formation-core"/);
const nameplates=Array.from(formationPage.matchAll(/<header class="formation-card-title formation-nameplate">([\s\S]*?)<\/header>/g));
assert.equal(nameplates.length,3);
assert(nameplates.every(([,markup])=>!markup.includes('<button')));
assert.equal((formationPage.match(/class="formation-unit-action formation-portrait-action"[^>]*data-party-formation-field="unit"/g)||[]).length,3);
assert.match(await get('/party-formation'),/formation-portrait-action[^>]*aria-label="Choose Unit 1"/);

assert.match(formationPage,/data-formation-mode[\s\S]*data-formation-cost="units"/);
assert.match(formationPage,/data-formation-command="bonuses"[\s\S]*data-formation-command="import"/);
assert.match(formationPage,/class="formation-tools"[\s\S]*data-formation-template[\s\S]*>Disband Party<\/button>[\s\S]*class="formation-grid"[\s\S]*<footer class="formation-footer">[\s\S]*data-formation-cost="total"[\s\S]*>Party Abilities<\/button>/);
assert.match(formationPage,/data-formation-settings-open[^>]*>Party settings<\/button>/);
assert.match(formationPage,/class="client-stats-dialog party-abilities-dialog"[^>]*>[\s\S]*data-party-abilities-inspect/);
assert.match(formationPage,/class="formation-nameplate-element"[^>]*alt="Light"/);
const costReport=JSON.parse(await get('/party-formation?view=party-stats&'+partyBuildQuery)).formationCost;
assert.equal(costReport.total,costReport.units+costReport.cards);

assert.match(formationPage,/data-party-formation-edit="1" data-party-formation-field="card1"/);

assert.match(formationPage,/<dt>Self Buff<\/dt><dd><button[^>]*data-party-ability="Hidden Art: Shishi"/);
assert.match(formationPage,/Known subtotals/);
assert.match(formationPage,/data-party-formation-stats="2"/);
assert.match(formationPage,/data-stat-key="dmax"[^>]*><dt[^>]*>Dmg Limit<\/dt>/);
assert.doesNotMatch(formationPage,/>DMG CAP</);

assert.doesNotMatch(formationPage,/<dt>(?:BRV|FTH|Bravery|Faith)<\/dt>/);
assert.match(formationPage,/data-party-formation-edit="2"/);
assert.match(formationPage,/data-party-ability-description/);
assert.match(formationPage,/action="\/party-formation" data-party-form/);
assert.doesNotMatch(formationPage,/data-party-alternate/);
assert.match(formationPage,/<header class="formation-tools">[\s\S]*?<h1>Party Formation<\/h1>/);
assert.match(formationPage,/formation-edit-dialog formation-drawer/);
assert.match(build,/<dialog class="client-stats-dialog formation-overview-dialog" closedby="any"/);
for(const markup of [build,formationPage]) {
  for(const [dialog] of markup.matchAll(/<dialog\b[^>]*>/g))assert.match(dialog,/formation-disband-dialog/.test(dialog)?/closedby="closerequest"/:/closedby="any"/);
}
const formationClient=await readFile(new URL('../worker/import-buffs.js',import.meta.url),'utf8');
assert.match(formationClient,/workshopFormationOpen:open/);
assert.match(formationClient,/formationOverview\.addEventListener\('close',\(\)=>rememberFormationOpen\(false\)\)/);
assert.match(formationClient,/history\.state\?\.workshopFormationOpen===true\)openFormation\(\)/);
assert.match(build,/data-party-formation-card="1"/);
assert.match(formationPage,/<summary class="button client-enamel">Ability report<\/summary>[\s\S]*<dt>Party Buff<\/dt>[\s\S]*<dt>Self Buff<\/dt>[\s\S]*<dt>J25<\/dt>[\s\S]*<dt>Limit Burst<\/dt>/);
assert.match(formationPage,/data-party-ability="Western Art: Shokuzai"/);
assert.match(formationPage,/data-party-ability="Forbidden Art: Kokushin"/);
assert.match(formationPage,/<fieldset class="party-control-group" hidden><legend>Mode/);
const sharedFormation=JSON.parse(await get('/party-formation?view=party-stats&'+partyBuildQuery));
assert.equal(sharedFormation.formationCards.length,3);
const questFormationQuery=new URLSearchParams(partyBuildQuery);
questFormationQuery.set('mode','1');
questFormationQuery.set('p4-unit','UN_LW_P_BELL');
questFormationQuery.set('p5-unit','UN_LW_P_JEDN_04');
const questFormation=await get('/party-formation?'+questFormationQuery);
assert.match(questFormation,/data-formation-size="5"/);
assert.match(questFormation,/data-party-formation-card="4"><header[^>]*>[\s\S]*?Belle/);
assert.match(questFormation,/data-party-formation-card="5"><header[^>]*>[\s\S]*?Jayden/);
const questCards=JSON.parse(await get('/party-formation?view=party-stats&'+questFormationQuery));
assert.equal(questCards.formationCards.length,5);
questFormationQuery.set('mode','2');
const arenaCards=JSON.parse(await get('/party-formation?view=party-stats&'+questFormationQuery));
assert.equal(arenaCards.formationCards.length,3);
const commanderQuery=new URLSearchParams({mode:'2',unit:'UN_LW_P_BELL','p2-unit':'UN_LW_P_STRN_10','p3-unit':'UN_LW_P_JEDN_04',
  'p2-card2':'VC_LW_JEDN_01','p2-sub-rank':'standard'});
const commanderFormation=await get('/party-formation?'+commanderQuery);
assert.match(commanderFormation,/data-open-commander[^>]*aria-haspopup="dialog"/);
assert.match(commanderFormation,/Commander Selection/);
const tidyBuilder=await get('/unit-builder?commander=UN_LW_P_GRSR_04&commander-rank=120&'+commanderQuery);
assert.match(tidyBuilder,/name="commander" hidden/);
assert.doesNotMatch(tidyBuilder,/name="commander-rank"/);
assert.match(tidyBuilder,/data-party-settings-open aria-haspopup="dialog">Party settings/);
assert.match(tidyBuilder,/<dialog class="party-ability-set-dialog"[^>]*aria-labelledby="party-ability-set-title"/);
assert.match(tidyBuilder,/data-ability-set-slot="1" data-ability-set-field="support1"/);
assert.match(tidyBuilder,/data-ability-set-slot="1" data-ability-set-field="support2"/);
assert.match(tidyBuilder,/data-ability-set-slot="1" data-ability-set-field="reaction"/);
assert.match(tidyBuilder,/data-ability-set-slot="1" data-ability-set-field="subjob"/);

assert.equal((tidyBuilder.match(/<select data-statue-level /g)||[]).length,5);
assert.match(tidyBuilder,/<select data-statue-level aria-label="Lion Stone Statue" name="statue-lion">/);
for(const page of [tidyBuilder,commanderFormation]){
  const settings=page.match(/<dialog class="party-settings-dialog"[\s\S]*?<\/dialog>/)?.[0];
  assert.match(settings,/data-party-vision-mastery checked/);
  assert.match(settings,/<h3>Account bonuses<\/h3>/);
  assert.doesNotMatch(page,/Commander effect overrides|name="commander-mode"|name="(?:p[2-5]-)?commander-effects"/);
  assert.doesNotMatch(page.replace(settings,''),/data-party-(?:elder-awoken|vision-mastery)/);
}
const visionOff=new URLSearchParams({unit:'UN_LW_P_STRN_10','vision-mastery':'0','elder-awoken':'0'});
const offSettings=await get('/unit-builder?'+visionOff);
assert.match(offSettings,/data-party-vision-mastery>/);
assert.match(offSettings,/name="vision-mastery" value="0"/);
assert.equal((await (await makePortable(visionOff)).json()).visionMastery,false);
const onSettings=await get('/unit-builder?unit=UN_LW_P_STRN_10');
assert.match(onSettings,/data-party-elder-awoken checked/);
assert.equal((await (await makePortable(new URLSearchParams({unit:'UN_LW_P_STRN_10'}))).json()).visionMastery,true);
assert.doesNotMatch(tidyBuilder,/Commander level <select/);
assert.match(tidyBuilder,/data-open-commander[^>]*aria-label="Change commander: Glaciela/);

assert.match(commanderFormation,/data-party-vision-mastery checked[^>]*>[\s\S]*?data-party-elder-awoken data-elder-mixed/);
assert.doesNotMatch(commanderFormation,/data-formation-elder=/);
assert.doesNotMatch(commanderFormation,/data-party-formation-field="sub-rank"/);
const commanderChoices=JSON.parse(await get('/party-formation?view=commander-picker&'+commanderQuery));
assert.equal(commanderChoices.party.length,3);
const glac=commanderChoices.rows.find(row=>row.id==='UN_LW_P_GRSR_04');
assert.deepEqual(glac.targets,[2,3]);
assert.deepEqual(glac.abilityTargets,[2,3]);
assert.equal(glac.targetCount,4);
const montCount=commanderChoices.rows.find(row=>row.id==='UN_LW_P_MONT');
assert.deepEqual(montCount.effectGroups.map(g=>g.targets),[[1,2,3],[],[1]]);
assert.deepEqual(montCount.abilityTargets,[1]);
assert.equal(montCount.targetCount,5);
assert.equal(montCount.countComplete,true);

assert.equal(glac.countComplete,true);
const withoutJayden=new URLSearchParams(commanderQuery);withoutJayden.delete('p3-unit');
const twoTargets=JSON.parse(await get('/party-formation?view=commander-picker&'+withoutJayden)).rows.find(row=>row.id===glac.id);
assert.equal(twoTargets.targetCount,2);
assert.equal(twoTargets.countComplete,true);
const otherGlacParty=new URLSearchParams({mode:'1',unit:'UN_LW_P_BELL','p2-unit':'UN_FF4_P_KAIN','p3-unit':'UN_FF9_P_VIVI'});
const altGlac=JSON.parse(await get('/party-formation?view=commander-picker&'+otherGlacParty)).rows.find(row=>row.id===glac.id);
assert.deepEqual(altGlac.targets,[2,3]);
assert.deepEqual(altGlac.abilityTargets,[2,3]);
assert.equal(altGlac.targetCount,4);
const otherCommander=commanderChoices.rows.find(row=>row.id==='UN_LW_P_VNLA_02');
assert.deepEqual(otherCommander.abilityTargets,[1,2]);
assert.deepEqual(otherCommander.effectGroups.map(g=>g.targets),[[],[1,2]]);
assert.equal(otherCommander.targetCount,4);
assert.equal(otherCommander.countComplete,true);
assert.equal(otherCommander.mode,'Unverified on this server');

const guardian=commanderChoices.rows.find(row=>row.id==='UN_LW_P_MONT_10');
assert.equal(guardian.mode,'Quest');
assert.equal(guardian.activeInMode,false);
assert.equal(guardian.targetCount,0);
assert.equal(guardian.countComplete,true);
const guardianParty=new URLSearchParams({mode:'1',unit:'UN_NIER_P_N2TB','p2-unit':'UN_LW_P_BELL','p3-unit':'UN_FF7_P_CLUD'});
const guardianQuest=JSON.parse(await get('/party-formation?view=commander-picker&'+guardianParty)).rows.find(row=>row.id===guardian.id);
assert.equal(guardianQuest.activeInMode,true);
assert.deepEqual(guardianQuest.effectGroups.map(group=>group.targets),[[1,2,3],[1],[3]]);
assert.deepEqual(guardianQuest.abilityTargets,[1]);
assert.equal(guardianQuest.countComplete,true);
assert(guardianQuest.effects.some(row=>row.name==='Frostbite Res'&&row.amount==='+20'));
assert.equal(guardianQuest.action.name,'Guided by the Wind');
assert.match(commanderFormation,/<header class="formation-tools"><div class="formation-header-identity"><div class="commander-picker">/);
const formedHeader=commanderFormation.match(/<header class="formation-tools">([\s\S]*?)<\/header>/)[1];
assert.match(formedHeader,/data-open-commander[\s\S]*<h1>Party Formation<\/h1>[\s\S]*data-formation-mode[\s\S]*data-formation-template[\s\S]*data-formation-settings-open[\s\S]*>Disband Party<\/button>/);
const calcFormationHeader=tidyBuilder.match(/<header class="formation-tools">([\s\S]*?)<\/header>/)[1];
assert.match(calcFormationHeader,/data-open-commander[\s\S]*<h2 id="formation-overview-title">Party Formation<\/h2>[\s\S]*data-formation-mode[\s\S]*data-formation-template[\s\S]*data-formation-settings-open[\s\S]*data-formation-command="copy"[\s\S]*>Close<\/button>/);
assert.match(tidyBuilder,/class="team-controls party-setup-bar"><div class="commander-picker">/);
assert.equal(commanderChoices.rows.find(row=>row.id==='UN_LW_P_THLA_02').action.side,'enemy');

assert.equal(glac.mode,'All');
assert.equal(glac.action.name,"Wounded Wolf's Pride");
assert.ok(glac.effects.some(r=>r.name.includes('Pierc')&&r.amount==='+15'));
commanderQuery.set('account-mastery60','1');
assert.match(await get('/unit-builder?'+commanderQuery),/type="checkbox" value="1" checked><span>All Elemental Masteries Lv. 60/);
const masteryTeam=JSON.parse(await get('/party-formation?view=party-stats&'+commanderQuery));
assert.match(masteryTeam.html,/Fire Elemental Mastery/);
assert.doesNotMatch(masteryTeam.html,/Light Elemental Mastery/);
const masteryBuild=await (await makePortable(commanderQuery)).json();
assert.equal(masteryBuild.elementalMastery60,true);
const masteryImport=await partyRequest('/unit-builder/import',{method:'POST',body:JSON.stringify(masteryBuild)});
assert.equal(masteryImport.status,200);
assert.match((await masteryImport.json()).path,/account-mastery60=1/);


assert.doesNotMatch(arenaCards.formationCards.join(' '),/data-party-formation-edit="[45]"/);
assert.match(sharedFormation.sharePath,/^\/party-formation\?/);
assert.match(sharedFormation.alternatePath,/^\/unit-builder\?/);
assert.match(sharedFormation.html,/Stats Details · Mont/);

assert.deepEqual(portable.members.map(x=>x.esper.nodes),[[1,2],[1,9],[1,2,9]]);
const restoreParty=build=>partyRequest('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(build)});
const restored=await restoreParty(portable);
assert.equal(restored.status,200);
const importPreview=await restored.json();
assert.equal(importPreview.mode,'Guild War');
assert.deepEqual(importPreview.members.map(m=>[m.awakening,m.nodeCount]),[[3,2],[3,2],[3,3]]);
assert.equal(importPreview.archiveDiffers,false);
const earlierArchive=await restoreParty({...portable,archiveSha256:'earlier-snapshot'});
assert.equal((await earlierArchive.json()).archiveDiffers,true);
const restoredPath=importPreview.path;
assert.match(restoredPath,/^\/unit-builder\?/);
const restoredParams=new URL(restoredPath,'https://workshop.test').searchParams;
assert.deepEqual(await (await makePortable(restoredParams)).json(),portable,'all saved choices round-trip exactly');
const legacyParty=structuredClone(portable);
legacyParty.members.forEach(member=>delete member.truststones);
assert.equal((await restoreParty(legacyParty)).status,200,'version 1 files without Truststones still import');
const stoneQuery=new URLSearchParams({unit:'UN_LW_P_STRN_10',gear3:'AF_ACC_LW_ZIZA_1',
  'trust-stones':'IT_AW_MT_I_UR_HP,IT_AW_MT_F_UR_HP,IT_AW_MT_W_UR_HP,IT_AW_MT_H_UR_SPD,IT_AW_MT_O_UR_SPD,',
  'trust-perks':'SK_TM_HP_UR,,SK_TM_HP_UR,,,,,,,,,',
  'p2-unit':'UN_LW_P_MONT_10','p2-gear3':'AF_ACC_LW_ELSR_02_1','p2-trust-stones':',,,,,IT_AW_MT_S_UR_ATK'});
const trustCatalog=JSON.parse(await get('/unit-builder?view=party-materia&member=1&'+stoneQuery));
assert.deepEqual(trustCatalog.positions,['I','F','W','H','O','S']);
assert.equal(trustCatalog.stones.length,42);
assert.ok(trustCatalog.stones.every(stone=>stone.rarity==='UR'&&stone.group));
assert.deepEqual(trustCatalog.sets.MTT_HP.bonuses[3],['HP +5%','All Elemental Res +5']);
const withStones=JSON.parse(await get('/unit-builder?view=party-stats&'+stoneQuery));
assert.deepEqual(withStones.trustSlots.map(slot=>slot.count),[5,1,0]);
assert.match(withStones.html,/Left · Vital \(3 stones\)<\/th><td>HP \+5%/);
assert.match(withStones.html,/Right · Speed \(2 stones\)<\/th><td>AGI \+3/);
assert.match(withStones.html,/Duplicate; not counted/);
const leftPerks=trustCatalog.stones.find(row=>row.slot==='I'&&row.group==='MTT_HP');
const rightPerks=trustCatalog.stones.find(row=>row.slot==='H'&&row.group==='MTT_SPD');
assert.ok(leftPerks.perks.some(row=>row.name==='Luck +10%'&&row.group==='Core Stats'));
assert.ok(leftPerks.perks.some(row=>row.name==='Stop Res +25'&&row.group==='Status Resistances'));
assert.ok(!rightPerks.perks.some(row=>row.name.startsWith('Luck ')));
assert.ok(rightPerks.perks.some(row=>row.name==='Pierce Attack Res Piercing Rate +10'&&row.group==='Penetration'));
const screenshotSet=new URLSearchParams({unit:'UN_LW_P_STRN_10',gear3:'AF_ACC_LW_ZIZA_1',
 'trust-stones':'IT_AW_MT_I_UR_HP,IT_AW_MT_F_UR_HP,IT_AW_MT_W_UR_HP,IT_AW_MT_H_UR_SPD,IT_AW_MT_O_UR_SPD,IT_AW_MT_S_UR_SPD',
 'trust-perks':'SK_TM_HP_UR,SK_TM_LUCK_UR,SK_TM_DFFASC_UR,SK_TM_DFSTOP_UR,SK_TM_DFPOISN_UR,SK_TM_DFSLEEP_UR,SK_TM_HEALPW_UR,SK_TM_REACTSTP_UR,SK_TM_DMGLMT_UR,SK_TM_MGK_UR,SK_TM_PETRSPEAR_UR,SK_TM_SPEAR_UR'});
const fullStoneFixture=await get('/unit-builder?'+screenshotSet);
assert.match(fullStoneFixture,/Permanent Stats[\s\S]*Status Resistances[\s\S]*Stop Res[\s\S]*>\+25</);
assert.match(fullStoneFixture,/Luck[\s\S]*\+10%/);
assert.match(fullStoneFixture,/Damage Limit[\s\S]*\+1,000/);
assert.match(fullStoneFixture,/Truststone raw rolls[\s\S]*maximum rolls/);
assert.match(fullStoneFixture,/Known subtotal/);
assert.match(await get('/unit-builder?'+stoneQuery),/data-party-truststones="1" data-tmr-id="AF_ACC_LW_ZIZA_1">Truststones · 5\/6/);
assert.match(await get('/unit-builder?'+stoneQuery),/class="party-truststones-dialog"/);
const savedStonesResponse=await makePortable(stoneQuery);
assert.equal(savedStonesResponse.status,200);
const savedStones=await savedStonesResponse.json();
assert.deepEqual(savedStones.members[0].truststones.I,{stone:'IT_AW_MT_I_UR_HP',perks:['SK_TM_HP_UR',null]});
assert.equal(savedStones.members[0].truststones.S,null);
assert.equal(savedStones.members[1].truststones.S.stone,'IT_AW_MT_S_UR_ATK');
const restoredStones=await restoreParty(savedStones);
assert.equal(restoredStones.status,200);
const restoredStonesPayload=await restoredStones.json();
assert.deepEqual(restoredStonesPayload.members.map(member=>member.stoneCount),[5,1,0]);
assert.deepEqual(await (await makePortable(new URL(restoredStonesPayload.path,'https://workshop.test').searchParams)).json(),savedStones);
const invalidStone=structuredClone(savedStones);
invalidStone.members[0].truststones.I.stone='IT_AW_MT_I_MR_HP';
assert.equal((await restoreParty(invalidStone)).status,400,'reject a non-UR stone on import');
const offSideStone=structuredClone(savedStones);
offSideStone.members[0].truststones.I.stone='IT_AW_MT_H_UR_SPD';
assert.equal((await restoreParty(offSideStone)).status,400,'reject a mismatched stone position');
const withoutTmr=structuredClone(savedStones);
delete withoutTmr.members[0].loadout.gear3;
assert.equal((await restoreParty(withoutTmr)).status,400,'reject stones on a missing TMR');

const partyReport=JSON.parse(await get('/unit-builder?view=party-stats&'+restoredParams));
assert.deepEqual(partyReport.boardSlots.map(x=>x.nodes),[[1,2],[1,9],[1,2,9]]);
assert.ok(partyReport.html.includes('Esper board · '+partyReport.boardSlots[1].spent+' SP'));
const restoredPartyMarkup=await get(restoredPath);
assert.match(restoredPartyMarkup,/<input name="unit"[^>]*data-party-unit-selection/);
assert.match(restoredPartyMarkup,/<input name="p3-unit"[^>]*data-party-unit-selection/);
assert.match(restoredPartyMarkup,/<input name="gear1"[^>]*data-team-equipment/);
assert.doesNotMatch(restoredPartyMarkup,/<input name="gear1"[^>]*data-party-unit-selection/);

assert.match(restoredPartyMarkup,/data-party-board-use disabled>Use board/);
assert.match(restoredPartyMarkup,/data-party-import-confirm>Replace current party/);
assert.match(restoredPartyMarkup,/data-party-link-text/);
assert.match(restoredPartyMarkup,/data-party-field="esper"><div class="party-compact-picker">[\s\S]*?data-party-pick="esper"[^>]*>Esper<\/button>[\s\S]*?data-party-board="1"/);
assert.match(restoredPartyMarkup,/<input type="hidden" name="esper-stage" value="3"/);
assert.doesNotMatch(restoredPartyMarkup,/Esper awakening<select/);
assert.match(restoredPartyMarkup,/<summary>Loadout<\/summary><div class="party-loadout-body"><div data-party-combat-field="subjob"[\s\S]*?<div class="party-support-slots"[\s\S]*?Support 1[\s\S]*?Support 2[\s\S]*?data-party-combat-field="reaction"[\s\S]*?<h3>Equipment<\/h3>/);
const unit1Abilities=restoredPartyMarkup.split('id="party-member-1"')[1].split('</fieldset>')[0];
assert.deepEqual([...unit1Abilities.matchAll(/class="party-ability-set-open"[^>]*data-ability-set-field="([^"]+)" aria-haspopup="dialog" title="[^"]+" hidden><small>[^<]+<\/small> <span>/g)]
  .map(match=>match[1]),['subjob','support1','support2','reaction'],'a consistent row and full-name tooltip serve every ability picker');
assert.doesNotMatch(restoredPartyMarkup,/data-party-sub-rank=/);
assert.match(restoredPartyMarkup,/data-party-vision-mastery checked[^>]*>[\s\S]*?data-party-elder-awoken checked/);

const invalidPartyBoard=JSON.parse(await get('/unit-builder?view=party-stats&unit=un-lw-p-strn-10&esper=UN_LW_S_MDEN&esper-board=invalid'));
assert.equal(invalidPartyBoard.boardSlots[0].valid,false);
assert.match(restoredPartyMarkup,/<h1>Party Builder · WotV Calc mode<\/h1><button[^>]*data-party-copy[^>]*>Copy party link<\/button><\/div>/);
assert.match(restoredPartyMarkup,/data-party-board="3"[\s\S]*Import JSON[\s\S]*data-party-export>Export JSON<\/button><\/div><span[^>]+data-party-live><\/span><\/div><\/form>/);
const bogus=structuredClone(portable);bogus.members[2].esper.nodes=[38];
assert.equal((await restoreParty(bogus)).status,400,'disconnected plans do not import');
const staleParty=structuredClone(portable);staleParty.members[0].loadout.card1='VC_NOT_REAL';
assert.equal((await restoreParty(staleParty)).status,400,'unknown exact records do not import');
const wrongVersion={...portable,version:2};
assert.equal((await restoreParty(wrongVersion)).status,400);
const oversize=await partyRequest('/unit-builder/import',{method:'POST',body:' '.repeat(32769)});
assert.equal(oversize.status,413);
console.log('Party JSON round-trip preserves all three Esper boards, exact records, and build settings.');
console.log('Esper full-path allocation, localized names, and game-facing orientation passed.');

const esperTileCaption=runInNewContext(await readFile(new URL('../worker/esper-path.js',import.meta.url),'utf8')+'\nesperTileCaption');
assert.equal(esperTileCaption('Accuracy Rate +3'),'Accuracy Rate +3');
assert.equal(esperTileCaption('Magic Dmg Reduction Piercing Rate +3'),'Magic DR Pierce +3');
assert.equal(esperTileCaption('Phys Dmg Reduction for Wider Attack Area +15%'),'Wide Area Phys DR +15%');
assert.ok(boardCatalog.nodes.some(n=>n.label==='Magic Dmg Reduction Piercing Rate +3'),'complete game name remains in source and API');

const tmrPicker=JSON.parse(await get('/pages/un-lw-p-strn-10?statsView=choices&slot=gear3'));
assert.equal(tmrPicker.params.sort,'spd');
assert.equal(tmrPicker.params.order,'desc');
assert.ok(tmrPicker.items.every(row=>row.category==='tmr'));
assert.ok(tmrPicker.items.every((row,i,all)=>i===0||(all[i-1].statValues.spd??0)>=(row.statValues.spd??0)));
assert.match(tmrPicker.controls,/value="spd" selected>AGI/);
assert.doesNotMatch(tmrPicker.controls,/value="jmp"|value="mov"/);
const speedAndAccuracy=await api('/equipment-search?effect=Accuracy%20Rate&stat=spd&min=1&sort=spd&limit=100');
assert.ok(speedAndAccuracy.items.length>0);
assert.ok(speedAndAccuracy.items.every(row=>row.statValues.spd>=1&&row.matchEffects.some(r=>r.name.includes('Accuracy Rate'))));
const hasteGear=await api('/equipment-search?effect=removes%20haste&scope=conditional');
assert.equal(hasteGear.items[0].id,'AF_LW_SPE_STRN_10');
assert.ok(hasteGear.items[0].matchEffects[0].scope.includes('limited'));
const reraise=(await api('/equipment-search?effect=auto%20revive')).items;
assert.ok(reraise.some(row=>row.name==='Zombie Mask'));
const maxi=(await api('/equipment-search?q=maximillian&effect=physical%20damage%20reduction&scope=conditional')).items.find(row=>row.name==='Maximillian +1');
assert.ok(maxi.matchEffects.some(x=>x.value===12&&x.percent));
const filteredCatalog=JSON.parse(await get('/equipment?view=results&effect=Removes%20Haste'));
assert.match(filteredCatalog.html,/Lion’s Fang[\s\S]*Removes Haste on hit/);
assert.doesNotMatch(filteredCatalog.html,/Maximillian/);
const gradeView=async (name,grade='')=>JSON.parse(await get('/equipment?'+new URLSearchParams({view:'results',q:name,...(grade?{upgrade:grade}:{})}))).html;
const grades=(html)=>[...html.matchAll(/href="\/equipment\/([^"?]+)(?:\?[^"]*)?"/g)].map(([,id])=>id);
assert.deepEqual(grades(await gradeView('Buster Sword')).sort(),['AF_FF7R_BSW_000_5','AF_FF7_BSW_000_6']);
assert.deepEqual(grades(await gradeView('Maximillian')),['AF_LW_ARM_039_1']);
assert.deepEqual(grades(await gradeView('Maximillian','6')),['AF_LW_ARM_039_1']);
assert.deepEqual(grades(await gradeView('Buster Sword','1')).sort(),['AF_FF7R_BSW_000_1','AF_FF7_BSW_000_1']);
assert.ok(grades(await gradeView('Buster Sword','all')).includes('AF_FF7R_BSW_000_5'));
assert.ok(grades(await gradeView('Buster Sword','all')).includes('AF_FF7_BSW_000'));
assert.deepEqual(grades(await gradeView("Lion’s Fang")),['AF_LW_SPE_STRN_10']);
assert.match(await get('/equipment'),/<select name="upgrade" data-filter-default="6"><option value="6" selected>Highest available upgrade.*?<option value="all">All/);
assert.match(await get('/equipment?upgrade=all'),/<option value="all" selected>All/);
const fullArmor=JSON.parse(await get('/equipment?view=results&category=armor&upgrade=all'));
assert.doesNotMatch(fullArmor.html,/data-gear-page|Page 2 of/);
assert.match(fullArmor.html,/id="equipment-category-armor"/);
assert.ok(grades(fullArmor.html).length>36);
assert.equal(grades(fullArmor.html).length,Number(fullArmor.summary.split(' ')[0].replaceAll(',','')));
assert.match(fullArmor.html,/class="card workshop-item equipment-tile"[\s\S]*class="equipment-tile-art"/);
const missingGear=await gradeView('nothing-has-this-name');
assert.match(missingGear,/No equipment matches[\s\S]*Search all upgrades[\s\S]*href="\/equipment">Reset filters/);
assert.match(filteredCatalog.html,/Removes Haste on hit <small>Conditional bestowed<\/small>/);

assert.match(await get('/equipment/AF_FF7_BSW_000'),/Buster Sword/);
assert.ok((await api('/equipment-search?q=Maximillian')).items.some(item=>item.id==='AF_LW_ARM_039'));
assert.deepEqual((await api('/equipment-search?q=Maximillian&upgrade=6')).items,[]);
const armorPicker=JSON.parse(await get('/pages/un-lw-p-strn-10?statsView=choices&slot=gear2'));
assert.equal(armorPicker.params.upgrade,'6');
assert.match(armorPicker.controls,/<select name="upgrade"><option value="6" selected>Highest available upgrade.*?<option value="all">All/);
assert.equal(armorPicker.items.find(item=>item.id==='AF_LW_ARM_039_1')?.preferredUpgrade,true);
assert.equal(armorPicker.items.find(item=>item.id==='AF_LW_ARM_039')?.preferredUpgrade,false);
const gearClient=(await readFile(new URL('../worker/lookup-text.js',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../worker/equipment-search.js',import.meta.url),'utf8'));
const clientFilter=grade=>JSON.parse(runInNewContext(gearClient+
  '\nJSON.stringify(gearFind(items,{q:"Maximillian",upgrade:grade}).map(item=>item.id))', {items:armorPicker.items,grade}));
assert.deepEqual(clientFilter('6'),['AF_LW_ARM_039_1']);
assert.deepEqual(clientFilter('all'),['AF_LW_ARM_039','AF_LW_ARM_039_1']);
const signedGear=JSON.parse(runInNewContext(gearClient+
  '\nJSON.stringify(gearFind(items,{effect:"Slash-Attack +15"}).map(item=>item.id))',
  {items:[{id:'right',name:'A',effects:[{name:'Slash Attack',value:15,scope:[]}]},{id:'wrong',name:'B',effects:[{name:'Slash Attack',value:150,scope:[]}]}]}));
assert.deepEqual(signedGear,['right']);
const missingSorted=JSON.parse(runInNewContext(gearClient+
  '\nJSON.stringify(gearFind(items,{sort:"avd",order:"desc"}).map(item=>item.id))',
  {items:[{id:'missing',name:'A',statValues:{}},{id:'negative',name:'B',statValues:{avd:-3}}]}));
assert.deepEqual(missingSorted,['negative','missing']);
assert.match(await get('/equipment'),/name="min" data-stat-minimum[^>]* disabled/);
assert.match(await get('/equipment/AF_SWO_LW_LILS_1'),/data-catalog-try="\{&quot;id&quot;:&quot;AF_SWO_LW_LILS_1&quot;[^"]*&quot;field&quot;:&quot;gear3&quot;/);
assert.match(JSON.parse(await get('/espers?view=results&q=healing+chocobo')).html,/Chocobo&#39;s Healing/);
assert.doesNotMatch(await gradeView('cosmetic','all'),/cosmetic:\s/i);
assert.match(await get('/cosmetics?q=Lion+Blade'),/Artwork only[\s\S]*Lion Blade/);
const arcadia=await get('/equipment/AF_GUN_LW_LATH_2');
assert.match(arcadia,/<h1>Arcadia Gun<\/h1>/);
assert.match(arcadia,/data-catalog-try="\{&quot;id&quot;:&quot;AF_GUN_LW_LATH_2&quot;[^"]*&quot;field&quot;:&quot;gear3&quot;[\s\S]*Trust Master Reward/);
const jobGroupQuery=(values,logic='and',q='')=>{
  const params=new URLSearchParams({view:'results',jobLogic:logic,q});
  for(const group of values)params.append('jobGroup',group);
  return '/vision-cards?'+params;
};
const spearDaggerKatana=['Spear','Dagger / Ninja Blade','Katana'];
const sharedVC=JSON.parse(await get(jobGroupQuery(spearDaggerKatana,'and','Runaway Curiosity')));
assert.match(sharedVC.html,/Runaway Curiosity/);
assert.doesNotMatch(JSON.parse(await get(jobGroupQuery(['Spear','Gun'],'and','Runaway Curiosity'))).html,/Runaway Curiosity/);
assert.match(JSON.parse(await get(jobGroupQuery(['Spear','Gun'],'or','Runaway Curiosity'))).html,/Runaway Curiosity/);
const darkAnimaTiles=JSON.parse(await get('/vision-cards?view=results&q=Pitch-Black+Chains+of+Grudge'));
assert.match(darkAnimaTiles.html,/<h3 class="vc-tile-name" aria-label="Pitch-Black Chains of Grudge: Dark Anima"[^>]*>Pitch-Black Chains of Grudge: Dark Anima<\/h3>/);
assert.match(await get('/vision-cards/VC_LW_ANIM_01'),/<h1>Pitch-Black Chains of Grudge: Dark Anima<\/h1>/);
assert.match(sharedVC.html,/vc-party-badges[\s\S]*job-group-/);
assert.doesNotMatch(await gradeView('Lion Fang','all'),/vc-party-badges/);
const jobsPanel=await get('/vision-cards?jobGroup=Spear&jobGroup=Katana&jobLogic=or');
assert.match(jobsPanel,/type="checkbox" name="jobGroup" value="Spear" aria-label="Spear" checked/);
assert.match(jobsPanel,/type="checkbox" name="jobGroup" value="Katana" aria-label="Katana" checked/);
assert.match(jobsPanel,/type="radio" name="jobLogic" value="or"[^>]* checked/);
assert.match(arcadia,/equipment-lapswpn_gun_008\.webp/);
assert.doesNotMatch(arcadia,/<h1>Cosmetic:/);
assert.doesNotMatch(JSON.parse(await get('/cosmetics?view=results&q=Arcadia')).html,/Arcadia Gun/);
assert.match(JSON.parse(await get('/cosmetics?view=results&q=Oldoan')).html,/Oldoan Sword/);
const defaultGear=JSON.parse(await get('/equipment?view=results'));
for(const chunk of defaultGear.html.split('<section class="reference-result-group').slice(1)){
  const ranks=[...chunk.matchAll(/<p>(UR|MR|SR|R|N) · (Weapon|Armor|Accessory|TMR|Other)/g)]
    .map(match=>['N','R','SR','MR','UR'].indexOf(match[1]));
  assert.deepEqual(ranks,[...ranks].sort((a,b)=>b-a));
}

for(const [id,label] of [['AF_GUN_FF7R_ELNA_2','Elena Specific Weapon'],['AF_BSW_LW_RAIN_2','For Rain'],['AF_KAT_LW_LSWL_2','For Lasswell'],['AF_SWO_LW_FRVA_2','For Fryevia']]){
  const result=await worker.fetch(new Request('https://workshop.test/equipment/'+id),{DB:db});
  assert.equal(result.status,303,id);
  assert.equal(result.headers.get('Location'),'/cosmetics?q='+encodeURIComponent(label));
  assert.ok((await gradeView(label,'all')).indexOf(id)<0,id+' is not equipment');
}
const cosmeticRedirect=await worker.fetch(new Request('https://workshop.test/equipment/AF_BSW_LW_STRN_2'),{DB:db});
assert.equal(cosmeticRedirect.status,303);
assert.match(cosmeticRedirect.headers.get('Location'),/^\/cosmetics\?q=Lion%20Blade$/);
const defaultBuilder=await worker.fetch(new Request('https://workshop.test/unit-builder'),{DB:db});
assert.equal(defaultBuilder.status,303);
assert.equal(defaultBuilder.headers.get('Location'),'/party-formation');
const emptyParty=await get('/unit-builder?style=calc');
assert.equal((emptyParty.match(/<details class="team-loadout">/g)||[]).length,5);
assert.match(emptyParty,/name="gear3" type="search" list="team-tmr"/);
assert.match(emptyParty,/role="status" data-party-pick-status/);
assert.doesNotMatch(emptyParty,/class="button client-enamel team-browse"/);
assert.match(emptyParty,/class="party-picker-label"[^>]*data-party-pick="gear3"/);
assert.match(emptyParty,/class="party-picker-fallback"[^>]*>TMR<\/span>/);
assert.match(formationPage,/class="button client-enamel team-browse"/);
const compactGear=await get('/unit-builder?unit=UN_LW_P_BELL&gear1=AF_LW_DAG_020_1');
assert.match(compactGear,/<div class="party-compact-input"><label><input name="gear1"[^>]+aria-label="Equipment 1 for Unit 1"[^>]*><small data-party-equipped-type[^>]*>[^<]*<\/small><\/label><button[^>]+data-party-remove-field="gear1"[^>]*>×<\/button><\/div>/);
assert.match(emptyParty,/data-party-pick="gear3"[^>]* hidden>/);
assert.match(emptyParty,/type="checkbox" name="gear-upgrade" value="all"/);
assert.match(build,/data-party-unit-thumb="1"[^>]*><img[^>]+src="\/art\//);
assert.match(emptyParty,/data-team-clear="1"[^>]* hidden>×/);
const elderStatus=async(card,rank='')=>(JSON.parse(await get('/unit-builder?view=party-stats&unit=UN_LW_P_STRN_10&card2='+card+'&sub-rank='+rank))).subSlots[0];
assert.deepEqual(await elderStatus('VC_LW_GLEM'),{eligible:true,elder:true});
assert.deepEqual(await elderStatus('VC_LW_GLEM','standard'),{eligible:true,elder:false});
assert.deepEqual(await elderStatus('VC_LW_BELL','elder'),{eligible:false,elder:false});
assert.doesNotMatch(emptyParty,/data-party-elder=/);
const elderParty=new URLSearchParams({unit:'UN_LW_P_STRN_10',card2:'VC_LW_GLEM','sub-rank':'standard',
  'p2-unit':'UN_LW_P_BELL','p2-card2':'VC_LW_IFRT','p3-unit':'UN_LW_P_JEDN_04','p3-card2':'VC_LW_BELL','elder-awoken':'1'});
for(const view of ['unit-builder','party-formation']){
  const on=JSON.parse(await get('/'+view+'?view=party-stats&'+elderParty));
  assert.deepEqual(on.subSlots.map(s=>s.elder),[true,true,false]);
  const off=JSON.parse(await get('/'+view+'?view=party-stats&'+new URLSearchParams({...Object.fromEntries(elderParty),'elder-awoken':'0'})));
  assert.deepEqual(off.subSlots.map(s=>s.elder),[false,false,false]);
}
const legacyElder=new URLSearchParams({unit:'UN_LW_P_STRN_10',card2:'VC_LW_JEDN_01','sub-rank':'standard'});
const legacyElderMarkup=await get('/unit-builder?'+legacyElder);
assert.match(legacyElderMarkup,/data-party-elder-awoken data-elder-mixed aria-checked="mixed"/);
assert.doesNotMatch(legacyElderMarkup,/data-formation-elder-awoken/);
assert.equal(JSON.parse(await get('/unit-builder?view=party-stats&'+legacyElder)).elderRankMixed,true);
legacyElder.set('elder-awoken','1');
assert.equal(JSON.parse(await get('/unit-builder?view=party-stats&'+legacyElder)).elderRankMixed,false);
elderParty.set('elder-awoken','0');
const elderBuild=await (await makePortable(elderParty)).json();
assert.equal(elderBuild.elderAwoken,false);
const elderImport=await partyRequest('/unit-builder/import',{method:'POST',body:JSON.stringify(elderBuild)});
assert.equal(elderImport.status,200);
assert.match((await elderImport.json()).path,/elder-awoken=0/);

assert.doesNotMatch(emptyParty,/Cosmetic:/);
const partyPicks=async params=>JSON.parse(await get('/unit-builder?view=party-picks&'+new URLSearchParams(params)));
for(const wording of ["lion'",'lion’',"lion's",'lion’s','lionʼs','LIONS FANG']){
  const picks=await partyPicks({slot:'gear1','for-unit':'un-lw-p-strn-10',q:wording});
  assert.ok(picks.items.some(row=>row.name==='Lion’s Fang'),wording);
  assert.ok((await gradeView(wording)).includes('AF_LW_SPE_STRN_10'),wording);
}
const typedFang=JSON.parse(await get('/unit-builder?view=party-stats&unit=un-lw-p-strn-10&gear1=Lions+Fang'));
assert.match(typedFang.sharePath,/gear1=AF_LW_SPE_STRN_10/);

assert.equal((await partyPicks({slot:'gear1',q:'cosmetic','gear-upgrade':'all',scope:'all'})).total,0);
assert.ok((await partyPicks({slot:'gear3','for-unit':'UN_LW_P_LATH',q:'Arcadia Gun'})).items.some(row=>row.name==='Arcadia Gun'));
assert.equal((await partyPicks({slot:'gear1',q:'Arcadia Gun',scope:'all','gear-upgrade':'all'})).total,0);
assert.equal((await partyPicks({slot:'gear3',q:'Oldoan Sword',scope:'all','gear-upgrade':'all'})).total,0);

const blockedCosmetic=await worker.fetch(new Request('https://workshop.test/unit-builder?view=party-export&unit=UN_LW_P_STRN_10&gear1=AF_BSW_LW_STRN_2'),{DB:db});
assert.equal(blockedCosmetic.status,400);
for(const q of ['Elena Specific Weapon','For Rain','For Lasswell','For Fryevia','FFT Agrias']){
  for(const slot of ['gear1','gear2','gear3'])
    assert.equal((await partyPicks({slot,q,'gear-upgrade':'all',scope:'all'})).total,0,q+' '+slot);
}
const demoness=await partyPicks({slot:'gear1',q:'Records of the Demoness','gear-upgrade':'all',scope:'all'});
assert.ok(demoness.items.some(x=>x.name==='Records of the Demoness +6'));
assert.ok(demoness.items.filter(x=>x.name==='Records of the Demoness').length===1);
assert.doesNotMatch(await get('/pages/un-ff7r-p-elna?statsView=choices&slot=gear1'),/AF_GUN_FF7R_ELNA_2/);
const badCosmeticImport=structuredClone(portable);
badCosmeticImport.members[0].loadout.gear1='AF_GUN_FF7R_ELNA_2';
assert.equal((await restoreParty(badCosmeticImport)).status,400);
await post('/api/v1/party-preview',{members:[{unit:'UN_FF7R_P_ELNA',gear1:'AF_GUN_FF7R_ELNA_2'}]},400);
const partyUnitPicks=await partyPicks({slot:'unit',q:'blade sterne'});
assert.ok(partyUnitPicks.items.some(item=>/Sterne/i.test(item.name)));
assert.ok(partyUnitPicks.items.some(item=>item.art?.startsWith('/art/')));
const sterneDefault=partyUnitPicks.items.find(item=>item.name.includes('the Lion'));
assert.deepEqual(sterneDefault.defaultSupports.map(row=>row.id),['SK_LW_STRN_10_P_1','SK_LW_STRN_10_P_2']);
assert.equal(sterneDefault.defaultCombat.subjob.id,'JB_LW_STRN_10');
assert.equal(sterneDefault.defaultCombat.reaction.id,'SK_LW_STRN_10_R_1');
const belleDefault=(await partyPicks({slot:'unit',q:'Belle'})).items.find(item=>item.name==='Belle');
assert.deepEqual(belleDefault.defaultSupports.map(row=>row.id),['SK_LW_EC_BELL_C_02B','SK_LW_BELL_P_2']);
assert.equal(belleDefault.defaultCombat.subjob.id,'JB_LW_BELL');
assert.equal(belleDefault.defaultCombat.reaction.id,'SK_LW_BELL_R_1');

const ignisDefault=(await partyPicks({slot:'unit',q:'Ignis'})).items.find(item=>item.name==='Ignis');
assert.deepEqual(ignisDefault.defaultSupports.map(row=>row.id),['SK_FF15_IGNS_P_1']);
const unassignedSupport=JSON.parse(await get('/unit-builder?view=party-stats&unit=UN_LW_P_STRN_10&support1=SK_LW_MDA_P_1'));
assert.deepEqual(unassignedSupport.supportSlots[0].selected,['SK_LW_MDA_P_1','']);
const aerithAbilitySet=JSON.parse(await get('/unit-builder?view=party-stats&unit=UN_FF7_P_AERT'));
const aerithChoices=aerithAbilitySet.supportSlots[0].choices.sort((a,b)=>a.pickerOrder-b.pickerOrder);
assert.deepEqual(aerithChoices.map(row=>row.name.replace(/‑/g,'-')),['Null CT Changes','Speed Cast','Water-Enhancing Rune','Sharp Mind','Leaf House Favorite','Midgar Flower Peddler']);
assert.deepEqual(aerithChoices.map(row=>row.maxLevel),[1,1,20,20,20,20]);

const catalogIds=html=>new Set(Array.from(html.matchAll(/href="\/equipment\/(AF_[A-Za-z0-9_]+)(?:\?[^"]*)?"/g),m=>m[1]));
for(const upgrade of ['6','all']){
  const eq=JSON.parse(await get('/equipment?view=results&upgrade='+upgrade));
  const ids=catalogIds(eq.html);
  const gear=await partyPicks({slot:'gear1','gear-upgrade':upgrade,scope:'all'});
  const tmr=await partyPicks({slot:'gear3','gear-upgrade':upgrade,scope:'all'});
  assert.equal(ids.size,gear.total+tmr.total);
  assert(gear.items.every(item=>ids.has(item.id)));
  assert(tmr.items.every(item=>ids.has(item.id)));
  assert.doesNotMatch(eq.html,/AF_LW_SWO_INIT/);
}
assert.match(await get('/equipment'),/2,775 equippable records/);
assert.match(await get('/equipment/AF_SWO_LW_LILS_1'),/<h2>Max recorded stats<\/h2>/);
assert.match(clientScript,/function renderObservedTmrEditor/);
assert.match(build,/data-party-pick-gear-controls hidden/);
assert.match(build,/<h2 id="party-pick-title">[^<]+<\/h2><div class="picker-title-actions"><button[^>]+data-party-picker-remove hidden>Remove selection<\/button><form method="dialog">/);
for(const field of ['gear1','gear2','gear3','esper','card1','card2']){
  assert.match(build,new RegExp('data-party-remove-field="'+field+'"'));
  assert.match(profile,new RegExp('data-stat-slot-remove="'+field+'"'));
}
assert.match(commanderFormation,/data-commander-picker-clear hidden>× Remove selection/);

assert.doesNotMatch(build,/<summary>Exact equipment stats/);
assert.match(formationPage,/class="formation-unit-heading"><small>Unit 1<\/small><img class="formation-nameplate-rarity"[^>]*><span class="formation-unit-name">[^<]+<\/span><span class="formation-nameplate-badges"><img class="formation-nameplate-element"[^>]*><span class="formation-nameplate-jobs">/);
assert.doesNotMatch(formationPage,/class="formation-badge-row"/);
assert.match(formationPage, /<h3>Equipment<\/h3><\/div><ul class="formation-slots" aria-label="Equipment">/);
const formationTileMarkup=[...formationPage.matchAll(/<button[^>]+class="formation-slot-action"[^>]*>([\s\S]*?)<\/button>/g)].map(match=>match[1]);
assert.equal(formationTileMarkup.length,18);
assert.deepEqual(formationTileMarkup.map(html=>html.match(/<small>([^<]+)<\/small>/)?.[1]||''),Array.from({length:3},()=>['','','','Esper','Main Card','Sub Card']).flat());
assert.doesNotMatch(formationTileMarkup.join(' '),/formation-slot-name|Not equipped/);
assert.match(formationTileMarkup.join(' '), /class="formation-slot-empty formation-slot-unfilled" aria-hidden="true">\+<\/span>/);
assert.doesNotMatch(formationTileMarkup.join(' '), /class="formation-slot-empty" aria-hidden="true">—<\/span>/);
const eligiblePicks=await partyPicks({slot:'gear1','for-unit':'UN_LW_P_STRN_10','gear-upgrade':'all'});
const legacyScopePicks=await partyPicks({slot:'gear1','for-unit':'UN_LW_P_STRN_10','gear-upgrade':'all',scope:'all'});
assert.ok(eligiblePicks.filtered);
assert.deepEqual(legacyScopePicks,eligiblePicks,'legacy show-other-jobs flag cannot bypass equipment eligibility');
assert.ok((await partyPicks({slot:'gear3'})).items.every(item=>/^Trust Master Reward(?: · |$)/.test(item.detail)));
assert.equal((await partyPicks({slot:'gear3',q:'Maximillian'})).total,0);
assert.match(await get('/unit-builder?p2-unit=UN_LW_P_STRN_10&p2-gear1=garbage'),/aria-describedby="party-error-p2-gear1"[\s\S]*id="party-error-p2-gear1">Choose a listed/);
const builderGrades=await get('/unit-builder?unit=UN_LW_P_STRN_10&gear2=AF_LW_ARM_039');
assert.match(builderGrades,/<input name="gear2" type="search" list="team-equipment" data-team-equipment value="Maximillian"/);

const liveParty=JSON.parse(await get('/unit-builder?view=party-stats&inspect=1&p2-unit=UN_LW_P_STRN_10&p2-gear1=garbage&gear2=Maximillian'));
assert.equal(liveParty.inspect,2);
assert.match(liveParty.inspectOptions[1][1],/Unit 2 · .*Sterne/);
assert.deepEqual(liveParty.invalid,['p2-gear1']);
assert.equal(new URL(liveParty.clearPaths[1],'https://workshop.test').searchParams.get('gear2'),'Maximillian');
assert.ok(!liveParty.clearPaths[1].includes('p2-'));
assert.equal(new URL(liveParty.sharePath,'https://workshop.test').searchParams.get('gear2'),'AF_LW_ARM_039');
const partyWithMistake=await get('/unit-builder?p2-unit=UN_LW_P_STRN_10&p2-gear1=garbage');
assert.match(partyWithMistake,/<input name="p2-gear1"[^>]*aria-invalid="true"/);
assert.match(partyWithMistake,/<a class="team-clear-member" data-team-clear="2" href="\/unit-builder" aria-label="Clear Unit 2"[^>]*>×/);
assert.match(partyWithMistake,/<button type="button"[^>]*data-party-copy[^>]*>Copy party link/);
assert.match(profile,/data-stat-picker-summary hidden[\s\S]*data-stat-reset-filters hidden[\s\S]*data-stat-more hidden/);

const suggestions=JSON.parse(builderGrades.match(/data-party-choice-data>([^<]+)</)[1]).equipment;
assert.ok(suggestions.some(row=>row[1]==='Maximillian +1'&&row[3]===1));
assert.ok(suggestions.some(row=>row[1]==='Maximillian'&&row[3]===0));
assert.match(builderGrades,/<datalist id="team-equipment-all"><\/datalist>/);
assert.match(await get('/unit-builder?gear-upgrade=all'),/<input name="gear2" type="search" list="team-equipment-all"/);
for(const [name,maxId] of [['Carnwennan','AF_LW_DAG_020_5'],['Engine Blade','AF_FF15_SWO_000_5'],['Yaksha Falling-Leaf Blade','AF_LW_KAT_025_5']]){
  assert.deepEqual(grades(await gradeView(name)),[maxId],name+' only exposes its highest upgrade');
  assert.deepEqual((await partyPicks({slot:'gear1',q:name,scope:'all'})).items.map(row=>row.id),[maxId]);
  assert.ok(grades(await gradeView(name,'all')).includes(maxId.replace(/_5$/,'_1')));
}
assert.match(await get('/unit-builder?unit=UN_LW_P_BELL&gear1=AF_LW_DAG_020_1'),/value="Carnwennan \+1"/);
console.log('Equipment: highest available upgrade, all variants, TMR AGI order, and preserved exact lookups passed.');

const vcPicker=JSON.parse(await get('/pages/un-lw-p-strn-10?statsView=choices&slot=card1'));
assert.match(vcPicker.controls,/Party ability|Bestowed on wearer/);
assert.match(vcPicker.controls,/Element restriction[\s\S]*Job restriction[\s\S]*Main job only/);
assert.doesNotMatch(vcPicker.controls,/value="jmp"|value="mov"/);
const darkBahamut=vcPicker.items.find(i=>i.id==='VC_LW_BAHM_01');
assert.ok(darkBahamut.effects.some(r=>r.scope.includes('bestowed')&&r.elementIds.includes(8)));
const mainParty=(await api('/vision-card-search?scope=party&effect=area%20attack%20res&job=JB_LW_STRN_10&mainOnly=1')).items;
assert.ok(mainParty.some(i=>i.id==='VC_LW_LEOFAM'));
assert.ok(mainParty.every(i=>i.matchEffects.every(row=>row.scope.includes('party')&&row.mainJobs.includes('JB_LW_STRN_10'))));
const lightBestowed=(await api('/vision-card-search?q=dragon%20king&element=7&scope=bestowed')).items;
assert.ok(lightBestowed.some(i=>i.id==='VC_LW_BAHM'));
assert.ok(!(await api('/vision-card-search?q=dragon%20king&element=8&scope=bestowed')).items.some(i=>i.id==='VC_LW_BAHM'));
const latestMaster=(await api('/mastery-abilities/un-lw-p-strn-10')).latest;
assert.equal(latestMaster.abilityId,'SK_MA_LW_STRN_10_3');
assert.ok(latestMaster.groups.find(row=>row.scope==='Proximity-based').values.every(value=>value.includes('2–6 panels')));
assert.ok(latestMaster.groups.find(row=>row.scope==='Self').values.includes('AP Consumption (−20%)'));
assert.doesNotMatch(profile,/<summary>(?:Ability notes|Game records|Source job IDs|Record source)/);
assert.doesNotMatch(profile,/<div class="ability-notes">/);
assert.match(latestMaster.sourceRecords[0].id,/^BUFF_/);
const kokushin=attackRow(profile,'Forbidden Art: Kokushin');
assert.match(kokushin,/Before damage[\s\S]*removes Shell[\s\S]*destroys damage barriers[\s\S]*On hit/i);
assert.match(kokushin,/destroys Magic Spikes/i);
assert.match(kokushin,/removes Magic Damage Reduction for Wider Attack Area/i);
assert.doesNotMatch(kokushin,/Remove All Buffs seal flag/);
assert.doesNotMatch(kokushin,/seals Remove All Buffs/i);
assert.match(kokushin,/Pierce damage \(240% modifier\)/);
assert.match(kokushin,/nullifies Remove All Buffs \(2 times\)/i);
assert.match(kokushin,/AP Auto-Restore[\s\S]*for 4 turns/i);
assert.doesNotMatch(kokushin,/<dd>Shell|AP Auto-Restore \+30%/);
assert.match(profile,/Pierce damage \(165% modifier\)/);
assert.equal((await api('/abilities/SK_LB_LW_STRN_10_B')).damageModifier,240);
assert.equal((await api('/abilities/SK_LW_EC_STRN_10_C_01_B')).damageModifier,165);
assert.equal((await api('/abilities/SK_LW_STRN_10_S_4')).damageModifier,null);
assert.doesNotMatch(profile,/modifier \(65% recorded\)/);
assert.doesNotMatch(await get('/archive.css'),/html:has\(body\.workshop-client \.unit-canvas\.wotv-report\.client-frame\)[^{]*\{[^}]*overflow:\s*(?:clip|hidden)/,'A dossier must not lock the document scroll');
console.log('Vision Card recipients, explicit record restrictions, master and action record projections passed.');

const artMeta=JSON.parse(await readFile(new URL('../worker/catalog-art.json',import.meta.url),'utf8'));
const equipmentIcon=artMeta.ids.equipment.AF_LW_SWO_002;
const visionIcon=artMeta.ids['vision-cards'].VC_LW_VKTR;
assert.equal(equipmentIcon,'equipment-lapswpn_swo_002.webp');
assert.equal(visionIcon,'vc-lapsvktr.webp');
for(const [path,icon] of [['/equipment/AF_LW_SWO_002',equipmentIcon],['/vision-cards/VC_LW_VKTR',visionIcon]]) {
  assert.ok((await get(path)).includes('/art/'+icon));
  const response=await worker.fetch(new Request('https://workshop.test/art/'+icon),{DB:db});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'image/webp');
  assert.equal(Buffer.from(await response.arrayBuffer()).toString('ascii',8,12),'WEBP');
}
const referenceArt=JSON.parse(await readFile(new URL('../worker/vc-reference-art.json',import.meta.url),'utf8'));
assert.deepEqual(Object.keys(referenceArt).sort(),Object.keys(artMeta.ids['vision-cards']).sort());
const blackDragonRef=await get('/vision-cards?view=results&q=Black+Dragon');
assert.ok(blackDragonRef.includes('/art/'+referenceArt.VC_LW_BLDG),'Black Dragon Vision Card reference uses full-art thumbnail');
assert.ok(!blackDragonRef.includes('/art/vc-lapsbldg.webp'),'Vision Card reference no longer upscales its legacy icon');
const artBytes=async file=>Buffer.from(await (await worker.fetch(new Request('https://workshop.test/art/'+file),{DB:db})).arrayBuffer());
function webpSize(bytes){
  const format=bytes.toString('ascii',12,16);
  if(format==='VP8X')return [1+bytes.readUIntLE(24,3),1+bytes.readUIntLE(27,3)];
  if(format==='VP8 ')return [bytes.readUInt16LE(26)&0x3fff,bytes.readUInt16LE(28)&0x3fff];
  if(format==='VP8L'){
    const dimensions=bytes.readUInt32LE(21);
    return [1+(dimensions&0x3fff),1+((dimensions>>>14)&0x3fff)];
  }
  throw Error('Unexpected WebP chunk: '+format);
}
const blackDragonCardArt=await artBytes(referenceArt.VC_LW_BLDG);
const blackDragonEsperArt=await artBytes('esper-archive-un-lw-s-bldg.webp');
assert.deepEqual(webpSize(blackDragonCardArt),[224,224]);
assert.deepEqual(webpSize(blackDragonEsperArt),[192,192]);
assert.notDeepEqual(blackDragonCardArt,blackDragonEsperArt);
console.log('Exact equipment and card artwork, inline notes, and private record lookups passed.');

assert.match(standardUnit,/href="\/units\?q=Samurai"/);
assert.match(standardUnit,/id="ability-yorha-annihilation-dance"/);
const effectGuide=await get('/effects-guide');
assert.match(effectGuide,/id="remove-all-buffs"/);
assert.match(effectGuide,/<h1>Effects Guide<\/h1>/);
assert.match(effectGuide,/class="effect-guide-group-total">\d+<\/small>/);
assert.match(effectGuide,/href="\/effects-guide\?category=beneficial-statuses#effects-category-beneficial-statuses">Beneficial statuses <span>\d+<\/span>/);
const hasteGuide=await get('/effects-guide?q=Haste&category=beneficial-statuses');
assert.match(hasteGuide,/<div class="effect-guide-grid"><article class="effect-guide-card" id="haste">/);
const hasteLink=hasteGuide.match(/aria-label="Link to Haste" href="([^"]+)"/)?.[1];
assert.ok(hasteLink?.endsWith('#haste'));
assert.match(await get(hasteLink.replaceAll('&amp;','&')),/id="haste"/);

assert.match(effectGuide,/data-effect-guide-results[\s\S]*Beneficial statuses[\s\S]*Harmful statuses[\s\S]*Offensive ability effects[\s\S]*Defensive ability effects/);
const immortalGuide=JSON.parse(await get('/effects-guide?view=results&q=immortal'));
assert.equal(immortalGuide.summary,'2 effects found');
assert.match(immortalGuide.html,/id="courage"[\s\S]*id="reraise"/);
assert.doesNotMatch(immortalGuide.html,/Fatal-hit survival &amp; revival/);
const areaRes=JSON.parse(await get('/effects-guide?view=results&q=Area+Attack+Res&category=attack-resistances'));
assert.match(areaRes.html,/Attack Resistances[\s\S]*Resistance to attacks that affect an area/);
assert.match(areaRes.html,/effect-guide-record-tags[^>]*><span>\d+ units/);
assert.match(effectGuide,/id="effects-category-elemental-resistances"/);
const speciesGuide=JSON.parse(await get('/effects-guide?view=results&category=species-killers'));
assert.match(speciesGuide.html,/Species Killers[\s\S]*Man Eater/);
assert.doesNotMatch(speciesGuide.html,/<h3>Species Killer \(Unspecified/);
assert.match(speciesGuide.html,/<h3>Species Killer<\/h3>/);
assert.doesNotMatch(speciesGuide.html,/<h3>(?:Fire Eater|Leonis Killer|[?]{3} Killer)/);
assert.doesNotMatch(effectGuide,/<h3>\?\?\? Killer/);
assert.match(effectGuide,/id="effects-category-evasion"/);
assert.match(effectGuide,/id="effects-category-damage-reduction"/);
assert.doesNotMatch(effectGuide,/Browse all|aria-label="Effect pages"/);
const guideArchive=JSON.parse(await readFile(new URL('../worker/effects-guide-data.json',import.meta.url),'utf8'));
assert.equal((effectGuide.match(/<article class="effect-guide-card(?: effect-guide-index-entry)?"/g)||[]).length,guideArchive.guideCount);
assert.ok(guideArchive.categories.every(([,rows])=>rows.every(([name,,,,,,provenance])=>!(/^(?:Ally|Enemy|Self|Target|Cost Limit):/i.test(name))&&provenance.count>0)));

assert.match(await get('/effects-guide?q=__not_an_effect__'),/No effects match/);
assert.doesNotMatch(await get('/effects-guide?q=%3Cx-wotv-test%3E'),/<x-wotv-test>/);
for(const path of ['/equipment','/vision-cards','/espers','/effects-guide'])
  {
    const referencePage=await get(path);
    assert.match(referencePage,/<body class="workshop-shell workshop-reference">/,path);
    if(path==='/effects-guide')assert.match(referencePage,/data-live-filters data-reference-filters[\s\S]*effect-guide-primary-controls[\s\S]*name="category"[\s\S]*name="source"/,path);
    else assert.match(referencePage,/data-live-filters data-reference-filters[\s\S]*<details class="[^"]*gear-filters[^"]*" open>/,path);
    assert.match(referencePage,/data-filter-clear[\s\S]*data-roster-results/,path);
  }

assert.equal((await api('/unit-stats/un-nier-p-n2tb')).signatureWeapon,null);
const exactUnit=await api('/units/un-lw-p-strn-10');
assert.equal(exactUnit.archive.sourceSha256,(await api('/revision')).snapshot.sourceSha256);
assert.ok(exactUnit.archive.jobs[0].id.startsWith('JB_'));

const esperPicker=JSON.parse(await get(statsPage+'?statsView=choices&slot=esper'));
assert.equal(esperPicker.items.length,81);
assert.equal(esperPicker.items.filter(x=>x.icon).length,81);
const esperArchiveIcon=id=>'esper-archive-'+id.toLowerCase().replaceAll('_','-')+'.webp';
// Formation crops the archive padding; the reference catalog and picker retain it.
const filledFormation=await get('/party-formation?unit=un-lw-p-strn-10&esper=UN_LW_S_BLDG');
assert.match(filledFormation, /data-party-formation-field="esper"[^>]*><img src="\/art\/formation-esper-un-lw-s-bldg\.webp"/);
for(const {id} of esperPicker.items) {
  const path='/art/'+esperArchiveIcon(id).replace('esper-archive-','formation-esper-');
  const response=await worker.fetch(new Request('https://workshop.test'+path),{DB:db});
  assert.equal(response.status,200,path);
  assert.equal(response.headers.get('content-type'),'image/webp',path);
}

for(const id of ['UN_LW_S_ARMN_01','UN_LW_S_ARMN_03','UN_FF01_S_WRMC','UN_FFT_S_CHCB_01','UN_FF4_S_DMNW','UN_LW_S_IFRT_01','UN_LW_S_BLDG']) {
  const icon=esperArchiveIcon(id);
  assert.equal(esperPicker.items.find(x=>x.id===id).icon,'/art/'+icon);
  assert.ok((await get('/espers/'+id)).includes('/art/'+icon));
  const response=await worker.fetch(new Request('https://workshop.test/art/'+icon),{DB:db});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'image/webp');
}
assert.doesNotMatch(profile,/<img src="\/art\/lions-fang.png" width="96"/);
assert.equal((await statsLab({})).slots.find(x=>x.field==='gear1').icon,'/art/lions-fang.png');
assert.equal(esperPicker.items.find(x=>x.id==='UN_LW_S_MDEN').icon,'/art/'+esperArchiveIcon('UN_LW_S_MDEN'));
assert.equal((await statsLab({'stat-esper':'UN_LW_S_MDEN'})).slots.find(x=>x.field==='esper').icon,'/art/'+esperArchiveIcon('UN_LW_S_MDEN'));
assert.equal(vcPicker.items.find(x=>x.id==='VC_LW_VKTR').icon,'/art/vc-lapsvktr.webp');
assert.match(await get('/archive.css'),/\.stat-picker-options \.loadout-art-mat[\s\S]*?aspect-ratio:1/);
assert.match(await get('/archive.css'),/\.ability-description-line\s*{display:block}/);
assert.match(await get('/archive.css'),/\.dream-modifiers\s*{flex-direction:column/);
console.log('Description prose, artwork-first pickers and all 81 archive-linked Esper illustrations verified.');

const yuffieIdentity=(await get('/pages/un-ff7-p-yufe')).split('class="unit-identity"')[1]?.split('class="client-columns"')[0];
assert.match(yuffieIdentity,/Ninja Blade/);
assert.doesNotMatch(yuffieIdentity,/4-Point Shuriken/);
const slimeIdentity=(await get('/pages/un-dqtc-p-slim')).split('class="unit-identity"')[1]?.split('class="client-columns"')[0];
assert.match(slimeIdentity,/All job groups/);
