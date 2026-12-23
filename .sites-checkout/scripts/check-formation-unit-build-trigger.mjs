import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const res=await worker.fetch(new Request('https://workshop.test/party-formation?unit=UN_LW_P_ELDE'),{DB});
assert.equal(res.status,200);
const html=await res.text();
assert.match(html,/<dialog[^>]*data-unit-builds/);
assert.match(html,/<h2><span class="formation-unit-heading">[^]*?<button[^>]*class="formation-unit-name"[^>]*data-open-unit-builds="1"[^>]*aria-haspopup="dialog"[^>]*>Oelde Leonis<\/button>/);
assert.match(html,/<button[^>]*class="formation-unit-name"[^>]*data-open-unit-builds="2"[^>]*>Empty slot<\/button>/);
assert.doesNotMatch(html,/formation-nameplate-build|>Unit builds<\/button>/);
assert.equal([...html.matchAll(/data-open-unit-builds="1"/g)].length,1);
console.log('Formation unit names and empty slots preserve the existing builds trigger.');

assert.match(html,/<aside class="player-sidebar" id="workshop-sidebar">[\s\S]*?<button[^>]*data-workshop-sidebar-toggle[^>]*aria-controls="workshop-sidebar-links"[^>]*aria-expanded="true"/);
assert.match(await (await worker.fetch(new Request('https://workshop.test/units?q=Oelde'),{DB})).text(),/data-workshop-sidebar-toggle/);
