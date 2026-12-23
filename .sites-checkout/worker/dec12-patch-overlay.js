// Note-backed projection only. Keep the provenance of the separately verified archive.
function activeDec12Patch(){return apiSource.sourceSha256===dec12Patch.baseSha256;}
function applyDec12Patch(name, table){
  if(!activeDec12Patch())return table; // A new export must be reconciled, not blindly overlaid.
  if(name==='mastery-links'){
    return {...table,activation:{...table.activation,...dec12Patch.activation}};
  }
  const patch=dec12Patch[name];
  if(!patch||!['units','abilities','effects'].includes(name))return table;
  for(const [id,record] of Object.entries(patch)){
    if(name==='units'){
      if(!table[id])continue;
      const {masteryAbilityIds,resolvedAbilityIds,workshopServerPatch}=record;
      table[id]={...table[id],masteryAbilityIds,resolvedAbilityIds,workshopServerPatch};
    }else {
      if(record.archiveReference&&Object.hasOwn(table,id))continue;
      table[id]=record;
    }
  }
  return table;
}
function patchMasteryGrantNotice(unit){
  if(!unit?.workshopServerPatch?.reportedMasteryUnlockLevels?.length)return '';
  return '<p class="workshop-mastery-grant-note">Master Ability effects are modeled from the Dec. 12 patch notes. In-game quest grants are not verified.</p>';
}
function dec12PatchReport(unit){
  const p=unit?.workshopServerPatch;
  if(!p)return '';
  const levels=p.reportedMasteryUnlockLevels?.join(' / ');
  return '<details class="article workshop-patch-evidence"><summary>Dec. 12 patch evidence</summary>'+
    '<p>Reconstructed from the patch notes and matched proposals. The archived export is preserved.</p>'+patchMasteryGrantNotice(unit)+
    (levels?'<p>Reported Character Quest unlock levels: '+e(levels)+'.</p>':'')+
    (p.notes?.length?'<ul>'+p.notes.map(n=>'<li><strong>'+e(n.label)+':</strong> '+e(n.text)+
      (n.status==='reported-not-modeled'?' <small>(documented, not modeled)</small>':'')+'</li>').join('')+'</ul>':'')+'</details>';
}
