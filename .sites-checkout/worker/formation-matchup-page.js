function matchupCombatPicker(label, attribute, search=false, hidden=false){
  return `<div class="lab-combat-picker" data-lab-combat-picker${search?' data-lab-combat-search':''}${hidden?' hidden':''}><span>${label}</span><select ${attribute} aria-label="${label}"></select><div data-lab-combat-choices hidden></div></div>`;
}
function matchupButtonChoices(label, attribute, options){
  return `<div class="lab-choice-group" role="group" aria-label="${label}" data-lab-choice-group><span>${label}</span><input type="hidden" ${attribute} value="${options[0][0]}" data-choice-label="${options[0][1]}"><div class="lab-choice-buttons">${options.map(([value,text],i)=>`<button type="button" data-lab-value="${value}" aria-pressed="${i===0}">${text}</button>`).join('')}</div></div>`;
}
function matchupSavedPicker(label, attribute, empty, follow=false){
  return `<div class="lab-saved-picker" data-lab-saved-picker data-lab-empty-label="${empty}"${follow?' data-lab-follow':''}><span${follow?' hidden':''}>${label}</span><input type="hidden" ${attribute} value=""><div class="lab-choice-buttons"><button type="button" data-lab-open-saves aria-haspopup="dialog" aria-label="${label}: ${empty}">${empty}</button></div></div>`;
}
function workshopFormationMatchup(url){
  const requested=url?.searchParams.getAll('map')||[];
  const entry=requested.length===1?friendMapCatalog(workshopFriendPvpMaps()).entries.find(row=>row.key===requested[0]):null;
  const mapHref=entry?'/map-browser?'+new URLSearchParams({map:entry.key})+'#friend-map-detail':'/map-browser';
  const context=entry?'<p class="formation-matchup-note">Selected map: <a class="wiki-link" href="'+e(mapHref)+'">'+e(friendMapEntryTitle(entry).primary)+'</a>. Starting positions are reviewed in Map Browser.</p>':
    requested.length?'<p role="status">That map variant is unavailable. <a class="wiki-link" href="/map-browser">Choose a map again</a>.</p>':'';
  return layout('Matchup Lab',`<div class="canvas client-frame formation-matchup"><div class="client-titlebar"><h1>Matchup Lab</h1><p class="workshop-page-lead">Test what decides a matchup.</p></div>
    ${context}<form data-formation-matchup data-training-full-art="${e(JSON.stringify(Object.fromEntries(Object.entries(unitFullArt).flatMap(([id,art])=>art?.asset?[[id,art.asset]]:[]))))}" data-lab-revision="${e(workshopReleaseVersion)}" data-lab-exact-map="${e(entry?.key||'')}" data-lab-map-return="${requested.length&&!entry?'':e(mapHref)}">
      <div class="lab-enemy-warning" data-lab-enemy-warning><p role="status" data-lab-enemy-message>No opponent loaded. Choose P2 to see threats and answers for that team.</p><button type="button" data-lab-load-enemy>Load enemy formation</button></div>
      <p class="formation-matchup-note" data-lab-pinned-notice role="status" hidden></p>
      <section class="lab-quick-swap" data-lab-quick hidden aria-labelledby="lab-quick-title">
        <div class="lab-quick-heading"><h2 id="lab-quick-title">Compare one swap</h2><button type="button" data-lab-quick-reverse>Reverse attack</button></div>
        <div class="lab-quick-versus" data-lab-quick-versus></div>
        <p class="formation-matchup-note" data-lab-quick-direction></p>
        <div data-lab-quick-result></div><p class="formation-matchup-note" role="status" data-lab-quick-status></p>
        <div class="lab-quick-actions"><button type="button" data-lab-quick-open aria-haspopup="dialog">Choose equipment swap</button><button type="button" data-lab-quick-undo hidden>Undo preview</button></div>
      </section>
      <dialog class="lab-save-dialog lab-quick-dialog" data-lab-quick-dialog aria-labelledby="lab-quick-dialog-title">
        <div class="lab-quick-heading"><h2 id="lab-quick-dialog-title">Choose an equipment swap</h2><button type="button" data-lab-quick-close>Close</button></div>
        <div data-lab-quick-slots></div>
        <label>Find a replacement<input type="search" data-lab-quick-query maxlength="100" autocomplete="off" disabled></label>
        <button type="button" data-lab-quick-search disabled>Find replacements</button>
        <p role="status" data-lab-quick-dialog-status></p><div class="lab-quick-candidates" data-lab-quick-candidates></div>
        <div class="lab-quick-actions" data-lab-quick-pages hidden><button type="button" data-lab-quick-prev>Previous</button><button type="button" data-lab-quick-next>Next</button></div>
      </dialog>
      <div class="formation-matchup-sides lab-training-rosters">
        <section class="lab-roster-a"><div class="lab-team-heading"><h2><span class="lab-side-badge lab-side-a">P1</span> Your team</h2>${matchupSavedPicker('Your team source','data-lab-side="a"','Choose your team',true)}</div><div data-lab-members="a"></div></section>
        <section class="lab-roster-b"><div class="lab-team-heading"><h2><span class="lab-side-badge lab-side-b">P2</span> Opponent</h2>${matchupSavedPicker('Opponent source','data-lab-side="b"','Choose opponent',true)}</div><div data-lab-members="b"></div></section>
      </div>
      <section class="formation-matchup-controls" data-lab-quick-opponent aria-label="Practice formations" hidden>
        <p class="formation-matchup-note">Practice teams are unsaved and unequipped. WBEL legality is not checked.</p>
        <div class="lab-choice-buttons" data-lab-practice-sides></div>
        <p data-lab-practice-side-description></p>
        <div class="lab-choice-buttons">
          <button type="button" data-lab-pick-lineup>Pick my units</button>
          <button type="button" data-lab-generate-lineup>Build a team for me</button>
        </div>
        <p data-lab-practice-status role="status"></p>
        <div data-lab-practice-edit hidden>
          <ul data-lab-practice-roster aria-label="Selected practice units"></ul>
          ${matchupCombatPicker('Add a practice unit','data-lab-opponent data-lab-unit-picker',true)}
          <button type="button" data-lab-clear-opponent hidden>Clear practice lineup</button>
        </div>
      </section>
      <div class="lab-team-tools" role="group" aria-label="Matchup setup">
      ${matchupButtonChoices('Battle mode','name="mode"',[['4','Guild War / Arena'],['1','Quest']])}
      <div class="lab-compare-actions lab-training-controls" role="group" aria-label="Comparison controls"><details class="formation-matchup-controls lab-comparison-settings"><summary>Comparison settings</summary><div class="formation-matchup-goals lab-comparison-grid">
        <fieldset class="lab-comparison-fieldset"><legend>Goals &amp; ranking</legend>
          <div class="lab-comparison-thresholds"><label>Hit chance goal<input type="number" name="hit" value="100" min="1" max="100" step="1" required></label><label>Damage goal<input type="number" name="damage" value="15000" min="1" max="1000000" step="1" required></label></div>
          ${matchupButtonChoices('Rank attacks by','name="rank"',[['damage', 'Damage on hit'], ['reliable', 'Meets hit chance goal'], ['expected', 'Expected damage']])}
        </fieldset>
        <fieldset class="lab-comparison-fieldset"><legend>Attack setup</legend>
          ${matchupButtonChoices('Attack direction','name="facing"',[['front', 'Front'], ['side', 'Side'], ['back', 'Back']])}
          <label class="lab-comparison-distance">Panels apart (optional)<input type="number" name="panelDistance" min="1" max="40" step="1" inputmode="numeric" placeholder="Unknown"></label>
          <label class="formation-matchup-check"><input type="checkbox" name="defenses" checked> Assume supported kit defenses are active</label>
        </fieldset>
      </div></details>
      <button type="button" data-lab-open-map disabled>Open formations in Map Browser</button></div>
      <div class="lab-compare-actions lab-benchmark-actions"><button type="button" data-lab-benchmark-save>Save benchmark</button><button type="button" data-lab-benchmark-open hidden>Reopen benchmark</button></div></div>
      <p class="lab-setup-status" data-lab-status role="status"></p><p class="lab-setup-status" data-lab-benchmark-status role="status"></p>
      <div data-lab-freshness hidden><p data-lab-freshness-message role="status"></p><button type="button" class="button client-enamel" data-lab-recalculate>Recalculate</button></div>
      <div data-lab-board hidden>
        <div class="lab-training-toolbar"><div><strong>Training readout</strong><p class="formation-matchup-note">Forecast, not a replay or win prediction.</p></div><div class="lab-training-nav" role="group" aria-label="Training stations"><button type="button" data-training-jump="lab-threat-title">Threats</button><button type="button" data-training-jump="lab-opponent-answer-title" data-training-answers hidden>Answers</button><button type="button" data-training-jump="formation-matchup-setup-title">KO check</button><button type="button" data-training-jump="lab-training-pairings">All pairings</button><button type="button" data-training-jump="lab-training-swaps">Loadout swaps</button></div></div><p class="formation-matchup-note lab-training-context" data-lab-settings-summary></p>
        <p class="formation-matchup-note" data-lab-forecast-omissions hidden></p>
        <details class="formation-matchup-controls lab-swap lab-training-swap" open><summary id="lab-training-swaps">Compare one loadout swap</summary>
          <div data-lab-swap-verdict></div>
          <p class="lab-training-swap-lead">Test one item, Esper, Vision Card or support ability against the same opponent. Your saves stay unchanged.</p>
          <div class="lab-training-swap-actions" role="group" aria-label="Swap workflows">
            <button type="button" data-training-jump="lab-training-swap-find">Find a catalog swap</button>
            <button type="button" data-training-jump="lab-training-swap-saved">Compare a saved variant</button>
          </div>
          <div class="lab-swap-controls" id="lab-training-swap-saved" tabindex="-1">
            ${matchupButtonChoices('Baseline formation','data-lab-swap-side',[['a', 'Formation A'], ['b', 'Formation B']])}
            ${matchupSavedPicker('Saved variant','data-lab-swap-variant','Choose a saved variant')}
            <button type="button" class="button client-enamel" data-lab-swap-load disabled>Check swap</button>
          </div>
          <p role="status" data-lab-swap-status></p>
          <div data-lab-swap-picks hidden><div class="lab-swap-controls lab-training-attack-pickers">
            ${matchupCombatPicker('Opposing unit','data-lab-swap-target')}
            ${matchupCombatPicker('Outgoing attack','data-lab-swap-offense',true)}
            ${matchupCombatPicker('Selected opponent attack','data-lab-swap-defense',true)}
          </div><div class="lab-training-picker-notes">
            <p class="formation-matchup-note" data-lab-opener-scope>These are selected attacks, not AI predictions. The AI also considers hit chance and critical hits.</p>
            <p class="formation-matchup-note">Same mode, direction, kit defenses and distance. Prior chains and finisher setup are not applied.</p>
          </div>
          <div data-lab-swap-report></div>
          <details class="formation-matchup-controls lab-swap-sweep"><summary>Check this swap across saved matchups</summary>
            <p>Keep the same unit, incoming attack and response as above. Choose up to three saved opposing formations with that opponent. Each matchup keeps its own result.</p>
            <div class="lab-swap-controls">
              ${matchupSavedPicker('Opponent formation 1','data-lab-sweep-slot','Choose a saved opponent')}
              ${matchupSavedPicker('Opponent formation 2','data-lab-sweep-slot','Choose a saved opponent')}
              ${matchupSavedPicker('Opponent formation 3','data-lab-sweep-slot','Choose a saved opponent')}
              <button type="button" data-lab-sweep-run disabled>Check matchups</button>
            </div>
            <p role="status" data-lab-sweep-status></p><div data-lab-sweep-results></div>
          </details></div>
          <details class="formation-matchup-controls"><summary id="lab-training-swap-find">Find a swap that changes the result</summary>
            <p>Find one legal replacement against a fixed matchup. Does not certify league eligibility.</p>
            <div class="lab-swap-controls">
              ${matchupButtonChoices('Source','data-lab-swap-search-source',[['catalog', 'Equipment, Esper and VC catalog'], ['saved', 'Saved variants']])}
              ${matchupCombatPicker('Your unit','data-lab-swap-search-slot')}
              ${matchupCombatPicker('Opposing unit','data-lab-swap-search-target')}
              ${matchupButtonChoices('Goal','data-lab-swap-search-goal',[['survive', 'Survive the incoming hit'], ['hit', 'Meet the hit chance goal'], ['ko', 'KO at the hit chance goal'], ['sequence', 'Act first, survive, then respond']])}
              ${matchupCombatPicker('Fixed attack or response','data-lab-swap-search-move',true)}
              ${matchupCombatPicker('Compare incoming attack','data-lab-swap-search-incoming',true,true)}
              <button type="button" data-lab-swap-search-load disabled>Search swaps</button>
            </div>
            <details class="lab-swap-pool"><summary>Candidate pool and locks</summary>
              <div class="lab-swap-controls">
                <div data-lab-swap-catalog-controls>${matchupButtonChoices('Slot','data-lab-swap-search-field',[['','All unlocked'],['gear1','Equipment 1'],['gear2','Equipment 2'],['gear3','TMR'],['esper','Esper'],['card1','Main VC'],['card2','Sub VC']])}<label>Catalog filter<input type="search" data-lab-swap-search-query maxlength="100" placeholder="Name or effect"></label>
                <label>Page<input type="number" data-lab-swap-search-page value="1" min="1" step="1" max="10000"></label></div>
              </div>
              <fieldset class="lab-swap-locks"><legend>Keep slots unchanged</legend>
                <label><input type="checkbox" data-lab-swap-lock value="gear1"> Equipment 1</label><label><input type="checkbox" data-lab-swap-lock value="gear2"> Equipment 2</label><label><input type="checkbox" data-lab-swap-lock value="gear3"> TMR</label><label><input type="checkbox" data-lab-swap-lock value="esper"> Esper</label><label><input type="checkbox" data-lab-swap-lock value="card1"> Main VC</label><label><input type="checkbox" data-lab-swap-lock value="card2"> Sub VC</label>
                <label><input type="checkbox" data-lab-swap-search-reserve checked> Reserve teammate gear</label>
              </fieldset>
              <p data-lab-swap-catalog-note>Catalog checks one page at a time. It uses recorded item types and maximum available tiers, with no carried-over Esper board.</p>
            </details>
            <p role="status" data-lab-swap-search-status></p><div data-lab-swap-search-result></div>
          </details>
        </details>
        <section class="lab-threat-overview" aria-labelledby="lab-threat-title"><h2 id="lab-threat-title" tabindex="-1">Biggest threats</h2><div class="lab-threat-grid" data-lab-threats></div><div data-lab-threat-matrix></div></section>
        <section class="formation-matchup-controls lab-opponent-answers" data-lab-opponent-answers aria-labelledby="lab-opponent-answer-title" hidden><h2 id="lab-opponent-answer-title" tabindex="-1">Answers to this opponent</h2><div data-lab-opponent-answer-results></div></section>
        <section class="formation-matchup-setup" aria-labelledby="formation-matchup-setup-title"><div class="formation-matchup-focus"><h2 id="formation-matchup-setup-title" data-lab-setup-title tabindex="-1">Win condition</h2>${matchupCombatPicker('Focus target','name="target"')}</div>

          <div class="lab-threat-grid lab-focus-brief" data-lab-focus-brief aria-live="polite"></div>
          <section class="lab-gear-match" data-lab-gear-match aria-labelledby="lab-gear-title" hidden>
            <h3 id="lab-gear-title">Gear to know</h3><div data-lab-gear-result role="status"></div>
          </section>
          <details class="formation-matchup-controls">
            <summary>How much AGI changes the opening?</summary>
            <div class="formation-matchup-goals">${matchupCombatPicker('Your unit','data-lab-agi-unit')}</div>
            <div data-lab-agi-results aria-live="polite"></div>
            <label class="lab-opening-assumption">What if your unit starts with CT? <input type="number" data-lab-agi-start min="0" max="100" step="any" value="0"></label>
            <p class="formation-matchup-note">Opening timing only, not a win prediction. Base builds start at 0 CT and spend 100 per turn; no Haste, other combatants, buffs or casts. The optional starting CT is a what-if parameter.</p>
          </details>
          <details class="formation-matchup-controls"><summary data-lab-setup-summary>Starting chains and defenses</summary><p>Enter what your team has already changed on this target. Each target keeps its own setup while these formations and battle mode stay loaded.</p><div class="formation-matchup-goals">
            <label>Starting type chain<input type="number" name="typeLinks" min="0" max="20" step="1" value="0"></label>
            <label>Starting element chain<input type="number" name="elementLinks" min="0" max="20" step="1" value="0"></label>
            <label class="formation-matchup-check"><input type="checkbox" name="skipBarrier"> Barrier already broken</label>
            <label class="formation-matchup-check"><input type="checkbox" name="skipReraise"> Reraise already removed</label>
            <label class="formation-matchup-check"><input type="checkbox" name="skipCourage"> Courage already removed</label>
            <button type="button" data-lab-reset-setup>Reset this target</button>
          </div>
          </details><div data-lab-openers></div><details class="formation-matchup-controls"><summary>All attacks against this target</summary><div data-lab-finishers></div></details>
        </section>
        <details class="formation-matchup-controls lab-swap" data-lab-matrix><summary id="lab-training-pairings">All formation pairings</summary>
          <p class="formation-matchup-note">Expected damage = damage on hit × estimated hit chance. This comparison does not resolve positioning, turn order, or ally follow-ups.</p>
          <div class="formation-matchup-grid" data-lab-matchups></div>
        </details>

      </div>
      <dialog class="lab-save-dialog" data-lab-save-dialog aria-labelledby="lab-save-dialog-title"><h2 id="lab-save-dialog-title"></h2>
        <label>Search saved formations<input type="search" data-lab-save-search autocomplete="off" placeholder="Search by name"></label>
        <div class="lab-choice-buttons"><button type="button" data-lab-follow-button aria-pressed="false" hidden>Follow Current Formation</button><button type="button" data-lab-save-clear>Clear selection</button><button type="button" data-lab-save-close>Close</button></div>
        <p data-lab-save-count role="status"></p><ul data-lab-save-results></ul>
      </dialog>
    </form>
    <p class="formation-matchup-foot"><a href="/party-formation">Open Formation Builder</a> · <a href="/matchup-lab?view=single">Open single-hit comparison</a></p>
  </div><script type="module" src="/formation-matchup.v10.js?combat-pickers=1&amp;forecast-context=4"></script>`,'/matchup-lab',200,true);
}
