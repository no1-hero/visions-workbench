import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {gunzipSync} from 'node:zlib';

const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const page=async path=>{
  const response=await get(path);
  assert.equal(response.status,200,path);
  return response.text();
};

for(const [route,heading,entry] of [
  ['/battle-calculators/healing','Healing Calculator','Compare a spell’s MAG-based heal with a percentage heal.'],
  ['/damage-calculator','Damage Calculator','data-forecast-attacker'],
  ['/party-formation','Party Formation','id="formation-loadouts"'],
  ['/units','Unit Browser','data-unit-filters'],
  ['/vision-cards','Vision Cards','id="catalog-results-heading"'],
  ['/matchup-lab','Matchup Lab','data-formation-matchup']
]){
  const html=await page(route);
  assert.equal(html.match(/<h1(?:\s[^>]*)?>(.*?)<\/h1>/s)?.[1].replace(/<[^>]*>/g,'').trim(),heading,route);
  assert.ok(html.includes(entry),route+' presents its primary workflow');
}
const nav=(await page('/damage-calculator')).split('class="player-nav player-nav-desktop"')[1]?.split('</nav>')[0]||'';
assert.doesNotMatch(nav,/CT and Agility Calculator|Battle Calculators|Healing Calculator/);
const referenceNav=nav.split('player-nav-label">Reference</span>')[1].split('</div>')[0];
assert.deepEqual([...referenceNav.matchAll(/href="([^"]+)"/g)].map(x=>x[1]),
  ['/map-browser','/units','/vision-cards','/equipment','/cosmetics','/materia','/effects-guide']);
assert.match(referenceNav,/href="\/cosmetics" data-player-nav-parent="equipment"/);
assert.match(referenceNav,/href="\/materia" data-player-nav-parent="equipment"/);
assert.doesNotMatch(referenceNav,/href="\/(?:espers|penetration)"/);

