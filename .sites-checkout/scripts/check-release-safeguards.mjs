import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const text=await readFile('dist/server/index.js');
const {default:worker}=await import('data:text/javascript;base64,'+text.toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const home=await get('/');
assert.equal(home.status,200);
const csp=home.headers.get('content-security-policy');
assert.match(csp,/object-src 'none'/);
assert.match(csp,/frame-ancestors 'none'/);
assert.equal(home.headers.get('referrer-policy'),'same-origin');
assert.match(home.headers.get('permissions-policy'),/microphone=\(\)/);
const html=await home.text();
assert.match(html,/Visions Workshop/);
const css=await get(html.match(/<link rel="stylesheet" href="([^"]+)"/)[1]);
assert.equal(css.status,200);
assert.match(css.headers.get('content-type'),/^text\/css/);
assert.equal(css.headers.get('x-content-type-options'),'nosniff');
assert.match(await css.text(),/map-turn-camera-perspective/);
const app=await get('/map-turn-ui.v19.js');
assert.equal(app.status,200);
assert.match(app.headers.get('content-type'),/^text\/javascript/);
assert.match(await app.text(),/mountMapTurnSimulator/);
const homeImage=await get('/art/workshop-leonis-splash-v3.webp');
assert.equal(homeImage.status,200);
const pixels=new Uint8Array(await homeImage.arrayBuffer());
assert.equal(new TextDecoder().decode(pixels.slice(0,4)),'RIFF');
console.log('Public page policies, CSS/JS MIME and exact compressed asset decoding passed.');
const rejectWrites={prepare(){throw new Error('Unexpected DB access');}};
for(const profile of [undefined,'viewer@example.test']){
  for(const path of ['/new','/pages/un-lw-p-strn-10/edit','/pages/un-lw-p-strn-10/delete','/import-buffs']){
    const headers={origin:'https://workshop.test',...(profile?{'oai-authenticated-user-email':profile}:{})};
    const response=await worker.fetch(new Request('https://workshop.test'+path,{method:'POST',headers}),
      {DB:rejectWrites,WORKSHOP_OWNER_EMAIL:'owner@example.test'});
    assert.equal(response.status,403,path);
  }
}
const owner=await worker.fetch(new Request('https://workshop.test/pages/un-lw-p-strn-10/edit',{
  headers:{'oai-authenticated-user-email':'owner@example.test'}
}),{DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'});
assert.equal(owner.status,200,'owner still gets the editor when the platform supplies identity');
console.log('Local authorization fixture: visitor writes denied before DB access and authenticated editor preserved.');
