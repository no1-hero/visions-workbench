// Private WBEL accuracy research. Reuse Formation's permanent stat math, not a separate build simulator.
function wbelHitBase(unit,skills,effects,supports=[]){
  const raw=unit.statsByTier?.at(-1);
  if(!permanentJobBaseline(unit,raw).baseline||!permanentUnitBoard.units[unit.id])return null;
  const member={number:1,items:{unit},params:new URLSearchParams(),raw:{unit:raw},reincarnation:reincarnationProfile(unit,'max'),supports};
  const report=partyPermanentProjection(member,{gear:[],rows:[],ledger:[]},[],skills,effects,{entries:[]},{entries:[]},[],[member],2);
  const keys=['dex','luk','spd','hit','avd','ap'];
  const stats=Object.fromEntries(keys.map(key=>{
    const row=report.stats.find(r=>r.key===key);
    // With loadout and active effects deliberately absent, an empty supported Accuracy/Evasion lane adds zero.
    return [key,Number.isFinite(row?.value)?row.value:key==='hit'||key==='avd'?0:null];
  }));
  return keys.every(key=>Number.isFinite(stats[key]))?stats:null;
}
function wbelHitSupport(unit,skills,effects,base,stat,required=[]){
  let best=null;
  const type=stat==='hit'?155:156;
  for(const choice of partySupportChoices(unit,skills)){
    if(required.some(x=>x.id===choice.id))continue;
    const skill=skills[choice.id];
    const buffs=[...(skill.effectIds?.self??[]),...(skill.data.target===0?skill.effectIds?.target??[]:[])];
    if(!buffs.some(id=>{
      const buff=effects[id];return buff?.data&&!buff.data.turn&&!buff.data.continues?.length&&
        sourceEffectFields(buff).some(row=>row.type===type&&row.calc===1&&row.value>0&&!row.turns&&!row.conditions.length&&!row.tags.length&&!row.linkedId&&(!row.timing));
    }))continue;
    const stats=wbelHitBase(unit,skills,effects,[...required,choice]);
    const gain=stats?stats[stat]-base[stat]:0;
    if(gain>0&&(!best||gain>best.gain))best={id:choice.id,name:choice.name,gain,stats};
  }
  return best;
}
function wbelSumLayers(base,layers){
  const out={...base};
  for(const patch of Object.values(layers))for(const [k,v] of Object.entries(patch))out[k]=(out[k]??0)+v;
  return out;
}
function wbelDiff(next,base){
  return Object.fromEntries(Object.entries(next).map(([k,v])=>[k,v-(base[k]??0)]).filter(([,v])=>v));
}
function wbelSubAgi(unit,basic,cards,rules,skills,effects,exclude=[]){
  const picks=[];
  for(const card of cards){
    if(exclude.includes(card.id))continue;
    for(const elder of elderCardEligible(card)?[false,true]:[false]){
      const rows=teamCardRows([{number:2,items:{unit,card2:card},elder}],unit,rules,4,effects,skills);
      for(const row of rows)if(!row.note&&row.type===26&&row.calc===2&&row.value>0&&row.value<=6){
        picks.push({id:card.id,name:teamName(card),elder,percent:row.value,value:Math.round(basic.spd*row.value/100),buff:row.buff});
      }
    }
  }
  return picks.sort((a,b)=>b.percent-a.percent||Number(a.elder)-Number(b.elder)||a.id.localeCompare(b.id))[0]??null;
}
function wbelHitInvestment(unit,skills,effects,cards,rules,tmrs,agiCards,baseline){
  const basic=permanentJobBaseline(unit).baseline;
  if(!basic||!baseline)return null;
  const main=partyMainJobDefaults(unit,skills)[0];
  const core=wbelHitBase(unit,skills,effects,main?[main]:[]);
  if(!core)return null;
  const second=wbelHitSupport(unit,skills,effects,core,'hit',main?[main]:[]);
  const native=second?.stats??core;
  const tmr=tmrs.find(item=>gearFits(item,unit,rules));
  const esper=rules.espers.UN_LW_S_MDEN, raw=esper?.variants?.[2]?.stats;
  if(!raw)return null;
  const choice=wbelDefenderCardChoices(unit,cards,rules,skills,effects,basic,native,true);
  const pc=wbelCardLayers(choice,basic);
  const agi=wbelSubAgi(unit,basic,agiCards,rules,skills,effects,[choice?.main.card.id,choice?.sub.card.id]);
  const layers={supports:wbelDiff(native,baseline),tmr:tmr?{spd:8}:{},
    stones:tmr?{spd:3,luk:31}:{},stoneSets:tmr?{spd:3,luk:Math.floor(basic.luk*.15)}:{},stonePerks:tmr?{luk:Math.floor(basic.luk*.10)}:{},
    esperRaw:{spd:raw.spd,dex:raw.dex,luk:raw.luk},esperBoard:{hit:22},
    gear:{hit:28},gearBestowed:{hit:20},mainParty:{luk:Math.floor(basic.luk*.42),hit:25},
    subParty:{luk:Math.floor(basic.luk*.21),hit:13,spd:agi?.value??0},extraBestowed:{hit:8},...pc.layers};
  const stats=wbelSumLayers(baseline,layers);
  return {stats,base:baseline,layers,basicLuck:basic.luk,supports:[main?.name,second?.name].filter(Boolean),supportIds:[main?.id,second?.id].filter(Boolean),esper:esper.name,esperId:'UN_LW_S_MDEN',
    cards:pc.cards,subAgi:agi,tmr:tmr?{id:tmr.id,name:teamName(tmr),rawAgi:8}:null};
}
function wbelCardLayers(choice,basic,projection){
  const layers={},cards=[];
  for(const [key,slot,pick] of [['mainCard','Main',choice?.main],['subCard','Sub',choice?.sub]]){
    if(!pick)continue;
    const {card,grants,raw}=pick;
    const delta={};
    const add=(k,v)=>{if(v)delta[k]=(delta[k]??0)+v;};
    if(raw)layers[key+'Raw']=Object.fromEntries(['spd','dex','luk','avd','hit'].filter(k=>raw[k]).map(k=>[k,raw[k]]));
    for(const r of grants){
      const k=({25:'dex',26:'spd',27:'luk',155:'hit',156:'avd'})[r.type];
      if(k)add(k,r.calc===1?r.value:Math.round(basic[k]*r.value/100));
    }
    layers[key+'Bestowed']=delta;
    cards.push({id:card.id,name:teamName(card),slot,raw:raw?{spd:raw.spd??0,dex:raw.dex??0,luk:raw.luk??0}:null,
      bestowed:grants.map(({type,calc,value,buff})=>({type,calc,value,buff}))});
  }
  return {layers,cards};
}
function wbelDefenderCardChoices(unit,cards,rules,skills,effects,basic,core,offense=false){
  const compare=(a,b)=>b.score-a.score||a.card.id.localeCompare(b.card.id);
  const choices=[[],[]], mode=4;
  const score=s=>offense?55*s.dex**.2+.5*s.luk**.96+s.hit:1.1*s.spd**.9+.5*s.luk**.96+s.avd;
  for(const card of Object.values(cards)){
    const raw=card.data.status?.at(-1);
    if(!raw)continue;
    for(let i=0;i<2;i++){
      const field=i?'card2':'card1';
      const member={items:{unit,[field]:card},elder:false};
      const grants=teamWinners(teamPersonalCardRows(member,rules,mode,skills,effects).filter(r=>
        ((r.type===(offense?155:156))&&r.calc===1)||((offense?[25,26,27]:[26,27]).includes(r.type)&&[1,2].includes(r.calc))));
      const delta={spd:i?0:raw.spd??0,dex:i?0:raw.dex??0,luk:i?0:raw.luk??0,avd:0,hit:0};
      for(const r of grants){
        const key=({25:'dex',26:'spd',27:'luk',155:'hit',156:'avd'})[r.type];
        delta[key]+=r.calc===1?r.value:Math.round(basic[key]*r.value/100);
      }
      choices[i].push({card,grants,raw:i?null:raw,score:score(wbelSumLayers(core,{card:delta}))});
    }
  }
  for(const group of choices)group.sort(compare);
  const picks=choices[0].slice(0,2).flatMap(main=>{
    const sub=choices[1].find(x=>x.card.id!==main.card.id);
    return sub?[{main,sub,score:main.score+sub.score}]:[];
  }).sort((a,b)=>b.score-a.score||a.main.card.id.localeCompare(b.main.card.id));
  return picks[0]??null;
}
function wbelDefenderInvestment(unit,skills,effects,cards,rules,tmrs,agiCards,baseline){
  const raw=unit.statsByTier?.at(-1);
  const basic=permanentJobBaseline(unit,raw).baseline;
  if(!basic||!permanentUnitBoard.units[unit.id])return null;
  const anchor=partyMainJobDefaults(unit,skills)[0];
  const native=wbelHitBase(unit,skills,effects,anchor?[anchor]:[]);
  if(!native)return null;
  const second=wbelHitSupport(unit,skills,effects,native,'avd',anchor?[anchor]:[]);
  const supports=[anchor,second].filter(Boolean), core=second?.stats??native;
  const choice=wbelDefenderCardChoices(unit,cards,rules,skills,effects,basic,core);
  const esper=rules.espers.UN_LW_S_TSLP, esperRaw=esper?.variants?.[2]?.stats;
  if(!choice||!esperRaw)return null;
  const {main,sub}=choice, grants=[...main.grants,...sub.grants];
  const member={number:1,items:{unit,card1:main.card,card2:sub.card,esper},params:new URLSearchParams('elder-awoken=0'),raw:{unit:raw,card1:main.raw,card2:sub.card.data.status?.at(-1)},
    esperStage:3,reincarnation:reincarnationProfile(unit,'max'),supports};
  const projection=partyPermanentProjection(member,{gear:[],rows:[],ledger:[]},grants,skills,effects,{entries:[]},{entries:[]},[],[member],4);
  const stats=Object.fromEntries(['spd','luk','avd'].map(k=>[k,projection.stats.find(r=>r.key===k)?.value??0]));
  if(!Number.isFinite(stats.spd)||!Number.isFinite(stats.luk)||!Number.isFinite(stats.avd))return null;
  const tmr=tmrs.find(item=>gearFits(item,unit,rules));
  const tmrRawAgi=tmr?.data.status?.at(-1)?.spd??0;
  const personal=wbelCardLayers(choice,basic);
  const agi=wbelSubAgi(unit,basic,agiCards,rules,skills,effects,[main.card.id,sub.card.id]);
  const start=Object.fromEntries(['spd','luk','avd'].map(k=>[k,baseline[k]]));
  const layers={supports:wbelDiff(Object.fromEntries(Object.keys(start).map(k=>[k,core[k]])),start),
    tmr:tmr?{spd:tmrRawAgi}:{},stones:tmr?{spd:3,luk:31}:{},stoneSets:tmr?{spd:3,luk:Math.floor(basic.luk*.15),avd:5}:{},stonePerks:tmr?{luk:Math.floor(basic.luk*.10)}:{},
    esperRaw:{spd:esperRaw.spd,luk:esperRaw.luk},esperBoard:{avd:22},gear:{avd:58},
    mainParty:{luk:Math.floor(basic.luk*.42),avd:25},subParty:{luk:Math.floor(basic.luk*.21),avd:13,spd:agi?.value??0},
    ...Object.fromEntries(Object.entries(personal.layers).map(([id,d])=>[id,Object.fromEntries(Object.entries(d).filter(([k])=>k in start))]))};
  const high=wbelSumLayers(start,layers),low=wbelSumLayers(start,{...layers,gear:{avd:45}});
  return {base:start,layers,high,low,native:stats,esper:esper.name,tmr:tmr?{id:tmr.id,name:teamName(tmr),rawAgi:tmrRawAgi}:null,
    subAgi:agi,cards:personal.cards,supports:supports.map(x=>x.name),supportIds:supports.map(x=>x.id),esperId:'UN_LW_S_TSLP'};
}
function wbelHitCommands(unit,skills){
  const formation=unit.formationAbilityIds??{}, j25=new Set(formation.j25??[]);
  const normals=Object.entries(unit.abilityJobIndices??{}).filter(([,job])=>job===1).map(([id])=>id);
  const core=[...(unit.archive?.abilityIds??unit.abilityIds??[])].find(id=>skills[id]?.data?.type===0);
  const entries=[[core,'Basic'],...[...new Set([...(formation.mainActives??[]),...normals,...j25])].map(id=>[id,j25.has(id)?'J25':'Main job']),[formation.limit,'LB']];
  const seen=new Set();
  return entries.flatMap(([id,slot])=>{
    const resolved=id&&(unit.resolvedAbilityIds?.[id]??id);
    const row=skills[resolved],d=row?.data;
    if(!d||seen.has(resolved)||![0,1].includes(d.type)||!(d.type===0||d.eff_type===2||d.eff_type===7||d.eff_type===8)||!(d.atk_type>0))return [];
    // Unconditional selected archive action only; transformed follow-ups and activated buff windows are not substituted.
    if(d.type!==0&&d.cost_type!==0)return [];
    if(d.type!==0&&!Number.isFinite(d.cost_ap))return [];
    seen.add(resolved);
    return [{id:resolved,name:abilityNames[resolved]??row.name??'Basic attack',slot,ap:d.cost_ap??0,
      range:Number.isFinite(d.range_l)?d.range_l:null,uses:Number.isFinite(d.count)?d.count:null,
      attackType:d.atk_type,gh:d.hit===100,bonus:d.hit===100?0:Number.isFinite(d.hit)?d.hit:0}];
  });
}
// Transcribed from the owner-provided WBEL Balance original stat-panel captures.
const wbelRecordedTargets={
  UN_LW_P_DRZA:{stats:{spd:121,luk:708,avd:221},file:'image-14.webp',sha256:'F3A54B19D96119D65180EF5C432948FEB8E83DA80C75460B218A7231644B0AFD'},
  UN_LW_P_DRIS:{stats:{spd:113,luk:724,avd:170},file:'image-17.webp',sha256:'E2A2C4F20CE0540825EEE64EFAED55BCFC459A76AD0CF20CAF3C019220DABD62'},
  UN_LW_P_FALM:{stats:{spd:121,luk:724,avd:221},file:'image-18.webp',sha256:'295B19962DA5E1DD91C476884EEF868160DBC19A0611265E793266BDE9EC641A'},
  UN_FF7_P_YUFE:{stats:{spd:105,luk:748,avd:188},file:'image-19.webp',sha256:'FF36E3B239FAC3D80B274444DC83C4A83B4C9FC573B58C041E73A79A38DD7802'}
};
// Owner-reviewed draft counterplay calls; not derived from the selected matchup.
const wbelAccuracyReviewedFailures=new Set(['UN_LW_P_HYOO','UN_LW_P_SDLE']);
const wbelLocalProjectionDb={
  prepare(){return {bind(){return this;}};},
  async batch(statements){return statements.map(()=>({results:[]}));}
};
const wbelProjectionKey=async records=>{
  const stable=records.filter(row=>Object.hasOwn(wbelRoster,row.id)).sort((a,b)=>a.id.localeCompare(b.id,'en'));
  const raw=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(stable)));
  return Array.from(new Uint8Array(raw),x=>x.toString(16).padStart(2,'0')).join('');
};
let wbelProjectionMemo=null,wbelProjectionEmbedded=null;
async function buildWbelAccuracySnapshot(records){
  records??=await listApiUnits(wbelLocalProjectionDb);
  const [skills,effects,cards,rules,equipment,boardData]=await Promise.all([tableData('abilities'),tableData('effects'),tableData('vision-cards'),tableData('team-rules'),tableData('equipment'),tableData('esper-boards')]);
  const roster=new Map(records.map(x=>[x.id,x]));
  const referenceTmrs=['AF_ACC_LW_KTON_02_1','AF_ACC_LW_ELSR_02_1','AF_ACC_LW_VOLK_01_1']
    .map(id=>equipment[id]).filter(item=>gearFitsSlot(item,'gear3')&&item?.data.status?.at(-1)?.spd===8);
  const defenderCards=Object.values(cards).filter(card=>{
    const raw=card.data.status?.at(-1);
    if(!raw)return false;
    if(raw.spd>0||raw.luk>0)return true;
    return (card.data.self_buffs??[]).some(entry=>teamLinkedEffects(
      [entry.self_buff,entry.add_self_buff_awake,entry.add_self_buff_lvmax].filter(Boolean),skills,effects
    ).some(([type,calc,value])=>value>0&&(type===156&&calc===1||[26,27].includes(type)&&[1,2].includes(calc))));
  });
  const tiers={1:0,2:0,3:0},controls=[];
  const accuracyCards=Object.values(cards).filter(card=>{
    const raw=card.data.status?.at(-1);
    return raw&&(raw.dex>0||raw.luk>0||defenderCards.includes(card)||(card.data.self_buffs??[]).some(entry=>teamLinkedEffects(
      [entry.self_buff,entry.add_self_buff_awake,entry.add_self_buff_lvmax].filter(Boolean),skills,effects
    ).some(([type,calc,value])=>value>0&&(type===155&&calc===1||type===25&&[1,2].includes(calc)))));
  });
  const agiCards=Object.values(cards).filter(card=>(rules.cards[card.id]??[]).some(([,rows])=>rows.some(([type,calc])=>type===26&&calc===2)));
  const rows=Object.entries(wbelRoster).flatMap(([id,entry])=>{
    const unit=roster.get(id);
    if(entry.eligible!==true||![1,2,3].includes(entry.tier)){
      if(unit&&['UN_LW_P_HYOO','UN_LW_P_SDLE','UN_LW_P_SDLE_01','UN_LW_P_RYER_02','UN_FF8_P_SIFR','UN_FMAM_P_EDWD','UN_LW_P_SLEN','UN_LW_P_VSTR','UN_LW_P_SYLV','UN_FFX2_P_YUNA'].includes(id))
        controls.push({id,name:teamName(unit),investment:id==='UN_FFX2_P_YUNA'?wbelHitInvestment(unit,skills,effects,accuracyCards,rules,referenceTmrs,agiCards,wbelHitBase(unit,skills,effects)):null,eligibility:entry.eligible===false?'Banned in snapshot':'Not confirmed in snapshot'});
      return [];
    }
    tiers[entry.tier]++;
    const base=unit?wbelHitBase(unit,skills,effects):null;
    const accuracy=base?wbelHitSupport(unit,skills,effects,base,'hit'):null,evade=base?wbelHitSupport(unit,skills,effects,base,'avd'):null;
    const opening=unit?(mapOpeningJobAp[unit.jobs?.[0]?.id]??mapOpeningJobAp[permanentJobBaseline(unit).jobs?.[0]?.job]??null):null;
    const inherent=base?base.hit-(reincarnationProfile(unit,'max').values.hit??0):null;
    return [{id,name:unit?teamName(unit):id,slug:unit?.workshop?.slug??null,portrait:unit?partyUnitPortrait(unit):null,job:unit?.jobs?.[0]?.name??null,tier:entry.tier,element:unit?.elementIds?.[0]??null,
      base,accuracy,evade,evadeInherent:base?base.avd-(reincarnationProfile(unit,'max').values.avd??0):null,recordedTarget:wbelRecordedTargets[id]??null,defenderInvestment:base?wbelDefenderInvestment(unit,skills,effects,defenderCards,rules,referenceTmrs,agiCards,base):null,inherent,opening,investment:base?wbelHitInvestment(unit,skills,effects,accuracyCards,rules,referenceTmrs,agiCards,base):null,reviewedFailure:wbelAccuracyReviewedFailures.has(id),moves:unit?wbelHitCommands(unit,skills):[]}];
  });

  const ring=equipment.AF_LW_RNG_005_6;
  const ringVerified=ring?.data.status?.at(-1)?.hit===28&&gearFitsSlot(ring,'gear1')&&
    teamLinkedEffects(ring.abilityIds??[],skills,effects).some(([type,calc,value])=>type===155&&calc===1&&value===20);
  function boardLoadout(id,stat){
    const board=esperBoard(boardData,rules.espers[id]);
    if(!board)return null;
    const selected=new Set();
    const nodes=board.nodes.filter(n=>n.effects.some(([type,calc,value,linked])=>type===stat&&calc===1&&value>0&&!linked));
    for(const n of nodes){
      const route=planEsperPath(board,selected,3,n.id);
      if(!route.available)return null;
      for(const added of route.added)selected.add(added);
    }
    const result=calculateBoard(board,[...selected],3);
    return result?.valid&&result.totals.some(t=>t.type===stat&&t.calc===1&&t.value===22)?{nodes:result.selected,spent:result.spent}:null;
  }
  const hitBoard=boardLoadout('UN_LW_S_MDEN',155), evadeBoard=boardLoadout('UN_LW_S_TSLP',156);
  for(const row of rows){
    if(row.investment){
      if(hitBoard)row.investment.esperBoard=hitBoard;
      if(ringVerified&&gearFits(ring,roster.get(row.id),rules))
        row.investment.gearItem={id:ring.id,name:teamName(ring),type:'AFGROW_AIM_50'};
    }
    if(row.defenderInvestment&&evadeBoard)row.defenderInvestment.esperBoard=evadeBoard;
  }
  rows.sort((a,b)=>a.name.localeCompare(b.name,'en'));
  return {rows,tiers,controls,version:wbelSheetInfo.revision,archive:apiSource.exportDate};
}
async function wbelEmbeddedAccuracy(){
  wbelProjectionEmbedded??=new Response(new Blob([Uint8Array.from(atob(wbelAccuracyBuilt.gzip),c=>c.charCodeAt(0))]).stream()
    .pipeThrough(new DecompressionStream('gzip'))).text().catch(error=>{wbelProjectionEmbedded=null;throw error;});
  return new Response(await wbelProjectionEmbedded,{headers:{'Content-Type':'application/json; charset=utf-8'}});
}
async function wbelAccuracyData(db){
  const embedded=typeof wbelAccuracyBuilt!=='undefined';
  if(embedded){
    const changes=await db.batch([
      db.prepare("SELECT slug FROM pages WHERE kind = 'unit' LIMIT 1"),
      db.prepare('SELECT slug FROM hidden_catalog_units LIMIT 1')
    ]);
    if(changes.length===2&&changes.every(x=>Array.isArray(x.results)&&x.results.length===0))return wbelEmbeddedAccuracy();
  }
  const records=await listApiUnits(db), key=await wbelProjectionKey(records);
  if(embedded&&key===wbelAccuracyBuilt.key)return wbelEmbeddedAccuracy();
  if(wbelProjectionMemo?.key!==key){
    const entry={key,pending:buildWbelAccuracySnapshot(records)};
    wbelProjectionMemo=entry;
    entry.pending.catch(()=>{if(wbelProjectionMemo===entry)wbelProjectionMemo=null;});
  }
  return json(await wbelProjectionMemo.pending);
}
async function wbelAccuracyPage(url,db){
  const endpoint='/wbel/accuracy';
  if(url.searchParams.get('view')==='data')return wbelUnlistedResponse(await wbelAccuracyData(db));
  if(url.searchParams.get('view')==='formation'){
    const p=url.searchParams, id=p.get('unit');
    if(!id||wbelRoster[id]?.eligible!==true||url.search.length>12000)return wbelUnlistedResponse(json({error:'Use a legal WBEL unit in the first Formation slot.'},400));
    const source=new URL('/party-formation',url);
    for(const [key,value] of p)if(key!=='view'&&/^(?:p[2-3]-)?(?:unit|gear[1-3](?:-observed|-tier)?|esper(?:-stage|-board|-resonance)?|card[12](?:-tier)?|support[12]|trust-stones|trust-perks|reincarnation|sub-rank|elder-awoken|vision-mastery|account-mastery60|statue-[a-z]+|mode)$/.test(key))source.searchParams.append(key,value);
    if(source.searchParams.get('mode')==='1')return wbelUnlistedResponse(json({error:'Use a competitive Formation rather than Quest mode.'},400));
    const result=await partyBuilder(source,db,true);
    if(!result.ok)return wbelUnlistedResponse(result);
    const payload=await result.json(), relevant=new Set(['spd','dex','luk','hit','avd','ap']);
    const stats=payload.permanent?.stats?.filter(r=>relevant.has(r.key));
    if(!stats?.length)return wbelUnlistedResponse(json({error:'Formation could not resolve these stats.'},422));
    return wbelUnlistedResponse(json({id,mode:payload.mode,stats,unresolved:payload.permanent.unresolved??[]}));
  }
  return wbelUnlistedResponse(layout('WBEL Evasion & Accuracy','<link rel="preload" as="fetch" crossorigin="anonymous" href="/wbel/accuracy?view=data"><div class="canvas client-frame wbel-page wbel-accuracy"><div class="client-titlebar"><h1>Evasion &amp; Accuracy</h1><p class="workshop-page-lead">Compare hit rates at equal investment.</p></div><details class="wa-wbel-navigation"><summary>WBEL tools</summary>'+wbelNavigation(endpoint)+'</details>'+
    '<section class="team-report wbel-accuracy-panel" data-wbel-accuracy><p role="status" data-hit-load>Loading the league snapshot…</p></section><script async src="/wbel-accuracy.v1.js"></script><link rel="stylesheet" href="/wbel-accuracy.v1.css"></div>',endpoint,200,true));
}
