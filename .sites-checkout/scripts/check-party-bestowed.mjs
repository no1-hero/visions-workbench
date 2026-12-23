import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {partyBuilder};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const url=(path,params)=>new URL('https://workshop.test'+path+'?'+new URLSearchParams(params));
const report=async(path,params)=>(await (await partyBuilder(url(path,{view:'party-bestowed',slot:'gear1',member:'1',...params}),db)).json()).html;
for(const path of ['/unit-builder','/party-formation']){
  const html=await (await partyBuilder(url(path,{unit:'UN_FF7AC_P_CLUD'}),db)).text();
  if(path==='/unit-builder'){
    assert.equal([...html.matchAll(/data-party-bestowed="1"/g)].length,1);
    assert.match(html,/data-party-field="card2"[^]*?data-party-bestowed="1"[^>]*>Equipment Report<\/button><\/div><\/details><\/fieldset>/);
    assert.match(html,/data-party-bestowed="2"[^>]* hidden>/);
  }else assert.doesNotMatch(html,/data-party-bestowed="[1-5]"/);
  assert.doesNotMatch(html,/data-party-bestowed-field/);
  assert.match(html,/aria-labelledby="party-bestowed-title"/);
  assert.match(html,/<label data-party-pick-own-label hidden><input type="checkbox" data-party-pick-own> Show own equipment<\/label>/);
  assert.doesNotMatch(html,/Show other jobs/);
  const cloud=await report(path,{unit:'UN_FF7AC_P_CLUD'});
  assert.equal(await report(path,{unit:'UN_FF7AC_P_CLUD',slot:''}),cloud);
  assert.doesNotMatch(cloud,/No equipment selected|Current selection/);
  assert.match(cloud,/Fusion Sword \+6/);
  assert.match(cloud,/Cloud&#39;s Phone \+6/);
  assert.doesNotMatch(cloud,/Wild Rider|Unit’s TMR/);
  assert.match(cloud,/Initial AP \+20 · At the start of battle/);
  assert.match(cloud,/Physical Damage Reduction for Wider Attack Area \+15%/);
  assert.match(cloud,/Reaction Block Rate \+40/);
  assert.doesNotMatch(cloud,/Accuracy Rate \+20|Type Chain Res \+30/);
  assert.doesNotMatch(cloud,/Cloud Model/);
  const original=await report(path,{unit:'UN_FF7_P_CLUD'});
  assert.doesNotMatch(original,/Fusion Sword|Cloud&#39;s Phone/);
  for(const slot of ['gear1','gear2']){
    const pick=async params=>(await(await partyBuilder(url(path,{view:'party-picks',slot,mode:'1','for-unit':'UN_FF7AC_P_CLUD',...params}),db)).json());
    const own=await pick({'own-equipment':'1'});
    assert.equal(own.ownOnly,true);
    assert(own.items.some(item=>item.id==='AF_FF7AC_BSW_000_6'));
    assert(own.items.some(item=>item.id==='AF_FF7AC_ACC_002_6'));
    assert(own.items.some(item=>item.name.includes('Greatsword of Benediction')));
    assert(!own.items.some(item=>item.name.includes('Wild Rider')));
    assert.equal((await pick({'own-equipment':'1',q:'Maximillian'})).total,0);
    assert((await pick({q:'Maximillian'})).total>0,'turning off own filter restores compatible generic gear');
    const original=await pick({'for-unit':'UN_FF7_P_CLUD','own-equipment':'1',q:'Fusion Sword'});
    assert.equal(original.total,0);
  }
  const equipped=await report(path,{unit:'UN_FF7AC_P_CLUD',gear2:'AF_LW_ARM_039_1',slot:'gear2'});
  assert.equal(equipped,cloud,'both Gear buttons show the same unit-specific gear, not the equipped generic item');
  assert.doesNotMatch(equipped,/Maximillian/);
  const tifa=await report(path,{unit:'UN_FF7AC_P_TIFA',gear1:'AF_FF7AC_BSW_000_6'});
  assert.doesNotMatch(tifa,/Fusion Sword/);
  const empty=await report(path,{});
  assert.match(empty,/Choose a unit/);
}
const inactive=await partyBuilder(url('/party-formation',{view:'party-bestowed',slot:'gear1',member:'4',mode:'2'}),db);
assert.equal(inactive.status,400);
console.log('Own Equipment: both views and picker slots filter by actual unit/job; report excludes TMRs and generic gear.');
