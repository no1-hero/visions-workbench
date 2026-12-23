const materiaNames={HP:'HP',TP:'TP',AP:'AP',ATK:'ATK',MAG:'MAG',DEF:'DEF',SPR:'SPR',AGI:'AGI',DEX:'DEX',LUCK:'Luck',
  ACCURACY:'Accuracy',EVADE:'Evasion',CRITIC_RATE:'Critical Rate',CRITIC_EVADE:'Critical Evasion',ALL_ELEMENTS_RES:'All Elemental Res',
  ACQUIRED_AP:'Acquired AP',AP_CONSUMPTION:'AP Consumption',MAX_DAMAGE:'Damage Limit',
  HEAL_POWER:'Healing Power',INCREASE_REACTION_BLOCK_CHANCE:'Reaction Block Rate',CRITIC_DAMAGE:'Critical Damage',
  DEFENSE_PENETRATION:'DEF Piercing Rate',SPIRIT_PENETRATION:'SPR Piercing Rate',PARALYZE_RES:'Paralysis Res'};
const materiaGroupNames={HP:'Vital',TP:'Technical',DF:'Shield',MDF:'Barrier',LCK:'Luck',AVO:'Dodge',CAV:'Avoid',
  AP:'Active',ATK:'Assault',MGK:'Magic',DEX:'Dex',HIT:'Aim',CRT:'Critical',SPD:'Speed'};
const materiaPositions=['I','F','W','H','O','S'];
const materiaGroup=group=>materiaGroupNames[group.slice(4)]||group;
const materiaType=(key)=>materiaNames[key]||(/^RES_(SLASH|PIERCE|STRIKE|MISSILE|MAGIC)_ATK_PENETRATION$/.test(key)?
  key.split('_')[1][0]+key.split('_')[1].slice(1).toLowerCase()+' Attack Res Piercing Rate':
  key.endsWith('_ATK')?key.slice(0,-4).toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())+' Attack':
  key.toLowerCase().replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase()));
const materiaValue=(calc,n)=>(n>0?'+':'')+Number(n).toLocaleString('en-US')+(calc==='percent'?'%':'');
const materiaLabel=([type,calc,n])=>materiaType(type)+' '+materiaValue(calc,n);
const materiaPerkGroups=['Core Stats','Accuracy, Evasion & Critical','Status Resistances','Element & Attack Resistance',
  'Debuff Resistance','Element & Attack Power','Penetration','Resources, Healing & Timing','Other'];
