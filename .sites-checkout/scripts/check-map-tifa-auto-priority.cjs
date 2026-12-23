const fs=require('fs'),A=require('node:assert/strict');
const url='http://127.0.0.1:4200/',get=async p=>{const r=await fetch(url+p);A.equal(r.status,200,p);return r};
const dat=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
(async()=>{const text=async p=>(await get(p)).text(),inputs=dat(await text('calculator-inputs.js')),calc=dat(await text('damage-calc.map-parity-v4.js'));
const heal=dat((await text('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const enginePath=fs.readFileSync('worker/build.mjs','utf8').match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const turns=dat((await text('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {finishFacing}=await import(dat((await text(enginePath)).replace("'./turn-calculator.js'",JSON.stringify(turns))));
const actionPath=fs.readFileSync('worker/build.mjs','utf8').match(/'\/(map-turn-actions\.v\d+\.js)'/)[1];
const {planMapProfileAuto,selectPracticeAutoAction,resolveMapAction,previewMapAction}=await import(dat((await text(actionPath)).replace("'./battle-calculators.js'",JSON.stringify(heal)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const report=async p=> (await get('party-formation?'+new URLSearchParams({mode:'4',view:'damage-inputs',battle:'map',...p}))).json();
const [team,opp]=await Promise.all([report({unit:'UN_FF7_P_TIFA','p2-unit':'UN_FF13_P_SNOW','p3-unit':'UN_LW_P_ETRE',gear3:'AF_ACC_LW_ELSR_1'}),report({unit:'UN_LW_P_ENBT','p2-unit':'UN_LW_P_VRID','p3-unit':'UN_LW_P_NAIA'})]);
const a=JSON.parse(fs.readFileSync('worker/friend-pvp-maps.json'));const entry=a.entries.find(x=>x.quest_id==='QE_PVP_FRI_0203'),m=a.terrain.find(x=>x.terrain_id===entry.terrain_id);
const blocked=new Set(m.blocked_tiles.map(p=>p.x+','+p.y));
const terrain=m.elevations.flatMap((l,y)=>l.flatMap((z,x)=>Number.isFinite(z)?[{x:x+1,y:y+1,z,blocked:blocked.has(x+1+','+(y+1))}]:[]));
const positions=[[6,3],[6,4],[5,3],[13,9],[13,10],[14,9]];
function piece(r,i){const [x,y]=positions[i],tile=terrain.find(o=>o.x===x&&o.y===y);A.ok(tile&&!tile.blocked,JSON.stringify(tile));return {key:(i<3?'b':'a')+(i%3+1),side:i<3?'b':'a',x,y,z:tile.z,hp:r.stats.hp,maxHp:r.stats.hp,ap:39,maxAp:r.stats.ap,tp:r.stats.mp,maxTp:r.stats.mp,ct:i===0?100:0,agi:r.stats.spd,move:3,jump:2,status:{},report:{...r,moves:r.mapMoves}}}
const units=[...team.attackers,...opp.attackers].map(piece);A.equal(units.length,6);
const actor=units[0],self='SK_FF7_EC_TIFA_C_02B',party='SK_ACC_LW_ELSR_1_1',basic='SK_FF7_TIFA_ATK',omni='SK_FF7_TIFA_M_2',other='SK_FF7_TIFA_M_1';
A.equal(actor.report.moves.find(x=>x.id===self).name,'Unparalleled Strength');
A.equal(actor.report.moves.find(x=>x.id===party).name,'Wake-Up Impact');
const off=actor.report.moves.filter(m=>![self,party].includes(m.id)).map(x=>x.id);
const mk=(phase,partyOn)=>({terrain,units:[{...actor,autoDisabledMoves:partyOn?off:[...off,party]},...units.slice(1)],activeKey:'b1',phase,sides:['a','b'],log:[],casting:[],statusTouched:[]});
for(const phase of ['move','action'])for(const partyOn of [true,false]){
 const state=mk(phase,partyOn),p=planMapProfileAuto(state),s=selectPracticeAutoAction(state);
 const expected=partyOn?'Wake-Up Impact':'Unparalleled Strength';
 A.equal(p.profile,'AI_PLAYER_FF7_TIFA');A.equal(p.unresolved.length,0);
 A.equal(p.selected?.move??null,phase==='action'?expected:null);A.equal(s?.move,expected);
 const chosen=resolveMapAction(state,s.choice);A.ok(chosen.used,chosen.error);
 const caster=chosen.changes.find(x=>x.key==='b1').patch;
 A.equal(caster.tp,actor.tp-(partyOn?24:26));
 A.ok(chosen.changes.some(x=>x.key==='b2')===partyOn);
 console.log(phase,partyOn,p.selected?.move??'(movement withheld)',s.move);
}
const ready=mk('action',false);
const cast=resolveMapAction(ready,{moveId:self,targetKey:'b1'});
const applied=cast.changes.find(x=>x.key==='b1').patch;
for(const [id,delta] of [[basic,61],[omni,40]]){
 const lane='map-stat:skill-potency-'+id;
 A.equal(applied.status[lane].delta,delta);A.equal(applied.status[lane].turns,3);
}
A.equal(applied.status['map-stat:skill-potency-'+other],undefined);
const foe=units.find(x=>x.key==='a1'),snow=units.find(x=>x.key==='b2');
const t=terrain.find(x=>x.x===6&&x.y===4),st=terrain.find(x=>x.x===4&&x.y===3);
const setup=(status)=>({...ready,units:ready.units.map(u=>u.key==='b1'?{...u,ap:100,status}:u.key===foe.key?{...u,x:t.x,y:t.y,z:t.z}:u.key===snow.key?{...u,x:st.x,y:st.y,z:st.z}:u)});
const baseline=setup({}),buffed=setup(applied.status);
for(const id of [basic,omni,other]){
 const x=previewMapAction(baseline,{moveId:id,targetKey:foe.key,hitOutcome:'hit'});
 const y=previewMapAction(buffed,{moveId:id,targetKey:foe.key,hitOutcome:'hit'});

 const get=result=>result.targets[0].calculation.modifier;
 A.equal(get(y)-get(x),id===basic?61:id===omni?40:0);
}
const lane='map-stat:skill-potency-'+omni;
let expiry={...buffed,phase:'facing',statusTouched:[lane],moved:false,acted:true,tick:0};
const tick=(state,touched)=>finishFacing({...state,activeKey:'b1',phase:'facing',statusTouched:touched},'east');
const casterOf=s=>s.units.find(x=>x.key==='b1');
expiry=tick(expiry,[lane]);A.equal(casterOf(expiry).status[lane].turns,3,'casting turn is not consumed');
for(const remaining of [2,1,undefined]){
 expiry=tick(expiry,[]);A.equal(casterOf(expiry).status[lane]?.turns,remaining);
}
const expired=previewMapAction(setup(casterOf(expiry).status),{moveId:omni,targetKey:foe.key,hitOutcome:'hit'});
A.equal(expired.targets[0].calculation.modifier,previewMapAction(baseline,{moveId:omni,targetKey:foe.key}).targets[0].calculation.modifier);
const tie=mk('action',true), copy=structuredClone(tie.units[0].report.moves.find(m=>m.id===party));
copy.id='synthetic-same-rank';tie.units[0].report={...tie.units[0].report,moves:[...tie.units[0].report.moves,copy]};
A.equal(planMapProfileAuto(tie).selected,null,'do not invent a tie breaker');
A.equal(selectPracticeAutoAction(tie),null);
console.log('Tifa on Ancient Ruins X: confirmed priority, paid TP, exact linked modifiers, expiration, and withheld tie.');
const lightning=await report({unit:'UN_F13L_P_LTNG',subjob:'JB_LW_SWD_SHINE'});
const user=piece(lightning.attackers[0],0);
const protection=user.report.moves.find(x=>x.id==='SK_LW_SWD_S_2');
A.ok(protection?.battle.unmodeledEffects?.includes('Overlapping HP Absorption grants'));
const lane2='map-hp-absorb',start={...mk('action',true),units:[{...user,hp:Math.floor(user.maxHp/2)},...units.slice(1)]};
const shield=resolveMapAction(start,{moveId:protection.id,targetKey:'b1'});
A.ok(shield.used,shield.error);
const ally=shield.changes.find(x=>x.key==='b2')?.patch.status;
const own=shield.changes.find(x=>x.key==='b1')?.patch.status;
A.equal(own[lane2].rate,50);A.equal(own[lane2].turns,4);A.ok(ally);A.equal(ally[lane2],undefined);
const occupied={...start,units:start.units.map(x=>x.key==='b1'?{...x,status:own}:x)};
A.match(resolveMapAction(occupied,{moveId:protection.id,targetKey:'b1'}).error,/Replacing active Absorb HP/);
const hostile=start.units.find(x=>x.key==='a1');
const close={...occupied,units:occupied.units.map(x=>x.key===hostile.key?{...x,x:t.x,y:t.y,z:t.z}:x.key==='b2'?{...x,x:st.x,y:st.y,z:st.z}:x)};
const action={moveId:user.report.moves.find(x=>x.battle.normal).id,targetKey:hostile.key,hitOutcome:'hit'};
const struck=resolveMapAction(close,action);
A.ok(struck.used,struck.error);
const damage=hostile.hp-struck.changes.find(x=>x.key===hostile.key).patch.hp;
A.ok(damage>0);
const hp=close.units[0].hp;
A.equal(struck.changes.find(x=>x.key==='b1').patch.hp,Math.min(user.maxHp,hp+Math.floor(damage*.5)));
const cursed={...close,units:close.units.map(x=>x.key==='b1'?{...x,status:{...x.status,curse:{turns:3}}}:x)};
const noHeal=resolveMapAction(cursed,action);
A.ok(noHeal.used,noHeal.error);A.equal(noHeal.changes.find(x=>x.key==='b1')?.patch.hp,undefined);
console.log('Blade Knight: caster-only 50% HP absorption, ally buff preserved, exact recovery, Curse and overlap held.');
})().catch(e=>{console.error(e.stack);process.exitCode=1});
