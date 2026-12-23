import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const go=async(mode,slot)=>{
 const p=new URLSearchParams({mode:String(mode),view:'damage-inputs',unit:'UN_LW_P_DRZA','p2-unit':'UN_FF1_P_WROL','elder-awoken':'0','vision-mastery':'0',[slot]:'VC_MN03_MV5'});
 const r=await worker.fetch(new Request('https://workshop.test/party-formation?'+p),{DB});
 assert.equal(r.status,200);
 const b=await r.json();
 return b.attackers.map(x=>[x.name,x.offense?.['Type Chain Resistance']??x.offense?.['Type Chain Res']??0,x.offense?.['Elemental Chain Resistance']??x.offense?.['Elemental Chain Res']??0]);
};
const fixtures=[
 [2,'card1',[['Doluza',30,18],['Warrior of Light',0,0]]],
 [2,'card2',[['Doluza',21,13],['Warrior of Light',0,0]]],
 [3,'card1',[['Doluza',30,0],['Warrior of Light',0,0]]]
];
for(const [mode,slot,expected] of fixtures){const r=await go(mode,slot);console.log(mode,slot,JSON.stringify(r));assert.deepEqual(r,expected);}
