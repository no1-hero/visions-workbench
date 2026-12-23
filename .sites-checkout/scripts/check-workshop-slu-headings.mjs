import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile('dist/server/index.js','utf8');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))).default;
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(a){return a.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'};
const get=path=>worker.fetch(new Request('https://workshop.test'+path,{headers:{'oai-authenticated-user-email':'owner@example.test'}}),env);
const cases={
 '/':'Visions Workshop','/units':'Unit Browser','/vision-cards':'Vision Cards','/equipment':'Equipment',
 '/espers':'Espers','/cosmetics':'Cosmetics','/materia':'Materia','/effects-guide':'Effects Guide',
 '/matchup-lab':'Matchup Lab','/damage-calculator':'Damage Calculator','/map-browser':'Map Browser',
 '/party-formation':'Party Formation','/rework-tracker':'Rework Tracker','/changelog':'Changelog',
 '/wbel':'WBEL','/wbel/organizer':'Organizer tools','/wbel/draft':'WBEL Draft Room',
};
for(const [path,title] of Object.entries(cases)){
 const r=await get(path);assert.equal(r.status,200,path);
 const html=await r.text();
 assert.match(html,/workshop-unified\.v6\.css/,path);
 assert.equal((html.match(/<h1\b/g)??[]).length,1,path);
 assert.ok(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1].includes(title),path);
}
const organizer=await(await get('/wbel/organizer')).text();
assert.doesNotMatch(organizer,/Check what a unit brings before battle, compare example teams/);
const css=await(await get('/workshop-unified.v6.css')).text();
assert.match(css,/#workshop-content h1\s*\{[^}]*text-align:center/);
assert.match(css,/--workshop-title-size:clamp\(1\.15rem,\.95rem \+ \.7vw,1\.48rem\)/);
assert.match(css,/workshop-page-lead:not\(\.workshop-maker-note\),\.workshop-home-intro\)[^}]+font:400/);
console.log(Object.keys(cases).length+' Workshop routes share the compact, centered SLU heading styles.');
