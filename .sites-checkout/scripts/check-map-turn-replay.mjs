import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../worker/map-turn-replay.js',import.meta.url));
const {createSandboxReplay,parseSandboxReplay,MAX_SANDBOX_REPLAY_BYTES}=await import('data:text/javascript;base64,'+src.toString('base64'));

const terrain=[
  {x:0,y:0,z:1},
  {x:1,y:0,z:0.5},
  {x:2,y:0,z:1,blocked:true},
  {x:2,y:1,z:0.5}
];
const unit=(key,side,slot)=>({key,side,slot,label:'Fina\u202E',x:0,y:0,z:1,hp:100,maxHp:200,ap:22,maxAp:100,tp:55,maxTp:100,ct:100,
  facing:'east',portrait:'/art/fina.webp',report:{privateId:'private-formation-id'},
  buildRef:'draft-id',status:{protect:{rate:25,turns:3},'map-stat:aar':{name:'Area Res',delta:40,turns:3,minHpPercent:70}}});
const a=unit('a1','a',1),b={...unit('b1','b',1),x:1,z:0.5};
const init={terrain,mapName:'Practice\nMap',frames:[
  {detail:'Start',state:{tick:0,phase:'move',activeKey:'a1',units:[a,b],log:[]}},
  {detail:'Attack',state:{tick:1,phase:'finished',activeKey:null,units:[a,{...b,hp:0}],log:['Fina attacks','Target KO.']}}
]};
const replay=createSandboxReplay(init),json=JSON.stringify(replay);
assert.deepEqual(parseSandboxReplay(json),replay);
assert.equal(replay.mapName,'Practice Map');
assert.equal(replay.frames[0].state.units[0].label,'Fina');
assert.deepEqual(replay.frames[0].state.units[0].effects,['Protect 25% (3T)','Area Res +40 (3T) · HP ≥70% (inactive)']);
assert.equal(replay.frames[1].state.units[1].hp,0);
assert.doesNotMatch(json,/private-formation-id|draft-id|"report"|"status"/);
assert.equal(replay.frames[0].state.units[0].portrait,'/art/fina.webp');

const change=fn=>{const q=structuredClone(replay);fn(q);return JSON.stringify(q);};
for(const url of ['javascript:alert(1)','//elsewhere/art/fina.webp','/art/../secret.webp','/art/%2e%2e/x.webp','/art/fina.webp?param=private','/art/fina.svg']){
  const decoded=parseSandboxReplay(change(q=>q.frames[0].state.units[0].portrait=url));
  assert.equal(decoded.frames[0].state.units[0].portrait,null);
}
const contaminated=json.replace('"mapName":','"__proto__":{"polluted":true},"mapName":');
const normalized=parseSandboxReplay(contaminated);
assert.equal(Object.hasOwn(normalized,'__proto__'),false);
assert.equal({}.polluted,undefined);
assert.throws(()=>parseSandboxReplay('{'),/valid JSON/);
assert.throws(()=>parseSandboxReplay(change(q=>q.version=2)),/supported version/);
assert.throws(()=>parseSandboxReplay('é'.repeat(MAX_SANDBOX_REPLAY_BYTES/2+1)),/4 MiB/);
assert.throws(()=>parseSandboxReplay(change(q=>q.terrain.push(q.terrain[0]))),/duplicate tiles/);
assert.throws(()=>parseSandboxReplay(change(q=>q.frames[1].state.activeKey='unknown')),/unknown active unit/);
assert.throws(()=>parseSandboxReplay(change(q=>q.frames[1].state.units[1].key='a1')),/duplicate units/);
assert.throws(()=>parseSandboxReplay(change(q=>q.frames[1].state.units[1].x=0)),/invalid unit data/);
assert.throws(()=>parseSandboxReplay(change(q=>Object.assign(q.frames[0].state.units[1],{x:0,z:1}))),/occupied tiles/);
assert.equal(parseSandboxReplay(change(q=>Object.assign(q.frames[1].state.units[1],{x:0,z:1}))).frames[1].state.units.length,2,'A KO does not block playback of a living occupant.');
assert.equal(parseSandboxReplay(change(q=>q.frames[0].state.phase='cast')).frames[0].state.phase,'cast');
assert.throws(()=>parseSandboxReplay(change(q=>Object.assign(q.frames[1].state.units[1],{x:2,z:1}))),/invalid unit data/);
assert.throws(()=>parseSandboxReplay(change(q=>q.frames[1].state.units[1].maxHp='200')),/invalid unit data/);
assert.throws(()=>parseSandboxReplay(change(q=>q.frames[1].state.units[1].key='b2')),/changes the unit roster/);
assert.throws(()=>parseSandboxReplay(change(q=>q.frames[0].state.tick=2)),/invalid clock/);
assert.throws(()=>createSandboxReplay({...init,frames:Array(257).fill(init.frames[0])}),/256/);
console.log('Sandbox replay: deterministic projection, redaction, controls, caps, positions and malformed imports verified.');