// Only the display order changes; these groups still classify the same perks.
const materiaPerkUiGroups=[...materiaPerkGroups.slice(0,5),materiaPerkGroups[7],...materiaPerkGroups.slice(5,7),materiaPerkGroups[8]];
// Truststone Skill.json order and archived offensive stone skill lists agree.
const materiaAttackTypeUiOrder=['SLASH','STRIKE','PIERCE','MISSILE','MAGIC'];
const materiaElementUiOrder=['FIRE','WATER','LIGHTNING','EARTH','WIND','ICE','LIGHT','DARK'];
const materiaPerkUiRank=new Map([
  'DEFENSE_PENETRATION','SPIRIT_PENETRATION',
  ...materiaAttackTypeUiOrder.map(type=>'RES_'+type+'_ATK_PENETRATION'),
  ...materiaElementUiOrder.map(type=>type+'_ATK'),...materiaAttackTypeUiOrder.map(type=>type+'_ATK')
].map((type,rank)=>[type,rank]));
function materiaPerkGroup(type){
  if(/^(HP|TP|AP|ATK|MAG|DEF|SPR|AGI|LUCK)$/.test(type))return materiaPerkGroups[0];
  if(type==='DEX'||/ACCURACY|EVADE|CRITIC/.test(type))return materiaPerkGroups[1];
  if(/PENETRATION|PIERCING/.test(type))return materiaPerkGroups[6];
  if(/DEBUFF_RES/.test(type))return materiaPerkGroups[4];
  if(/^(FIRE|ICE|WIND|EARTH|LIGHTNING|WATER|LIGHT|DARK|SLASH|PIERCE|STRIKE|MISSILE|MAGIC|ALL_ELEMENTS|ALL_ATTACKS)_RES$/.test(type))return materiaPerkGroups[3];
  if(/(?:_RES)$/.test(type))return materiaPerkGroups[2];
  if(/_ATK$|MAX_DAMAGE|DAMAGE/.test(type))return materiaPerkGroups[5];
  if(/AP|HEAL|TIME|REACTION/.test(type))return materiaPerkGroups[7];
  return materiaPerkGroups[8];
}
function materiaCatalog(data,{rarity,includeEquipped=[]}={}) {
  const legacy=new Set(includeEquipped);
  const perkRecord=id=>({id,name:data.skills[id].map(materiaLabel).join(' / '),group:materiaPerkGroup(data.skills[id][0][0])});
  return {
    source:data.source,positions:materiaPositions,perkGroups:materiaPerkUiGroups,
    sets:Object.fromEntries(Object.entries(data.sets).map(([key,levels])=>[key,{name:materiaGroup(key),
      bonuses:Object.fromEntries(Object.entries(levels).map(([size,skill])=>[size,(data.skills[skill]||[]).map(materiaLabel)]))}])),
    stones:Object.entries(data.stones).filter(([id,s])=>!rarity||s.rarity===rarity||legacy.has(id)).map(([id,s])=>{
      const allowed=s.skills.filter(k=>data.skills[k]?.length);
      const perks=[...new Map(allowed.sort((a,b)=>Math.max(...data.skills[a].map(x=>Math.abs(x[2])))-Math.max(...data.skills[b].map(x=>Math.abs(x[2]))))
        .map(k=>[data.skills[k].map(([t,c])=>t+'|'+c).join(','),perkRecord(k)])).values()].sort((a,b)=>
        materiaPerkUiGroups.indexOf(a.group)-materiaPerkUiGroups.indexOf(b.group)||
        (materiaPerkUiRank.get(data.skills[a.id][0][0])??Infinity)-(materiaPerkUiRank.get(data.skills[b.id][0][0])??Infinity)||
        a.name.localeCompare(b.name,'en'));
      const shown=new Set(perks.map(x=>x.id));
      return {id,slot:s.slot,group:s.group,rarity:s.rarity,legacy:Boolean(rarity&&s.rarity!==rarity),name:materiaGroup(s.group)+' · '+s.rarity,maxSkill:s.maxSkill,perks,
        alternatePerks:allowed.filter(id=>!shown.has(id)).map(perkRecord)};
    })
  };
}
function materiaPreview(data,search,tmr) {
  const stats={},sets=[],perks=[],errors=[],stoneIds=[],perkIds=[];
  if (!tmr) return {stats,sets,perks,errors,stoneIds,perkIds};
  const stones=(search.get('stat-stones')||'').slice(0,600).split(',');
  const selectedPerks=(search.get('stat-perks')||'').slice(0,1100).split(',');
  const counts=[{},{}]; const winners=new Map();
  for (const [index,position] of materiaPositions.entries()) {
    const id=stones[index];
    const stone=Object.hasOwn(data.stones,id)?data.stones[id]:null;
    stoneIds.push(stone?.slot===position?id:'');
    perkIds.push('','');
    if(!stone||stone.slot!==position) {
      if(id)errors.push('Truststone '+position+': incompatible slot.');
      continue;
    }
    for (const [key,value] of Object.entries(stone.stats)) stats[key]=(stats[key]||0)+value;
    const side=counts[index<3?0:1];
    side[stone.group]=(side[stone.group]||0)+1;
    for(let i=0;i<Math.min(2,stone.maxSkill);i++){
      const selected=selectedPerks[index*2+i];
      if(!selected)continue;
      if(!stone.skills.includes(selected)||!data.skills[selected]?.length){errors.push('Truststone '+position+': perk not available.');continue;}
      perkIds[index*2+i]=selected;
      for (const [type,calc,value] of data.skills[selected]) {
        const key=type+'|'+calc+'|'+Math.sign(value);
        const entry={type,calc,value,slot:position,skillId:selected,counted:true};
        const prior=winners.get(key);
        if (prior&&Math.abs(prior.value)>=Math.abs(value)) entry.counted=false;
        else {if(prior)prior.counted=false;winners.set(key,entry);}
        perks.push(entry);
      }
    }
  }
  for (const [i,side] of counts.entries()) {
    for(const [group,count] of Object.entries(side)) {
      if(count<2)continue;
      const id=data.sets[group]?.[count];
      if(!id) continue;
      sets.push({side:i?'Right':'Left',group,name:materiaGroupNames[group.slice(4)]||group,count,skillId:id,effects:data.skills[id]||[]});
    }
  }
  return {stats,sets,perks,errors,stoneIds,perkIds,source:data.source};
}
function partyTruststonePreview(data,stones,perks,tmr) {
  const empty={stats:{},sets:[],perks:[],errors:[],stoneIds:materiaPositions.map(()=>''),perkIds:materiaPositions.flatMap(()=>['',''])};
  const stoneIds=stones.split(','),perkIds=perks.split(',');
  if(!stones&&!perks)return empty;
  const errors=[];
  if(stones.length>600||perks.length>1100||stoneIds.length>materiaPositions.length||perkIds.length>materiaPositions.length*2)
    return {...empty,errors:['Truststone data contains too many slots or perks.']};
  if(!tmr)return {...empty,errors:['Equip a compatible TMR before applying Truststones.']};
  for(const [i,position] of materiaPositions.entries()){
    const id=stoneIds[i];
    const stone=id&&Object.hasOwn(data.stones,id)?data.stones[id]:null;
    if(id&&(stone?.slot!==position||stone?.rarity!=='UR'))errors.push('Truststone '+position+': choose a UR stone for this position.');
    for(const [j,perk] of perkIds.slice(i*2,i*2+2).entries()){
      if(!perk)continue;
      if(!stone||j>=stone.maxSkill||!stone.skills.includes(perk)||!Object.hasOwn(data.skills,perk)||!data.skills[perk].length)
        errors.push('Truststone '+position+': this perk is not available for the selected stone.');
    }
  }
  if(errors.length)return {...empty,errors};
  return materiaPreview(data,new URLSearchParams({'stat-stones':stones,'stat-perks':perks}),tmr);
}

