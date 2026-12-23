import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const unitKey=key=>/^(?:p[2-5]-)?unit$/.test(key);
const unitId=id=>typeof id==='string'&&/^UN_[A-Z0-9_]{1,76}$/.test(id);
export async function readLabRecipes(file){
  const rows=JSON.parse(await readFile(file,'utf8'));
  if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid lab recipe list.');
  const recipes=new Map();
  for(const row of rows){
    if(!unitId(row.id)||!row.id.startsWith('UN_LAB_')||!unitId(row.base)||row.base.startsWith('UN_LAB_')||
      recipes.has(row.id)||row.tag!=='unconfirmed'||typeof row.name!=='string'||row.name.length>70||
      !/^[\p{L}\p{N} .’'+()-]+ \(TEST\)$/u.test(row.name)||
      !Number.isInteger(row.initialApDelta??0)||Math.abs(row.initialApDelta??0)>100)throw Error('Invalid private lab variant.');
    for(const [id,{from,to}] of Object.entries(row.apCosts??{})){
      if(!/^SK_[A-Z0-9_]+$/.test(id)||![from,to].every(x=>Number.isInteger(x)&&x>=0&&x<=999))throw Error('Invalid AP adjustment.');
    }
    recipes.set(row.id,row);
  }
  return recipes;
}
export function overlayLabReport(original,recipe,{map=false}={}){
  const row=structuredClone(original);
  row.id=recipe.id;
  row.name=recipe.name;
  row.lab={tag:'unconfirmed',base:recipe.base,initialApDelta:recipe.initialApDelta??0};
  if(map&&recipe.initialApDelta){
    assert(Number.isFinite(row.battle.initialAp)&&Number.isFinite(row.stats.ap),'Base opening AP must be resolved.');
    row.battle.initialApBonus+=recipe.initialApDelta;
    row.battle.initialAp=Math.max(0,Math.min(row.stats.ap,row.battle.initialAp+recipe.initialApDelta));
  }
  for(const [id,{from,to}] of Object.entries(recipe.apCosts??{})){
    const commands=(row.mapMoves??[]).filter(x=>x.id===id);
    if(map)assert.equal(commands.length,1,'Cost adjustment must resolve exactly one map command.');
    for(const cmd of commands){
      assert.equal(cmd.battle.ap,from,'The archive changed; rebase this recipe before testing.');
      cmd.battle.ap=to;
    }
    for(const move of row.moves??[]){
      if(move.id!==id)continue;
      if(Number.isFinite(move.battle?.ap)){
        assert.equal(move.battle.ap,from);
        move.battle.ap=to;
      }
      // Calculator records may expose cost directly rather than in the battle command.
      if(Number.isFinite(move.ap)){
        assert.equal(move.ap,from);
        move.ap=to;
      }
    }
  }
  return row;
}
const page=recipes=>`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex,nofollow"><title>Private balance lab</title>
<style>body{font:1rem system-ui;max-width:42rem;margin:2rem auto;padding:0 1rem;color:#eee;background:#191522}button{font:inherit;margin:.25rem;padding:.5rem}li{margin:.5rem 0}a{color:#eee}</style>
<h1>Private balance lab</h1><p>Unconfirmed Workshop variants. Each starts from the archived unit. Public Workshop and the game are unchanged.</p>
<ul>${[...recipes.values()].map(r=>`<li><strong>${r.name}</strong> · Unconfirmed <button data-id="${r.id}" data-open="calc">Damage Calculator</button><button data-id="${r.id}" data-open="map">Matchup Lab → Map Browser</button></li>`).join('')}</ul><script>
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-id]');if(!b)return;
 const search='?unit='+encodeURIComponent(b.dataset.id)+'&mode=4';
 if(b.dataset.open==='calc'){
  localStorage.setItem('visions-workshop:last-party:v1',search);
  location.href='/damage-calculator';return;
 }
 const name=b.parentNode.querySelector('strong').textContent;
 const key='visions-workshop:formation-templates:v1';
 let rows=[];try{rows=JSON.parse(localStorage.getItem(key)||'[]');}catch{}
 if(!Array.isArray(rows))rows=[];
 const staged=[{name,search},{name:'Engelbert · Archive benchmark',search:'?unit=UN_LW_P_ENBT&mode=4'}];
 localStorage.setItem(key,JSON.stringify([...staged,...rows.filter(r=>!staged.some(s=>r.name===s.name))]));
 location.href='/matchup-lab';
});
</script>`;
export function privateLabFetch(fetchBase,recipes){
  return async request=>{
    const url=new URL(request.url);
    if(url.pathname==='/__private-balance-lab')return new Response(page(recipes),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow'}});
    if(url.pathname!=='/party-formation'||url.searchParams.get('view')!=='damage-inputs')return fetchBase(request);
    const bySlot=new Map();
    for(const [key,value] of url.searchParams.entries()){
      if(!unitKey(key)||!value.startsWith('UN_LAB_'))continue;
      const recipe=recipes.get(value);
      if(!recipe)return Response.json({error:'Unknown private variant.'},{status:404});
      bySlot.set(key==='unit'?1:Number(key[1]),recipe);
    }
    if(!bySlot.size)return fetchBase(request);
    for(const [slot,r] of bySlot)url.searchParams.set(slot===1?'unit':'p'+slot+'-unit',r.base);
    const response=await fetchBase(new Request(url,request));
    if(!response.ok)return response;
    const body=await response.json();
    const map=url.searchParams.get('battle')==='map';
    body.attackers=body.attackers.map(r=>bySlot.has(r.slot)?overlayLabReport(r,bySlot.get(r.slot),{map}):r);
    if(body.attacker)body.attacker=body.attackers.find(row=>row.slot===body.attacker.slot)??null;
    return Response.json(body,{headers:{'cache-control':'no-store','x-robots-tag':'noindex, nofollow'}});
  };
}
