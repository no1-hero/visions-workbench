import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(statements){return statements.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const routes=['/','/search?q=dragoon','/units','/units?layout=horizontal','/custom-units','/pages/un-ff5-p-batz',
  '/party-formation','/unit-builder?unit=un-ff5-p-batz','/damage-calculator','/matchup-lab','/matchup-lab?view=single',
  '/map-browser','/map-browser/replay','/equipment','/vision-cards','/espers','/materia','/cosmetics','/effects-guide','/rework-tracker','/changelog'];
const pages=new Map();
for(const route of routes){
 const response=await get(route);
 assert.equal(response.status,200,route);
 const html=await response.text();
 assert.match(html,route.startsWith('/party-formation')||route.startsWith('/unit-builder')?/href="\/archive\.party-buffs-v1\.css"/:/^\/(?:map-browser|damage-calculator|matchup-lab)/.test(route)?/href="\/archive\.target-forecast-v1\.css"/:/href="\/archive\.eye-travel-v1\.css"/,route);
 pages.set(route,html);
}
const order=(s,...keys)=>{let last=-1;for(const key of keys){const pos=s.indexOf(key,last+1);assert.ok(pos>last,'missing or out of order: '+key);last=pos;}};
order(pages.get('/search?q=dragoon'),'class="workshop-search-context"','class="workshop-search-count"','data-live-reset','aria-label="Result type"','class="workshop-search-groups"');
order(pages.get('/map-browser'),'friend-map-detail-title','friend-map-board-title','map-turn-launch-status','aria-label="About these maps"','Open exact entry on WOTV-CALC');
order(pages.get('/matchup-lab'),'data-lab-side="a"','data-lab-side="b"','class="lab-compare-actions"','Comparison settings','data-lab-open-map','data-lab-threats');
order(pages.get('/damage-calculator'),'data-damage-hit-chance','data-forecast-crit-total','data-forecast-health','data-damage-impact hidden');
const ui=await (await get('/map-turn-ui.v28.js')).text();
order(ui,'function renderForecast(','row.append(values)','map-turn-forecast-health','if(outcome.forecastError)');
console.log('One-glance layout and current navigation passed across '+routes.length+' route and view variants.');