const boardElements={42:'Fire',43:'Ice',44:'Wind',45:'Earth',46:'Lightning',47:'Water',48:'Light',49:'Dark'};
const boardEffects={2:'Max TP',3:'Max AP',22:'DEF',50:'All Elemental Res',84:'Poison Res',85:'Blind Res',
  86:'Sleep Res',87:'Silence Res',88:'Paralysis Res',89:'Confusion Res',90:'Charm Res',91:'Petrify Res',92:'Toad Res',
  96:'Slow Res',97:'Stop Res',99:'Immobilize Res',100:'Disable Res',101:'Berserk Res',102:'Doom Res',
  151:'Initial AP',313:'Evocation Magic'};
const boardEffectName=(type,calc)=>boardElements[type]?boardElements[type]+(calc===3?' Res':' Attack'):
  boardEffects[type]||teamEffectLabel(type,calc)||'Effect '+type;
const boardEffectValue=(type,calc,value)=>calc===3&&Number.isFinite(value)?
  ((value>0?'+':'')+value+'%'):teamEffectString(type,calc,value);
function esperBoard(data,esper) {
  const record=data.boards[esper.id];
  if(!record)return null;
  return {id:esper.id,name:teamName(esper),source:{sha256:data.sha256,topology:esperLayout.source},budgets:record.budgets.map(([level,base,extra],i)=>({stage:i+1,level,base,extra,sp:base+extra})),
    nodes:record.nodes.map(([id,sp,awake,recordId,rows,name])=>{
      // Rotate 60° clockwise: Madeen's Accuracy begins upper-right and MAG points right.
      const [q,r]=esperLayout.positions[id];
      return {id,sp,awake,recordId,position:[-r,q+r],effects:rows,
        label:cleanReportText(name||'')||rows.map(([type,calc,value])=>boardEffectName(type,calc)+' '+boardEffectValue(type,calc,value)).join(' / ')||'Linked ability'};
    }),
    edges:record.lines.map(i=>esperLayout.edges[i]).filter(Boolean)};
}
function calculateBoard(board,ids,stage) {
  if(!board)return null;
  const budget=board.budgets[stage-1];
  if(!budget)return null;
  const selected=new Set(ids),seen=new Set([0]);
  let changed=true;
  while(changed) {
    changed=false;
    for(const [a,b] of board.edges) {
      if(seen.has(a)&&selected.has(b)&&!seen.has(b)){seen.add(b);changed=true;}
      if(seen.has(b)&&selected.has(a)&&!seen.has(a)){seen.add(a);changed=true;}
    }
  }
  const nodes=board.nodes.filter(n=>selected.has(n.id));
  const spent=nodes.reduce((a,b)=>a+b.sp,0);
  const valid=nodes.length===selected.size&&nodes.every(n=>seen.has(n.id)&&n.awake<=stage)&&spent<=budget.sp;
  const totals=new Map(),unresolved=[];
  if(valid)for(const node of nodes) {
    if(!node.effects.length) unresolved.push({nodeId:node.id,recordId:node.recordId});
    for(const [type,calc,value,linked] of node.effects) {
      const name=boardEffectName(type,calc);
      if(!Number.isFinite(value)||linked||![1,2,3].includes(calc)||name.startsWith('Effect ')){
        unresolved.push({nodeId:node.id,recordId:node.recordId,type,calc,value,linked});continue;
      }
      const k=type+'|'+calc;
      const r=totals.get(k)||{type,calc,name,value:0,nodes:[]};
      r.value+=value;r.nodes.push(node.id);totals.set(k,r);
    }
  }
  return {id:board.id,name:board.name,stage,budget,selected:nodes.map(n=>n.id),spent,remaining:budget.sp-spent,valid,totals:[...totals.values()],unresolved,source:board.source};
}
