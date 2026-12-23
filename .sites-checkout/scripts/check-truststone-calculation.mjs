import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder}=await import('data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {partyBuilder};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(items){return items.map(()=>({results:[]}))}};
const hairpin='AF_ACC_LW_KTON_02_1';
const left=['I','F','W'].map(x=>'IT_AW_MT_'+x+'_UR_HP');
const right=['H','O','S'].map(x=>'IT_AW_MT_'+x+'_UR_SPD');
const stats=async (pathname,stoneIds=[],observed='')=>{
  const url=new URL('https://workshop.test'+pathname);
  const params={unit:'UN_LW_P_STRN_10',mode:'2',gear3:hairpin};
  if(stoneIds.length)params['trust-stones']=stoneIds.join(',');
  if(observed)params['gear3-observed']=hairpin+':'+observed;
  url.search=new URLSearchParams(params);
  const res=await partyBuilder(url,db,true);
  assert.equal(res.status,200);
  return new Map((await res.json()).permanent.stats.map(r=>[r.key,r]));
};
const value=(rows,key,test)=>rows.get(key)?.sources.find(x=>test(x.source))?.value;
for(const path of ['/unit-builder','/party-formation']){
  const none=await stats(path);
  const three=await stats(path,[...left,...right]);
  const mix=await stats(path,[...left,...right.slice(0,2),'IT_AW_MT_S_UR_ATK']);
  const observed=await stats(path,[...left,...right],'spd=11,mag=86');
  assert.equal(value(three,'spd',x=>x.startsWith('Truststone raw AGI')),3);
  assert.equal(value(three,'spd',x=>x==='Truststone set · Right Speed'),3);
  assert.equal(three.get('spd').value-none.get('spd').value,6);
  assert.equal(value(three,'mag',x=>x.startsWith('Truststone raw MAG')),105);
  assert.equal(value(mix,'spd',x=>x.startsWith('Truststone raw AGI')),2);
  assert.equal(value(mix,'spd',x=>x==='Truststone set · Right Speed'),3);
  assert.equal(value(three,'avd',x=>x==='Truststone set · Right Speed'),5);
  assert.equal(value(mix,'avd',x=>x==='Truststone set · Right Speed'),undefined);
  for(const k of ['efi','eic','ewi','eea','eth','ewa','esh','eda'])
    assert.equal(value(three,k,x=>x==='Truststone set · Left Vital'),5);
  assert.equal(value(three,'hp',x=>x.startsWith('Truststone set · Left Vital')),229);
  assert.equal(value(observed,'spd',x=>x.includes('entered TMR includes stones')),11);
  assert.equal(value(observed,'mag',x=>x.includes('entered TMR includes stones')),86);
  assert.equal(value(observed,'spd',x=>x.startsWith('Truststone raw AGI')),undefined);
  assert.equal(value(observed,'spd',x=>x==='Truststone set · Right Speed'),3);
}
console.log('Both views: chosen stone rolls, two/three-piece Speed, all eight Vital resistances, and no observed-TMR double count.');
