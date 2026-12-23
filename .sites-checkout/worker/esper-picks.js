// Editorial 3v3 recommendations, not a combat formula. These weights value
// common PvP matchups, turn economy and modifiers that bypass mitigation.
function esperPickValue(label,type,calc,value) {
  const m=Math.abs(value);
  if(!Number.isFinite(m)||!m||type===313)return null;
  if(type===26)return [m*6,'More AGI helps the unit take turns sooner.'];
  if([314,315,329,368,369,372,373].includes(type))return [m*.82,'Helps get damage through the listed defense.'];
  if(type===350)return [m*.85,'Helps prevent enemy reaction abilities.'];
  if(type===363)return [m*.9,'Cuts the strength of incoming debuffs.'];
  if(type===511&&/\bMan Res\b/i.test(label))return [m*2.2,'Reduces damage from human units, a common PvP matchup.'];
  if(type===120&&/\bMan Eater\b/i.test(label))return [m*1.4,'Boosts damage against human targets.'];
  if(type===120)return [m*.30,'Extra damage against the listed species; matchup dependent.'];
  if(type===119)return [m*.53,'Extra damage against the listed element; matchup dependent.'];
  if(type===316)return [m*1.3,'Lowers AP costs across repeated casts.'];
  if(type===190)return [m*.92,'Increases AP gained when the unit receives AP.'];
  if(type===151)return [m*1.8,'Gives the unit more AP for its opening turn.'];
  if(type===184)return [m*.16,'Reduces activation time for the abilities named by the node.'];
  if(type===312)return [m*.005,'Raises the ceiling for hits already reaching the damage cap.'];
  if(type===357)return [m*.54,'Limits damage buildup from elemental chains.'];
  if([310,311,528,532].includes(type))return [m*1.35,'Strong mitigation against the listed kind of incoming damage.'];
  if([517,518].includes(type))return [m*1.75,'Improves a broad category of damage.'];
  if(type===521)return [m*.75,'Linked TP-consumption damage effect; the exact condition is not modeled here.'];
  if(type===501)return [m*.95,'Adds sustain when the effect applies.'];
  if(type===155)return [m*1.38,'Helps attacks connect against evasive units.'];
  if(type===156)return [m*1.1,'Good value on a unit already built for evasion.'];
  if(type===159)return [m*.68,'Reduces incoming critical hits.'];
  if(type===157||type===158)return [m*.90,'Improves the output of a crit-focused build.'];
  if(type===22||type===24)return [m*1.30,'Adds bulk against attacks that check this defense.'];
  if(type===50)return [m*1.7,'Adds resistance across all elements.'];
  if(type>=42&&type<=49)return calc===3?[m*.8,'Targeted bulk against this element.']:[m*1.14,'Improves damage for attackers of this element.'];
  if(type>=61&&type<=65)return calc===3?[m*1.05,'Useful bulk against teams that lean on this attack type.']:[m*1.12,'Useful on attackers that use this damage type.'];
  if(type===21||type===23)return [m*1.12,'Boosts the main stat for a matching attacker.'];
  if(type===27)return [m*1.28,'Helps both accuracy and evasion.'];
  if(type===1)return [m*.95,'Extra HP is useful even outside specific matchups.'];
  if(type===347)return [m*.9,'Improves recovery on a healer.'];
  if(type===191)return [m*.55,'Useful if the team is built around summoning.'];
  if((type>=84&&type<=102||type===549)&&calc===3)return [m*.48,'Matchup tech against the listed ailment.'];
  if(type===84&&calc===1)return [m*.43,'Useful in a build that repeatedly attempts to inflict Poison.'];
  if(type===2||type===3)return [m*.48,'Raises the cap for a battle resource.'];
  return null;
}
function esperBoardPicks(board) {
  if(!board)return [];
  const stage=board.budgets.length;
  const ranked=[];
  for(const node of board.nodes) {
    if(!node.id||node.sp<=0||!node.effects.length||node.effects.some(([type])=>type===313))continue;
    const path=planEsperPath(board,new Set(),stage,node.id);
    if(!path.available)continue;
    const effects=node.effects.map(([type,calc,value,ref])=>({type,calc,ref,rating:esperPickValue(node.label,type,calc,value)})).filter(x=>x.rating);
    if(!effects.length)continue;
    effects.sort((a,b)=>b.rating[0]-a.rating[0]);
    const best=effects[0];
    const score=effects.reduce((sum,x)=>sum+x.rating[0],0)/(1+node.sp/240+(path.cost-node.sp)/620);
    ranked.push({key:best.type+'|'+best.calc+'|'+(best.ref||''),score,nodeId:node.id,name:node.label,sp:node.sp,
      pathSp:path.cost,requiresAwakening:node.awake,reason:best.rating[1]});
  }
  ranked.sort((a,b)=>b.score-a.score||a.pathSp-b.pathSp||a.sp-b.sp||a.nodeId-b.nodeId);
  const seen=new Set();
  return ranked.filter(({key})=>!seen.has(key)&&(seen.add(key),true)).slice(0,3).map(({key,score,...pick})=>pick);
}
function esperEvocation(esper) {
  const record=esperCatalogMeta.evocationById[esper.id];
  return record?{...record,name:cleanReportText(record.name)}:null;
}
