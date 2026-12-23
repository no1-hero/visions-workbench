import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const origin='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const revision='311aa900413fdc832e8cb5300ed0ac3ca6e8f6deb332d210fc414f7caa579793';
const barret=['UN_FF7_P_BART','SK_FF7_EC_BART_C_02B'];
const ray=['UN_FF7_P_AERT','SK_FF7_EC_AERT_C_01B'];
async function get([unit,id],override={}){
  const search=new URLSearchParams({unit,id,revision,...override});
  const response=await worker.fetch(new Request(origin+'/ability-detail?'+search),{},{});
  return [response.status,response.ok?await response.json():await response.text()];
}
function tiles(html){
  const radius=Number(html.match(/data-grid-radius="(\d+)"/)?.[1]);
  assert.ok(radius,'targeting grid is missing');
  const size=radius*2+1;
  const cells=[...html.matchAll(/<span class="tile-(caster|range|effect|empty)"><\/span>/g)].map(m=>m[1]);
  assert.equal(cells.length,size*size);
  return (x,y)=>cells[(y+radius)*size+x+radius];
}
function diamond(html,min,max){
  const at=tiles(html);
  for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){
    const d=Math.abs(x)+Math.abs(y);
    const expected=d===0?'caster':x===0&&y===-max?'effect':d>=min&&d<=max?'range':'empty';
    assert.equal(at(x,y),expected,'tile '+x+','+y);
  }
}
const [status,stock]=await get(barret);
assert.equal(status,200); assert.match(stock.aim,/1–3 tiles \(diamond\)/); diamond(stock.aim,1,3);
const [editedStatus,edited]=await get(barret,{geometry:JSON.stringify({range_m:2,range_l:4})});
assert.equal(editedStatus,200); assert.match(edited.aim,/2–4 tiles \(diamond\)/); diamond(edited.aim,2,4);
const [invalid]=await get(barret,{geometry:JSON.stringify({range_m:4,range_l:3})});
assert.equal(invalid,422);
const [unchangedStatus,unchanged]=await get(barret);
assert.equal(unchangedStatus,200); assert.equal(unchanged.aim,stock.aim);
const [rayStatus,rayResponse]=await get(ray);
assert.equal(rayStatus,200); assert.match(rayResponse.aim,/4 tiles \(four-direction aim\)/);
assert.equal([...rayResponse.aim.matchAll(/<span class="tile-range"/g)].length,15);
console.log('PASS: Focused Shot+ 1–3 grid; edited 2–4 grid excludes distance 1; invalid geometry rejected; original and Ray plus preserved.');


