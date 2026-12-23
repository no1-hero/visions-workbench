let formationActiveBuffCatalogCache;
async function formationActiveBuffCatalogResponse(){
  if(!formationActiveBuffCatalogCache){
    const [skills,effects,units,links]=await Promise.all([tableData('abilities'),tableData('effects'),tableData('units'),tableData('mastery-links')]);
    formationActiveBuffCatalogCache=JSON.stringify(formationActiveBuffCatalog(skills,effects,units,links));
  }
  return new Response(formationActiveBuffCatalogCache,{headers:{
    'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'
  }});
}
function renderOutsidePartyBuffs() {
  return '<div data-buff-what-if hidden><p class="source-note">What-if only. Choose an outside source and a recipient for a verified ally stat buff. This does not change your party or simulate a cast.</p><label>Recipient <select data-buff-what-if-target aria-label="What-if buff recipient"></select></label><label>Find an outside-party buff <input type="search" data-buff-what-if-search maxlength="100" placeholder="Ability, stat or donor"></label><ul class="formation-active-buff-list" data-buff-what-if-rows></ul><button type="button" class="button client-enamel" data-buff-what-if-more hidden>Show more</button></div>';
}
function renderFormationActiveBuffDialog(calculator=false){
  return `<dialog id="formation-active-buff-dialog"${calculator?" data-calculator-buff-dialog":""} class="client-stats-dialog formation-active-buff-dialog" aria-labelledby="formation-active-buff-title" closedby="any">
    <header class="client-modal-title"><h2 id="formation-active-buff-title">Active Buffs</h2><form method="dialog"><button class="button client-enamel">Close</button></form></header>
    <div class="formation-active-buff-body">
      <div class="formation-active-buff-toolbar"><p data-active-buff-unit></p><button class="button client-enamel" type="button" data-active-buff-add aria-expanded="false">Add buffs</button><button class="button client-enamel" type="button" data-buff-what-if-open aria-expanded="false">Browse outside-party buffs</button></div>
      <p data-active-buff-status role="status"></p>
      <div data-active-buff-report><p>Turn on buffs from the caster’s main-job abilities or Limit Break in Stats Details. Recipients show active buffs from allies here. Area buffs assume the formation is in range; single-target buffs go to the chosen recipient. Percentages use the recipient’s <strong>Basic</strong> stat. Attack-only bonuses count when turned on. Saved builds are unchanged.</p><section class="formation-buff-summary" data-active-buff-projection hidden aria-live="polite"></section><ul class="formation-active-buff-list" data-active-buff-selected></ul></div>
      <div data-active-buff-chooser hidden><label>Find a buff or effect<input type="search" data-active-buff-search placeholder="Ability or effect" maxlength="100"></label><ul class="formation-active-buff-list" data-active-buff-options></ul><button class="button client-enamel" type="button" data-active-buff-more hidden>Show more</button></div>
      ${renderOutsidePartyBuffs()}
    </div>
  </dialog>`;
}

function renderFormationPartyBuffDialog(){
  return `<dialog id="formation-party-buff-dialog" class="client-stats-dialog formation-active-buff-dialog" aria-labelledby="formation-party-buff-title" closedby="any">
    <header class="client-modal-title"><h2 id="formation-party-buff-title">Party Buffs</h2><form method="dialog"><button class="button client-enamel" autofocus>Close</button></form></header>
    <div class="formation-active-buff-body party-buff-body">
      <div class="party-buff-toolbar"><p data-party-buff-status role="status">Loading buffs…</p><div class="party-buff-actions" role="group" aria-label="Teamwide buff actions">
        <button type="button" class="button client-enamel" data-party-buff-all="on" disabled>Turn all on</button>
        <button type="button" class="button client-enamel" data-party-buff-all="off" disabled>Turn all off</button><button class="button client-enamel" type="button" data-buff-what-if-open aria-expanded="false">Browse outside-party buffs</button>
      </div></div>
      <p class="party-buff-note">Main-job and Limit Break buffs. Uses the same scenario as Stats Details without changing saved builds.</p>
      <div data-party-buff-list></div>
      ${renderOutsidePartyBuffs()}
    </div>
  </dialog>`;
}
