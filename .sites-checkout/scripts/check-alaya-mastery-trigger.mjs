import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const res=await worker.fetch(new Request('https://workshop.test/pages/un-lw-p-alia-01'),{DB});
assert.equal(res.status,200);
const html=await res.text();
const trigger=html.match(/When HP falls below 50% from taking damage \(once\)[\s\S]{0,260}?absorbs 50% of damage dealt for 3 turns/i);
assert.ok(trigger,'The unit page must connect the verified trigger, one-use limit, absorption and duration.');
assert.doesNotMatch(html,/When the condition is met, the caster absorbs 50% of damage dealt/i);
console.log('Alaya dossier preserves the once-per-battle below-50%-from-damage trigger and 50% HP absorption for 3 turns.');
