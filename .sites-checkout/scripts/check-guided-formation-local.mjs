import assert from 'node:assert/strict';

const origin = new URL(process.env.WORKSHOP_TEST_ORIGIN || 'http://127.0.0.1:4200');
assert.equal(origin.hostname, '127.0.0.1', 'Use the Windows loopback preview, not public Workshop.');
const standard = '/party-formation';
const league = '/wbel/formation';
const trio = ['UN_LW_P_MONT','UN_FF10_P_YUNA','UN_LW_P_BELS'];
const params = (units, extra={}) => {
  const p = new URLSearchParams({mode:'4', ...extra});
  units.forEach((id, n) => p.set(n === 0 ? 'unit' : 'p'+(n+1)+'-unit', id));
  return p;
};
const pin = (route, units, extra={}) => fetch(new URL(route+'?'+params(units,{...extra,view:'lab-pin'}), origin));
const expected = (data, route, units) => {
  assert.equal(data.mode,'4');
  assert.match(data.archiveSha256,/^[a-f0-9]{64}$/i);
  assert.equal(data.formation,route === league ? league : undefined);
  const p = new URLSearchParams(data.search);
  assert.deepEqual([...p].filter(([key]) => /^(p[2-5]-)?unit$/.test(key)).map(([,id])=>id), units);
  assert.equal(p.get('statue-lion'),'10');
};
for (const route of [standard, league]) {
  const reply = await pin(route, trio, {'statue-lion':'10',gear1:'AF_FF7R_ACC_003_5'});
  assert.equal(reply.status, 200, route);
  expected(await reply.json(),route,trio);
  const page = await fetch(new URL(route+'?'+params(trio), origin));
  assert.equal(page.status,200,route);
  assert.match(await page.text(),/data-formation-lab-pin/);
}
for (const [caseName, units, extra, msg] of [
  ['Aldore King Rain', ['UN_LW_P_RAIN_01',...trio.slice(1)], {}, /WBEL-eligible/],
  ['duplicate', [trio[0],trio[0],trio[2]], {}, /distinct/],
  ['partial', trio.slice(0,2), {}, /three distinct/],
  ['two Tier 1', ['UN_ADSN_P_ADSN',trio[1],trio[2]], {}, /at most one Tier 1/],
  ['Tier 1 without Tier 3', [trio[0],'UN_LW_P_RAIN',trio[2]], {}, /paired with a Tier 3/],
  ['Commander supplied', trio, {commander:'1'}, /without a Commander/]
]) {
  const response = await pin(league, units, extra);
  assert.equal(response.status,400,caseName);
  assert.match((await response.json()).error,msg,caseName);
}
const badGear = await pin(league,trio,{gear1:'AF_ACC_LW_KTON_02_1'});
assert.equal(badGear.status,400,'TMR in ordinary equipment slot');
console.log('Both local Formation pins and seven WBEL rejection cases passed.');