for(const route of ['/battle-calculators','/battle-calculators/','/ct-calculator','/agility-tracker','/battle-calculators/turn']){
  const hidden=await get(route+'?agi=143');
  assert.equal(hidden.status,404,route);
  assert.doesNotMatch(await hidden.text(),/data-turn-calculator/);
}
const home=await page('/');
const css='/archive.stacked-sidebar-v1.css';
const palette=await get(css);
assert.equal(palette.status,200);
const controlsCss=await palette.text();
assert.match(controlsCss,/\.workshop-sidebar-controls\{display:flex;flex-flow:column nowrap/);
assert.match(controlsCss,/damage-result-number\{[^}]*background:linear-gradient\(#594637,var\(--forecast-plate\)\)/);
assert.match(controlsCss,/@media \(max-width:800px\)[\s\S]*--phone-wine:/);
const forecastCss='/archive.inline-reference-v1.css';
for(const route of ['/units','/vision-cards','/party-formation','/damage-calculator']){
  const html=await page(route);
  assert.ok(html.includes('href="'+forecastCss+'?'),route+' requests the shared palette');
  assert.ok(html.includes('href="/workshop-unified.v8.css?'),route+' requests the interaction layer');
}
assert.match(await (await get(forecastCss)).text(),/damage-forecast-odds/);
for(const path of ['/units',forecastCss,'/import-buffs.ux-foundation-v1.js']){
  const encoded=accept=>worker.fetch(new Request('https://workshop.test'+path,{headers:{'accept-encoding':accept}}),{DB});
  const [gzip,identity]=await Promise.all([encoded('br, gzip'),encoded('gzip;q=0, *;q=1')]);
  assert.equal(gzip.headers.get('content-encoding'),'gzip',path);
  assert.match(gzip.headers.get('vary'),/Accept-Encoding/i);
  assert.equal(identity.headers.get('content-encoding'),null,path);
  assert.deepEqual(gunzipSync(await gzip.bytes()),Buffer.from(await identity.arrayBuffer()),path);
}
assert.match(home,/aria-labelledby="workshop-home-title"/);
const shortcuts=home.match(/<nav class="workshop-home-shortcuts" aria-label="Quick start">([\s\S]*?)<\/nav>/)?.[1];
assert.ok(shortcuts,'named quick-start navigation');
assert.deepEqual([...shortcuts.matchAll(/\bhref="([^"]+)"/g)].map(m=>m[1]),['/party-formation','/damage-calculator','/map-browser']);
assert.match(shortcuts,/data-home-formation aria-describedby="workshop-home-draft-note"/);
assert.doesNotMatch(home,/d="undefined"/);
assert.match(home,/<picture class="workshop-home-masthead">[^]*?workshop-leonis-splash-v3/);
const masthead=await get('/art/workshop-leonis-splash-v3.webp');
assert.equal(masthead.status,200);
assert.equal(masthead.headers.get('content-type'),'image/webp');
assert.ok((await masthead.arrayBuffer()).byteLength<300_000);
assert.doesNotMatch(home,/href="\/battle-calculators"/);
assert.doesNotMatch(await page('/battle-calculators/healing'),/href="\/battle-calculators"/);
const ctHits=await (await get('/search?q=CT%20and%20Agility%20Calculator&view=results')).json();
assert.ok(ctHits.items.every(x=>x.href!=='/battle-calculators'));
const directory=home.split('aria-labelledby="workshop-home-reference"')[1]?.split('</main>')[0];
assert.ok(directory?.includes('Workshop directory'));
for (const route of ['/party-formation','/damage-calculator','/matchup-lab','/map-browser','/units','/vision-cards','/espers','/equipment','/effects-guide','/materia','/custom-units','/cosmetics','/rework-tracker','/changelog']) {
  assert.match(directory,new RegExp('\\bhref="'+route+'"'),route+' is linked from the directory');
}
for(const name of ['Build a formation','Calculate Damage','Browse Maps','Compare gear, cards and Espers','Workshop directory','Rework Tracker'])assert.ok(home.includes(name),name);
assert.ok(directory.includes('>Party Formation</a>')&&directory.includes('>Truststones</a>'),'canonical destination labels');
assert.match(directory,/href="\/equipment#catalog-comparison"/);
assert.doesNotMatch(home,/data-unit-filters/,'home is not the unit catalog');
assert.match(await page('/units'),/data-unit-filters/);
for(const route of ['/','/units','/custom-units','/espers','/effects-guide','/damage-calculator','/party-formation','/search']){
  const html=await page(route);
  assert.equal((html.match(/id="workshop-jump-query"/g)||[]).length,1,route+' one global search');
  assert.match(html,/<details class="player-nav-mobile"><summary aria-label="Browse Workshop"[^>]*><svg[^>]*width="16"[^>]*>/);
  assert.match(html,/class="workshop-global-search(?: workshop-tool-switch)?"[\s\S]*action="\/search"/);
  assert.match(html,/src="\/catalog-comparison\.pushpin-v1\.js"/);
}
for(const route of ['/', '/units', '/custom-units?layout=horizontal', '/pages/un-ff1-p-wrol', '/map-browser', '/party-formation', '/damage-calculator', '/matchup-lab', '/equipment', '/vision-cards', '/espers', '/cosmetics', '/materia', '/effects-guide', '/rework-tracker?system=balance-proposals', '/changelog', '/search']){
  const html=await page(route);
  const sidebar=html.split('<aside class="player-sidebar" id="workshop-sidebar">')[1]?.split('</aside>')[0];
  assert.ok(sidebar,route+' has a sidebar');
  assert.equal((html.match(/data-workshop-sidebar-toggle/g)||[]).length,1);
  assert.match(sidebar,/<button[^>]*data-workshop-sidebar-toggle aria-controls="workshop-sidebar-links" aria-expanded="true" aria-label="Hide sidebar" title="Hide sidebar" hidden><svg[^>]*width="16"/);
  assert.match(sidebar,/<nav id="workshop-sidebar-links" class="player-nav player-nav-desktop"/);
  assert.equal((sidebar.match(/player-nav-label">Design Work<\/span>\s*<a href="\/rework-tracker"/g)||[]).length,2,route+' puts Rework Tracker in Design Work on desktop and mobile');
}
const navCss=await (await get(css)).text();
assert.match(navCss,/\.workshop-sidebar-toggle:not\(\[hidden\]\)[\s\S]*?inline-size:1\.75rem;block-size:1\.75rem/);
assert.match(navCss,/body\.workshop-shell\[data-workshop-sidebar-collapsed\]\{grid-template-columns:2\.25rem minmax\(0,1fr\)\}/);
assert.match(await page('/party-formation'),/class="button client-enamel workshop-tool-link" href="\/damage-calculator"[^>]*>[^]*?<\/span> Damage Calculator<\/a>/);
assert.match(await page('/damage-calculator'),/class="button client-enamel workshop-tool-link" href="\/party-formation"[^>]*>[^]*?<\/span> Party Formation<\/a>/);
assert.match(home,/href="\/damage-calculator"[\s\S]*?href="\/matchup-lab"[\s\S]*?Matchup Lab/);
assert.match(await (await get('/matchup-lab')).text(),/href="\/matchup-lab" aria-current="page"/);
assert.equal((await get('/matchup-lab')).headers.get('x-robots-tag'),'noindex, nofollow');
const jump=async(q,kind='')=>(await get('/search?'+new URLSearchParams({q,view:'results',...(kind?{kind}:{})}))).json();
for(const [query,kind,href] of [
  ['gear: Excalibur','Equipment','/equipment/AF_LW_SWO_016'],
  ['Scion of House Beoulve','Vision Card','/vision-cards/VC_FFT_MV1'],
  ['esper: Bahamut','Esper','/espers/UN_LW_S_BAHM'],
  ['Warrior of Light','Unit','/pages/un-ff1-p-wrol'],
  ['Hidden Art: Shishi','Ability',null]
]){
  const results=await jump(query,kind);
  const match=results.items.find(item=>item.kind===kind&&(!href||item.href===href));
  assert.ok(match,query+' finds '+kind);
  if(href)assert.equal((await get(href)).status,200);
}
const exact=(await jump('esper: Bahamut')).items;
assert.ok(exact.length&&exact.every(item=>item.kind==='Esper'));
assert.match(await page('/search?q=Bahamut'),/workshop-search-groups/);
assert.doesNotMatch(await page('/search?q=Bahamut'),/>[^<]+ \(0\)<\/a>/,'no dead-end category links');
assert.match(await page('/search?q=%3Cscript%3E'),/&lt;script&gt;/);
assert.equal((await jump('UNMATCHABLE_SEARCH_FIXTURE')).total,0);

const resumeSource=await page('/workshop-navigation.mailbox-v1.js');
let saved='',heading={textContent:''},hint={textContent:''},events={};
runInNewContext(resumeSource,{
  location:new URL('https://workshop.test/'),
  document:{querySelector:selector=>selector==='[data-home-formation]'?{querySelector:()=>heading}:selector==='[data-home-formation-note]'?hint:null},
  localStorage:{getItem:()=>saved},
  window:{addEventListener:(event,fn)=>events[event]=fn},
  URLSearchParams
});
assert.equal(heading.textContent,'Build a formation');
saved='?unit=UN_LW_P_MONT';events.pageshow();
assert.equal(heading.textContent,'Resume Formation');
saved='?gear1=AF_LW_SWO_016';events.pageshow();
assert.equal(heading.textContent,'Build a formation','a gear-only draft is not a saved formation');
const sidebarStorage=new Map([['visions-workshop:formation-sidebar-collapsed:v1','true']]);
const state=new Map();
let click,refresh;
const sidebarButton={hidden:true,setAttribute:(key,value)=>state.set(key,value),addEventListener:(name,fn)=>{if(name==='click')click=fn;}};
const installSidebar=()=>runInNewContext(resumeSource,{
  location:new URL('https://workshop.test/'),
  document:{querySelector:selector=>selector==='[data-workshop-sidebar-toggle]'?sidebarButton:null,
    body:{toggleAttribute:(name,value)=>state.set(name,value)}},
  localStorage:sidebarStorage,
  window:{addEventListener:(name,fn)=>{if(name==='pageshow')refresh=fn;}}
});
sidebarStorage.getItem=sidebarStorage.get.bind(sidebarStorage);
sidebarStorage.setItem=sidebarStorage.set.bind(sidebarStorage);
installSidebar();
assert.equal(sidebarButton.hidden,false);
assert.equal(state.get('aria-expanded'),'false','legacy collapsed Formation preference is migrated');
assert.equal(state.get('aria-label'),'Show sidebar');
click();
assert.equal(state.get('data-workshop-sidebar-collapsed'),false);
assert.equal(state.get('aria-label'),'Hide sidebar');
installSidebar();
assert.equal(state.get('aria-expanded'),'true','next page restores the shared state');
sidebarStorage.set('visions-workshop:sidebar-collapsed:v2','true');
refresh();
assert.equal(state.get('aria-expanded'),'false','bfcache restores the latest preference');
assert.equal(state.get('aria-label'),'Show sidebar');
console.log('Workshop navigation, compact sidebar, Design Work grouping, cross-page state, draft resume and shared search passed.');
