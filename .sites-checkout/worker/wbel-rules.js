// Game cost and tournament cost are intentionally separate.
export function checkWbelLineup({core=[],team=[],burned=[],cap=null,commander=false}, roster){
  const lookup=id=>Object.hasOwn(roster,id)?roster[id]:null;
  const names=id=>lookup(id)?.name??'Unit not matched to the WBEL sheet';
  const isEligible=id=>lookup(id)?.eligible===true;
  const count=(ids,tier)=>ids.filter(id=>lookup(id)?.tier===tier).length;
  const lineup=team.filter(Boolean), picks=core.filter(Boolean), validPicks=picks.filter(isEligible);
  const coreIssues=[], teamIssues=[];
  const checkEntries=(ids,issues)=>{
    if(new Set(ids).size!==ids.length)issues.push('A unit can only appear once.');
    for(const id of new Set(ids)){
      const status=lookup(id)?.eligible;
      if(status!==true)issues.push(names(id)+': '+(status===false?'banned in the WBEL sheet.':'eligibility needs confirmation.'));
    }
  };
  checkEntries(picks,coreIssues);checkEntries(lineup,teamIssues);
  if(picks.length!==6)coreIssues.push('Choose six core units ('+picks.length+'/6).');
  if(count(validPicks,1)>2)coreIssues.push('The core may have at most two Tier 1 units.');
  if(picks.length===6&&count(validPicks,2)<1)coreIssues.push('The core needs at least one Tier 2 unit.');
  if(picks.length===6&&count(validPicks,3)<1)coreIssues.push('The core needs at least one Tier 3 unit.');
  for(const [element,name] of [[7,'Light'],[8,'Dark']])
    if(validPicks.filter(id=>lookup(id)?.element===element).length>1)coreIssues.push('You may draft only one '+name+' core unit.');

  if(lineup.length!==3)teamIssues.push('Choose three battle units ('+lineup.length+'/3).');
  if(count(lineup,1)>1)teamIssues.push('Bring at most one Tier 1 unit.');
  if(lineup.length===3&&count(lineup,1)>0&&count(lineup,3)===0)teamIssues.push('Bring a Tier 3 unit with your Tier 1.');
  const coreSet=new Set(validPicks),flex=[...new Set(lineup.filter(id=>!coreSet.has(id)))];
  const coreUsed=new Set(lineup.filter(id=>coreSet.has(id))).size;
  if(lineup.length===3&&coreUsed<2)teamIssues.push('At least two battle units must come from your drafted core.');
  if(coreUsed>=2){
    for(const id of flex){
      if(![2,3].includes(lookup(id)?.tier))teamIssues.push(names(id)+' is not a Tier 2 or Tier 3 flex.');
      if(burned.includes(id))teamIssues.push(names(id)+' has already been used as flex this phase.');
    }
  }
  if(commander)teamIssues.push('Commander abilities are banned.');
  const known=lineup.every(id=>isEligible(id)&&Number.isInteger(lookup(id)?.cost));
  const cost=known?lineup.reduce((sum,id)=>sum+lookup(id).cost,0):null;
  if(Number.isInteger(cap)&&cap>0&&cost!==null&&cost>cap)teamIssues.push('Tournament cost is '+(cost-cap)+' over your event cap.');
  return {coreIssues,teamIssues,coreUsed,flex,cost,lineupCount:lineup.length,valid:!coreIssues.length&&!teamIssues.length};
}

// Candidates are evidence only. Exact current IDs and the existing lineup
// checker decide which, if any, can be shown as a legal unit replacement.
export function selectWbelNativeSwap(candidates,{core=[],team=[],burned=[],cap=null}={},roster){
  if(!Array.isArray(candidates)||team.filter(Boolean).length!==3||core.filter(Boolean).length!==6||
     (cap!==null&&(!Number.isInteger(cap)||cap<=0)))return null;
  let choice=null, budgetChoice=null;
  for(const row of candidates.slice(0,120)){
    const slot=row?.slot-1;
    if(!Number.isInteger(slot)||slot<0||slot>=3||row.from!==team[slot]||team.includes(row.to)||
      !Object.hasOwn(roster,row.from)||!Object.hasOwn(roster,row.to)||roster[row.to].eligible!==true||
      typeof row.move!=='string'||!Array.isArray(row.lost)||row.lost.some(effect=>typeof effect!=='string'))continue;
    const next=team.map((id,i)=>i===slot?row.to:id);
    const result=checkWbelLineup({core,team:next,burned,cap},roster);
    if(!result.valid){
      const capOnly=cap!==null&&result.cost>cap&&!result.coreIssues.length&&result.teamIssues.length===1&&result.teamIssues[0].startsWith('Tournament cost is ');
      if(!capOnly)continue;
      for(let i=0;i<next.length;i++){
        if(i===slot)continue;
        for(const id of core){
          if(!id||next.includes(id)||roster[id]?.eligible!==true||roster[id].tier!==roster[next[i]]?.tier||!(roster[id].cost<roster[next[i]].cost))continue;
          const after=checkWbelLineup({core,team:next.map((item,j)=>i===j?id:item),burned,cap},roster);
          if(!after.valid||after.cost===null)continue;
          const option={row,cost:after.cost,uncutCost:result.cost,cut:{slot:i+1,from:next[i],to:id,saved:result.cost-after.cost}};
          if(!budgetChoice||row.lost.length<budgetChoice.row.lost.length||
            (row.lost.length===budgetChoice.row.lost.length&&option.cut.saved<budgetChoice.cut.saved))budgetChoice=option;
        }
      }
      continue;
    }
    if(cap!==null&&result.cost===null)continue;
    const gap=row.rarityGap??0, prior=choice?.row.rarityGap??0;
    if(!choice||gap<prior||gap===prior&&(row.lost.length<choice.row.lost.length||
      row.lost.length===choice.row.lost.length&&result.cost<choice.cost))choice={row,cost:result.cost};
  }
  return choice??budgetChoice;
}
