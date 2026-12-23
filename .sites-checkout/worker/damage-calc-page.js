function workshopDamagePage(lab=false,selectedCheck='',allowRoleFilter=false,component=false) {
  const title=lab?'Matchup Lab':'Damage Calculator';
  const whole=new Set(['hits','typeLinks','elementLinks','damageCap','targetHP','targetMaxHP','panelDistance','distanceStart','distanceFull','barrierHits','limitedHits']);
  const number = (name,label,value=0,min=0,max=1000000,suffix='',mode='')=>`<label class="damage-control"${mode?' data-scale-mode="'+mode+'" hidden':''}><span>${label}</span><span class="damage-input"><input type="number" name="${name}" value="${value}" min="${min}" max="${max}" step="${whole.has(name)?'1':'any'}">${suffix?'<span aria-hidden="true">'+suffix+'</span>':''}</span></label>`;
  const select=(name,label,values)=>`<label class="damage-control"><span>${label}</span><select name="${name}">${values.map(([key,text])=>`<option value="${key}">${text}</option>`).join('')}</select></label>`;
  const counter=(name,label)=>`<div class="damage-counter">
    ${number(name,label,0,0,20)}
    <div class="damage-counter-buttons" role="group" aria-label="${label}">
      <button type="button" class="button client-enamel" data-chain-step="-1" data-chain-key="${name}" aria-label="Remove one ${label.toLowerCase()} link">−</button>
      <button type="button" class="button client-enamel" data-chain-step="1" data-chain-key="${name}" aria-label="Add one ${label.toLowerCase()} link">+</button>
    </div>
  </div>`;
  const defenseLabel=(key,label)=>`<strong data-damage-res-label="${key}"><img alt="" width="26" height="26" hidden><span>${label}</span></strong>`;
  const resist = (key,label)=>`<div class="damage-hit-adjust-line">${defenseLabel(key,label)}${number(key+'Down','Reduction',0,0,1000,'pts')}</div>`;
  const piercing=(key,label)=>`<div class="damage-hit-adjust-line">${defenseLabel(key,label)}${number(key==='damage'?'damageReductionPen':key+'Pen','Piercing rate',0,0,100,'%')}</div>`;
  const toggle=(key,label,region)=>`<label class="damage-toggle"><input type="checkbox" name="${key}"${region?` aria-controls="${region}"`:""}> ${label}</label>`;
  const settingsButton=(key,label,attribute='')=>`<button type="button" class="button client-enamel" ${attribute} data-damage-settings="${key}" aria-haspopup="dialog" aria-controls="damage-settings">${label}</button>`;
  const settingsLink=(key,label)=>`<button type="button" class="button client-enamel" data-damage-settings="${key}" aria-controls="damage-settings-${key}">${label}</button>`;
  const settingsPane=(key,attribute,body)=>`<section class="damage-override-pane" id="damage-settings-${key}" data-settings-pane="${key}" ${attribute} hidden><div class="damage-adjust-fields">${body}</div></section>`;
  const resistanceNames={...permanentResLabels,def:'DEF',mnd:'SPR',
    pdr:permanentCombatLabels['physical-dr'],mdr:permanentCombatLabels['magic-dr']};
  const markup=`<div class="canvas client-frame damage-calc"><header class="client-titlebar damage-title">
  <h1>${title}</h1>${workshopPageLead('damage')}
  <nav class="damage-title-links" aria-label="Related Workshop tools">
    <a class="button client-enamel" href="/effects-guide/damage-tiers">Damage Tiers</a>
    ${lab?workshopToolLink('/damage-calculator','Damage Calculator','∑'):''}
  </nav>
  </header>
  ${lab?`<section class="damage-panel matchup-lab-panel" aria-labelledby="matchup-title" data-matchup-lab>
    <h2 id="matchup-title">Compare two builds</h2><p class="source-note">Pin a forecast, then change your build below. Keep the target, chain counts, and battle setup the same. Use the target picker for a saved defender. Lab edits stay separate from your calculator and formations.</p>
    <div class="matchup-actions"><button type="button" class="button client-enamel" data-matchup-pin disabled>Pin current as A</button>
    <button type="button" class="button client-enamel" data-matchup-clear hidden>Clear A</button>
    <button type="button" class="button client-enamel" data-matchup-share disabled>Copy comparison link</button></div>
    <input type="url" aria-label="Comparison link" data-matchup-link hidden readonly>
    <p data-matchup-status role="status"></p><div class="matchup-cards" data-matchup-cards></div>
    <details data-matchup-breakdown hidden><summary>Where the damage differs</summary><p class="source-note">Totals at each damage stage. A dash means that stage didn’t apply. A shared link preserves this result, not the editable builds.</p>
    <table><thead><tr><th scope="col">Stage</th><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead><tbody data-matchup-differences></tbody></table></details>
    <label>Saved attacker build <select data-matchup-build-select><option value="">No saved unit builds in this browser</option></select></label>
    <p data-matchup-build-status role="status" class="source-note"></p>
  </section>`:''}
  <form class="damage-layout" data-damage-calc data-resistance-names="${e(JSON.stringify(resistanceNames))}" data-ailment-names="${e(JSON.stringify(permanentAilmentLabels))}" data-piercing-names="${e(JSON.stringify(permanentCombatLabels))}" aria-label="Damage inputs">
    <section id="damage-forecast" class="damage-panel damage-forecast" aria-labelledby="damage-forecast-title">
      <div class="damage-forecast-heading"><h2 id="damage-forecast-title">Matchup</h2></div>
      <div class="damage-battle-modes" role="group" aria-label="Battle mode">
        <span>Battle mode</span>
        ${[[4,'Guild War / Arena'],[1,'Quest']].map(([id,label])=>`<button class="button client-enamel" type="button" data-damage-battle-mode="${id}" aria-pressed="${id===4}">${label}</button>`).join('')}
      </div>
      <p class="source-note" data-damage-battle-mode-status role="status" hidden></p>
      <div class="damage-matchup-picks">
        <button type="button" class="damage-forecast-unit damage-forecast-ally" data-forecast-attacker aria-haspopup="dialog" aria-controls="damage-picker" data-forecast-pick="attacker">
          <span class="damage-forecast-portrait"><img class="damage-unit-art" alt="" width="64" height="64" hidden><span aria-hidden="true">◆</span></span>
          <span class="damage-forecast-identity"><small>Attacker</small><strong data-unit-name>Choose attacker</strong><small data-forecast-build-source hidden></small><span class="damage-unit-element" data-unit-element hidden><img alt="" width="18" height="18"><span></span></span></span>
        </button>
        <button type="button" class="damage-forecast-command" aria-haspopup="dialog" aria-controls="damage-picker" data-forecast-pick="ability"><small>Ability</small><strong data-forecast-move>Choose a move</strong><span data-forecast-tags hidden></span></button>
        <button type="button" class="damage-forecast-unit damage-forecast-foe" data-forecast-target aria-haspopup="dialog" aria-controls="damage-picker" data-forecast-pick="target">
          <span class="damage-forecast-portrait"><img class="damage-unit-art" alt="" width="64" height="64" hidden><span aria-hidden="true">◆</span></span>
          <span class="damage-forecast-identity"><small>Target</small><strong data-unit-name>Choose target</strong><small data-forecast-build-source hidden></small><span class="damage-unit-element" data-unit-element hidden><img alt="" width="18" height="18"><span></span></span></span>
        </button>
      </div>
      <div class="damage-formation-stat-tools" data-damage-formation-stat-tools hidden>
        <button class="button client-enamel" type="button" data-damage-formation-inspect="attacker" hidden>Attacker Stats Details</button>
        <button class="button client-enamel" type="button" data-damage-formation-inspect="defender" hidden>Target Stats Details</button>
      </div>
      <div class="damage-side-settings" data-damage-only role="group" aria-label="Customize matchup">
        <div class="damage-side-control-group" role="group" aria-label="Attacker controls">
          <span>Attacker</span>
          ${settingsButton('attack','Attacker settings','data-edit-attacker')}
          ${settingsButton('attacker-kit','Attacker kit effects','data-damage-kit-button="attacker" hidden')}
        </div>
        <div class="damage-side-control-group" role="group" aria-label="Target controls">
          <span>Target</span>
          ${settingsButton('defense','Target settings','data-edit-target')}
          ${settingsButton('defender-kit','Target kit defenses','data-damage-kit-button="defender" hidden')}
          ${settingsButton('effects','Active target effects')}
        </div>
        <div class="damage-side-control-group" role="group" aria-label="Whole hit controls">
          <span>This hit</span>
          ${settingsButton('hits','Chains, hits, &amp; dmg limit')}
        </div>
      </div>
      <aside class="damage-mini-matchup" data-damage-mini-matchup aria-label="Compact matchup" hidden>
        <button type="button" class="button client-enamel" data-mini-collapse aria-expanded="true">Collapse matchup</button>
        <div data-mini-picks>
          <button type="button" data-mini-pick="attacker" aria-haspopup="dialog" aria-controls="damage-picker" aria-label="Change attacker">Attacker</button>
          <button type="button" data-mini-pick="ability" aria-haspopup="dialog" aria-controls="damage-picker" aria-label="Change ability">Ability</button>
          <button type="button" data-mini-pick="target" aria-haspopup="dialog" aria-controls="damage-picker" aria-label="Change target">Target</button>
        </div>
      </aside>
      <section data-damage-only class="damage-grant-offer" aria-label="Formation grants" data-damage-formation-grants hidden>
        <span>Available Formation grants</span>
        <div data-damage-formation-grant-buttons></div>
        <p class="source-note">Select a grant only if it was cast on this attacker before the predicted hit.</p>
      </section>
      <p class="source-note" data-damage-prompt hidden></p><p class="error" data-damage-error role="alert" hidden></p>
      <div class="damage-forecast-source">
      <div hidden data-damage-ability-choice>
        ${select('attackerSlot','Attacker',[['','Choose an attacker'],['manual','Enter attack manually']])}
        ${select('ability','Ability',[['','Choose a move']])}
      </div>
      <p class="damage-formation-status" data-damage-formation aria-live="polite" hidden></p>
      <p class="source-note" data-damage-ability-status hidden></p>
      <button class="button client-enamel damage-import-secondary" type="button" data-damage-options-load hidden>Refresh Formation slots</button>
      <label class="damage-follow-toggle" title="Refresh selected Formation slots as you edit. Saved and recent builds stay fixed."><input type="checkbox" data-damage-follow> Follow Current Formation</label>
      <div class="damage-adjust-actions" data-damage-formation-stale hidden><p class="source-note" role="status">Current Formation changed. This forecast still uses the previously loaded builds.</p><button type="button" class="button client-enamel" data-damage-refresh-stale>Use updated Formation builds</button></div>
      <p class="source-note" data-formation-import-result role="status" hidden></p>
      <div hidden>${select('target','Target',[['','Choose a target'],['custom','Custom target']])}</div>
      <p class="source-note" data-target-status aria-live="polite" hidden></p>
      <div class="damage-target-identity" data-target-controls hidden>
        <div hidden>${select('targetTier','Enemy stat row',[])}</div>
        <div class="damage-target-rows" data-target-rows role="group" aria-label="Target stat profiles"></div>
        <p class="source-note" data-target-profile-notice role="status" hidden></p>
      </div>
      </div>
      <fieldset data-healing-inputs class="damage-healing-inputs" hidden><legend>Healing recipient</legend>
        ${select('healRecipient','Choose recipient',[['self','Self'],['custom','Custom ally']])}
        <p data-healing-target-note class="source-note"></p>
        <details class="damage-advanced"><summary>Adjust healing inputs</summary>
          <div class="damage-adjust-grid" data-heal-mag-fields>
            ${number('healMag','Caster MAG','',0,99999)}
            ${number('healCasterFaith','Caster Faith','',0,100)}
            ${number('healTargetFaith','Recipient Faith','',0,100)}
          </div>
          <div class="damage-adjust-grid">
            ${number('healPower','Healing Power adjustment','',-300,500,'%')}
            ${number('healMaxHp','Recipient Max HP','',1,999999)}
            ${number('healCurrentHp','Recipient current HP','',1,999999)}
          </div>
          <p class="source-note">Blank fields use loaded values where available. Enter current HP to account for overheal.</p>
        </details>
      </fieldset>
      <a href="#damage-result" class="button client-enamel damage-mobile-result-link" data-damage-result-link hidden>View damage forecast</a>
    </section>
    <section tabindex="-1" id="damage-result" class="damage-panel damage-result" aria-label="Damage breakdown"><div class="damage-result-header"><h2 data-forecast-heading>Damage breakdown</h2>
      <button type="button" class="button client-enamel damage-kit-quick" data-attacker-kit-quick aria-pressed="false" hidden><span data-buffs-quick-label>Buffs active</span> <strong data-kit-quick-status>No</strong></button>
    </div>
    <p class="source-note" data-forecast-omissions hidden></p>
    <div class="damage-forecast-summary">
    <div class="damage-result-number">
      <dl class="damage-forecast-odds" data-damage-forecast-odds data-damage-only hidden>
        <div><dt>Accuracy</dt><dd data-damage-hit-chance aria-live="polite">—</dd></div>
      </dl>
      <div class="damage-forecast-hit-values"><div class="damage-result-value"><span data-forecast-label>Normal hit</span><output data-forecast-total aria-label="Normal hit damage" aria-live="polite">—</output></div>
      <div class="damage-result-value damage-crit-result" data-damage-only><span data-forecast-crit-label>Critical hit</span><output data-forecast-crit-total aria-label="Critical hit damage" aria-live="polite">—</output></div></div>
      ${!lab?'<button type="button" class="button client-enamel damage-result-choose" data-damage-result-choose data-forecast-pick="ability" aria-haspopup="dialog" aria-controls="damage-picker" hidden>Choose Ability</button>':''}
      <p class="source-note" data-healing-forecast-note hidden></p>
      <button type="button" class="button client-enamel damage-result-next" data-damage-result-next data-result-pick="ability" aria-haspopup="dialog" aria-controls="damage-picker" hidden>Choose ability</button>
    </div>
    <div data-damage-only>
      <div class="damage-forecast-health" data-forecast-health hidden>
        <div class="damage-hp-caption"><span class="damage-hp-label"><b data-forecast-hp-target></b><small>Target HP</small></span><strong data-forecast-hp></strong></div>
        <div class="damage-hp-track" aria-hidden="true"><span data-hp-loss></span><span data-hp-left></span></div>
        <p class="damage-visually-hidden" data-forecast-health-source></p>
      </div>
      <figure class="damage-impact" data-damage-impact hidden>
          <figcaption><strong>Impact on this move</strong><span data-damage-impact-delta></span></figcaption>
          <ol data-damage-impact-factors aria-label="Largest forecast factors"></ol>
          <p data-damage-impact-factors-note class="source-note" hidden>Each line compares the hit with just that factor removed. These differences don’t add together.</p>
          <div class="damage-impact-row"><span>Before adjustments</span><b data-damage-impact-before></b><span class="damage-impact-track" aria-hidden="true"><span data-damage-bar-before></span></span></div>
          <div class="damage-impact-row"><span>With adjustments</span><b data-damage-impact-after></b><span class="damage-impact-track" aria-hidden="true"><span data-damage-bar-after></span></span></div>
      </figure>
    </div>
    </div>
    <div data-damage-only>
      <ul class="damage-preview-states" data-damage-preview-states aria-label="What happens on this hit" aria-live="polite" hidden></ul>
      <p class="source-note" data-damage-result-certainty hidden></p>
      <fieldset class="damage-state" data-damage-state hidden><legend>Conditional effects</legend><div data-damage-state-fields></div><p class="source-note" data-damage-state-summary aria-live="polite"></p></fieldset>
      <p class="source-note" data-damage-active-context hidden></p>
      <details class="damage-outcomes" data-damage-outcomes hidden><summary>Possible outcomes and Accuracy goal</summary>
        <dl class="damage-outcome-list" data-damage-outcome-list></dl>
        <p class="source-note" data-damage-outcome-caveat hidden></p>
        <div class="damage-accuracy-goal">
          ${number('hitGoal','Target hit chance',90,1,100,'%')}
          <output data-damage-accuracy-goal aria-live="polite"></output>
        </div>
      </details>

    <section class="damage-ability-effect-report" data-damage-ability-effects hidden><h3>Ability effects</h3><div data-damage-ability-effect-list></div>
      <details data-damage-more-move-effects hidden><summary>More effects</summary><div data-damage-extra-effect-list></div></details>
    </section>
    <section class="damage-status-forecast" data-status-forecast hidden><h3>Status effects</h3><ul data-status-list></ul>
      <p class="source-note" data-status-context></p>
    </section>
    ${!lab?`<section class="damage-tempo" data-damage-tempo aria-labelledby="damage-tempo-title">
      <h3 id="damage-tempo-title">Turn order &amp; laps</h3>
      <button class="button client-enamel" type="button" data-damage-swap-equipped>Swap Sides</button>
      <p class="source-note" data-damage-swap-status role="status"></p>
      <button class="button client-enamel" type="button" data-damage-copy-equipped>Copy public equipped scenario</button>
      <p class="source-note" data-damage-copy-equipped-status role="status"></p>
      <input data-damage-equipped-link aria-label="Public equipped scenario link" readonly hidden>
      <details class="damage-advanced">
        <summary>Local JSON replay</summary>
        <p class="source-note">Save or open a read-only record of a forecast and CT timeline. The file is not uploaded. It can contain private matchup details.</p>
        <button class="button client-enamel" type="button" data-damage-replay-download>Save replay JSON</button>
        <label>Open replay JSON <input type="file" data-damage-replay-file accept=".json,application/json"></label>
        <p class="source-note" data-damage-replay-status role="status"></p>
        <section data-damage-replay-output aria-label="Recorded replay" hidden></section>
      </details>
      <div class="damage-adjust-actions"><button type="button" class="button client-enamel" data-copy-damage-scenario>Copy no-gear scenario</button><button type="button" class="button client-enamel" data-swap-damage-sides hidden>Swap Sides</button><button type="button" class="button client-enamel" data-damage-pin>Pin Scenario</button></div>
      <p class="source-note" data-damage-pin-status role="status"></p>
      <section class="damage-scenario-pins" data-damage-pins aria-label="Pinned scenarios" hidden></section>
      <p class="source-note" data-damage-scenario-status role="status"></p>
      <input data-damage-scenario-url aria-label="Scenario link" readonly hidden>
      <p class="source-note" data-tempo-context>Waiting for the loaded matchup.</p>
      <div data-tempo-output></div>
      <details><summary>Timing assumptions &amp; what-if events</summary>
        <div class="tempo-grid" data-tempo-units></div>
        <label class="tempo-carry"><input type="checkbox" data-tempo-carry checked> Carry unused CT</label>
        <p class="source-note">What-if events fire after the specified turn finishes. Game Haste is fixed at ×1.42.</p>
        <div data-tempo-events></div><button type="button" class="button client-enamel" data-tempo-add>Add timing event</button>
      </details>
    </section><script type="module" src="/damage-tempo.v2.js"></script>`:''}
    <section class="damage-loaded-report" data-formation-stats hidden><h3>Loaded attacker stats</h3><div class="damage-loaded-groups" data-formation-stat-list></div></section>
    <details data-damage-forecast-breakdown hidden><summary>Show effective defenses</summary><dl class="damage-effective" data-effective-res></dl></details>
    <details data-damage-stats-details hidden><summary>Battle Forecast Details</summary><div data-damage-stat-sheet class="damage-stat-sheet"></div></details>
    <details data-damage-hit-report hidden><summary>Per-hit damage</summary><div class="damage-hit-table"><table><thead><tr><th scope="col">Hit</th><th scope="col">Type links</th><th scope="col">Element links</th><th scope="col">Chain</th><th scope="col">Before chain</th><th scope="col">Damage</th></tr></thead><tbody data-damage-hits></tbody></table></div></details>
    <details data-damage-forecast-breakdown hidden><summary>Show damage stages</summary><table><thead><tr><th scope="col">Stage</th><th scope="col">Damage across hits</th></tr></thead><tbody data-damage-stages></tbody></table></details>
    </div>
    </section>
    <dialog id="damage-settings" class="party-pick-dialog damage-picker damage-settings damage-adjustments" data-damage-overrides aria-labelledby="damage-settings-title" closedby="any">
      <div class="client-modal-title"><h2 id="damage-settings-title">Calculator settings</h2><button type="button" class="button client-enamel" data-damage-settings-close autofocus>Done</button></div>
      <div class="party-pick-body damage-settings-body">
        ${['attacker','defender'].map(side=>settingsPane(side+'-kit','',`
          <p class="source-note">${side==='attacker'?'Turn on effects already active in this scenario. The selected move handles its own hit effects. Effects outside the current hit are listed but do not change its damage.':'Supported defenses start on in Arena and Guild War. Turn off anything the target hasn’t activated. For overlapping defenses of the same kind, this preview uses the strongest. Effects marked Reference only are not included.'}</p>
          ${side==='defender'?settingsLink('effects','Set other active target effects')+'<p class="source-note" data-damage-kit-distance hidden>Set the actual panel distance in Active target effects to make proximity defenses apply.</p>':''}
          <button class="button client-enamel" type="button" data-damage-what-if-buffs="${side}" disabled>Browse outside-party buffs</button><div class="damage-kit-report" data-damage-kit-report="${side}"></div>
        `)).join('')}
        ${settingsPane('attack','data-manual-attack',`
          ${number('base','Starting attack power','')}
          ${number('modifier','Move damage modifier','',0,5000,'%')}
          <p class="source-note">Starting power is ATK or MAG plus any extra stats the move uses. The modifier is the move’s damage percentage plus applicable attack bonuses, not a damage preview number.</p>
          <label class="damage-control"><span>Brave / Faith rule</span><select name="mode"><option value="physical">Physical · Bravery</option><option value="magical">Magical · combined Faith</option><option value="mixed" hidden>Hybrid - Bravery and Faith</option><option value="skip">Skill skips Brave / Faith</option><option value="factor">Enter a multiplier</option></select></label>
          ${number('factor','Brave / Faith multiplier',1,0,10,'×','factor')}
        <section class="damage-adjust-group" data-scale-mode="physical"><h3>Bravery</h3><p class="source-note">Use the attacker’s current Bravery only if it differs from the loaded value.</p>
          ${number('brave','Attacker Bravery',97,0,100)}
        </section>
        <section class="damage-adjust-group" data-damage-faith hidden><h3>Attacker Faith</h3>
          ${number('attackerFaith','Attacker Faith','',0,100,'','')}
        </section>

          <details class="damage-advanced"><summary>Hit and critical chance inputs</summary>
            <p class="source-note">Hit chance updates automatically using the loaded stats and this move. Critical chance uses attacker DEX and CRIT against target Luck and CEVA. Override only the values you need.</p>
            ${select('hitFacing','Attack direction',[['front','Front'],['side','Side'],['back','Back']])}
            <div class="damage-adjust-grid">
              ${number('hitDex','Attacker DEX','',0,9999)}
              ${number('hitLuck','Attacker Luck','',0,9999)}
              ${number('hitAccuracy','Attacker Accuracy','',-999,999)}
              ${number('hitCrit','Attacker CRIT','',-999,999)}
            </div>
            ${number('hitPreviewOverride','In-game hit chance (optional)','',0,100,'%')}
          </details>
          <details class="damage-advanced damage-hit-modifiers"><summary>Piercing for this hit</summary>
            <p class="source-note">The selected attack and build supply these values when available.</p>
            <div class="damage-adjust-defenses">
              ${piercing('def','DEF / SPR')}${piercing('type','Attack Type Res')}${piercing('element','Element Res')}
              ${piercing('size','Unit / Area Res')}${piercing('damage','Physical / magical reduction')}
            </div>
          </details>
          <div class="damage-target-settings-actions">
            ${settingsLink('attack-effects','Customize attack effects')}
          </div>
          <div hidden aria-hidden="true"><input type="hidden" name="customAttackEffects" value=""><input type="hidden" name="activeFormationGrants" value=""><input type="hidden" name="attackBoost" value="0"><input type="checkbox" name="quest" tabindex="-1"><input type="hidden" name="holo" value="0"></div>
        `)}
        ${settingsPane('attack-effects','',`
          ${settingsLink('attack','Back to attacker settings')}
          <p class="source-note">The selected ability’s verified effects already apply. Add only effects you want to test for this attack.</p>
          <div class="damage-attack-editor" data-damage-attack-editor>
            <div data-damage-attack-operation role="group" aria-label="Effect kind"></div>
            <div data-damage-attack-target role="group" aria-label="Effect target"></div>
            <div data-damage-attack-timing role="group" aria-label="Effect timing"></div>
            <div data-damage-attack-scope role="group" aria-label="Barrier type" hidden></div>
            <label data-damage-attack-value-wrap hidden> <span data-damage-attack-value-label></span><input data-damage-attack-value type="number" step="1" min="1"></label>
            <button class="button client-enamel" type="button" data-damage-add-attack-effect>Add effect</button>
            <p class="source-note" data-damage-attack-editor-note role="status"></p>
            <ul data-damage-custom-attack-rows aria-label="Custom attack effects"></ul>
          </div>
        `)}
        ${settingsPane('defense','data-manual-target',`
          <p class="source-note" data-target-settings-source></p>
          <div class="damage-adjust-grid damage-target-baseline">
            ${number('targetMaxHP','Max HP','',1,1000000000)}
            ${number('targetHP','Current HP','',0,1000000000)}
            ${number('targetFaith','Target Faith','',0,100)}
            ${number('typeChainRes','Type chain resistance',0,-100,100,'%')}
            ${number('elementChainRes','Element chain resistance',0,-100,100,'%')}
          </div>
          <div class="damage-target-settings-actions">
            ${settingsLink('effects','Active target effects')}
            <button type="button" class="button client-enamel" data-target-restore>Reset target settings</button>
          </div>
          <details class="damage-advanced"><summary>Hit and critical chance inputs</summary>
            <div class="damage-adjust-grid">
              ${number('hitTargetAgi','Target AGI','',0,9999)}
              ${number('hitTargetLuck','Target Luck','',0,9999)}
              ${number('hitTargetEvasion','Target Evasion','',-999,999)}
              ${number('hitTargetCritEvasion','Target Critical Evasion (CEVA)','',-999,999)}
            </div>
            ${toggle('hitNullifyGuaranteed','Target nullifies Guaranteed Hit')}
            <p class="source-note">An ordinary hit can still land after Guaranteed Hit is nullified. Reactions and situational accuracy aren’t included.</p>
          </details>
          <h4>Target defenses</h4>
          <p class="source-note">Copy the target’s values from in-game Stats Details or the battle’s Attribute / Resistances page. An empty tile means the stat wasn’t listed. Ailment resistances change the chance of a status landing, not the damage.</p>
          <div class="damage-defense-editor" data-target-stat-editor></div>
          <div hidden aria-hidden="true">${['def','type','element','size','damageReduction'].map(key=>number(key,'Target value',0,-1000,1000)).join('')}</div>
          <details class="damage-advanced damage-hit-modifiers"><summary>Defense reductions for this hit</summary>
            <p class="source-note">Leave the loaded values alone unless something in the fight changes them.</p>
          <div data-target-lanes>
            <details class="damage-advanced"><summary>Change which defenses apply</summary>
              ${select('targetType','Attack type',[['asl','Slash'],['api','Pierce'],['abl','Strike'],['ash','Missile'],['ama','Magic'],['','None']])}
              ${select('targetDef','Defense stat',[['def','DEF'],['mnd','SPR']])}
              ${select('targetElement','Attack element',[['','None'],['efi','Fire'],['eic','Ice'],['ewi','Wind'],['eea','Earth'],['eth','Lightning'],['ewa','Water'],['esh','Light'],['eda','Dark']])}
              ${select('targetSize','Attack size',[['uar','Unit'],['aar','Area']])}
            </details>
          </div>
          <div class="damage-adjust-defenses">
            ${resist('def','DEF / SPR')}
            ${resist('type','Attack Type Res')}
            ${resist('element','Element Res')}
            ${resist('size','Unit / Area Res')}
          </div></details>
        `)}
        ${settingsPane('hits','data-manual-hits',`
        <section class="damage-adjust-group"><h3>Chains already on the target</h3>
          <p class="source-note">Set both to 0 for a fresh target. Count only chain links already showing before this ability; its own hits are added for you. Type and element each stop at 20 links.</p>
          <div class="damage-adjust-grid">
            ${counter('typeLinks','Type chain')}
            ${counter('elementLinks','Element chain')}
          </div>
        </section>
          <div class="damage-adjust-grid">
            ${number('hits','Hit count',1,1,20)}
            ${number('damageCap','Dmg Limit per hit',0,0,1000000)}
          </div>
          <details class="damage-advanced" data-damage-chain-options><summary>Hit strength and chain rules</summary>
            ${number('hitRate','Modifier per hit', '',0,100,'%')}
            <label class="damage-control"><span>Uneven hit shares</span><input type="text" name="shares" inputmode="text" placeholder="e.g. 40, 30, 30"></label>
            <p class="source-note">Leave blank to use the move’s hit modifier, or an even split if there isn’t one. Custom shares must add to 100%.</p>
            <div class="damage-chain-toggles">${toggle('typeChains','Build type chain')}${toggle('elementChains','Build element chain')}</div>
          </details>
        `)}
        ${settingsPane('effects','',`
          ${settingsLink('defense','Back to target settings')}
        <section id="damage-target-effects" class="damage-target-effects" data-damage-target-effects aria-label="Active target effects">
          <div class="damage-target-effect-body">
                ${number('panelDistance','Panels apart','',0,1000)}
            <section class="damage-target-effect-option">
              ${toggle('targetBarrier','Barrier','target-barrier-fields')}
              <div id="target-barrier-fields" data-target-effect-fields hidden class="damage-adjust-grid">
                ${number('barrierRate','Damage reduction','',1,100,'%')}
                ${number('barrierHits','Hits remaining','',1,100)}
                ${select('barrierScope','Blocks',[['all','All attacks'],['physical','Physical only'],['magical','Magic only']])}
              </div>
            </section>
            <section class="damage-target-effect-option">
              ${toggle('targetLimitedDR','Hit-limited damage reduction','target-limited-dr-fields')}
              <div id="target-limited-dr-fields" data-target-effect-fields hidden class="damage-adjust-grid">
                ${number('limitedRate','Damage reduction','',1,100,'%')}
                ${number('limitedHits','Hits remaining','',1,100)}
                ${select('limitedScope','Reduces',[['all','All attacks'],['physical','Physical only'],['magical','Magic only']])}
              </div>
            </section>
            <div class="damage-target-effect-buffs">
              ${toggle('targetCourage','Courage')}${toggle('targetReraise','Reraise')}${toggle('targetHaste','Haste')}
              ${toggle('targetProtect','Protect','target-protect-fields')}${toggle('targetShell','Shell','target-shell-fields')}
            </div>
            <div class="damage-adjust-grid">
              <div id="target-protect-fields" data-target-effect-fields hidden>${number('protectRate','Protect reduction','',0,100,'%')}</div>
              <div id="target-shell-fields" data-target-effect-fields hidden>${number('shellRate','Shell reduction','',0,100,'%')}</div>
            </div>
            <section class="damage-target-effect-option">
              ${toggle('targetDispelGuard','Nullify Remove All Buffs','target-dispel-guard-fields')}
              <div id="target-dispel-guard-fields" data-target-effect-fields hidden>
                ${number('dispelGuardCharges','Charges remaining',1,1,20)}
                <p class="source-note">Stops Dispel All Buffs, not a named removal such as Remove Haste.</p>
              </div>
            </section>
            <p class="source-note">Enter the target’s active effects. Barrier and hit-limited DR use separate charges; the estimate applies their reductions in sequence. If you don’t know the Protect or Shell reduction, leave its rate blank to report removal only.</p>
          </div>
        </section>
        <section class="damage-adjust-group"><h3>Situational damage reduction</h3>
          <p class="source-note">Enable either or both. The estimate applies each qualifying reduction separately.</p>
          <section class="damage-target-effect-option">
            ${toggle('distanceEnabled','Damage reduction by distance','damage-distance-fields')}
            <div id="damage-distance-fields" data-panel-distance hidden>
              <div class="damage-adjust-grid">
                <label class="damage-control damage-distance-rule"><span>Panel range or effect text</span><input type="text" name="distanceEffect" maxlength="800" placeholder="2–5" autocomplete="off"></label>
                ${number('distanceRate','Reduction per step','',0,100,'%')}

              </div>
              <p class="source-note">Use 2–5 for farther away, or 5–2 for closer in. If the effect text includes a rate and maximum, no rate entry is needed.</p>
              <details class="damage-distance-options"><summary>Damage type</summary>
                ${select('distanceLane','Reduces',[['both','Physical and magic'],['physical','Physical only'],['magical','Magic only']])}
              </details>
              <p class="source-note" data-distance-preview aria-live="polite" hidden></p>
            </div>
          </section>
          <section class="damage-target-effect-option">
            ${toggle('widerAreaEnabled','Damage reduction by wider attack area','damage-area-fields')}
            <div id="damage-area-fields" data-manual-context hidden>
              ${number('wideguard','Wider area reduction',0,0,100,'%')}
              <p class="source-note" data-area-preview hidden>This move is single-target. Wider-area reduction won’t apply.</p>
            </div>
          </section>
        </section>
        `)}
        <footer class="damage-settings-actions">
        <div class="damage-adjust-actions" data-damage-situation-actions hidden><button class="button client-enamel" type="button" data-damage-reset-situation disabled>Reset chains &amp; active defenses</button><p class="damage-inline-status" data-damage-situation-status role="status"></p></div>
        <details class="damage-advanced damage-reset-options">
          <summary>Calculator reset options</summary>
          <div class="damage-adjust-actions"><button class="button client-enamel" type="button" data-damage-restore hidden>Restore loaded values</button>
          <button class="button client-enamel" type="button" data-damage-clear>Clear all inputs</button>
          <button class="button client-enamel" type="button" data-damage-undo hidden>Undo clear</button>
          </div>
        </details>
          <p class="source-note" data-damage-adjust-status role="status" hidden></p>
        </footer>
      </div>
    </dialog>
  </form>
  <dialog id="damage-picker" class="party-pick-dialog damage-picker" aria-labelledby="damage-picker-title" closedby="any">
    <div class="client-modal-title"><h2 id="damage-picker-title">Choose a record</h2><button type="button" class="button client-enamel" data-damage-picker-close autofocus>Close</button></div>
    <div class="party-pick-body">
      <label class="damage-picker-search-label"><span data-damage-picker-label>Search</span><input type="search" data-damage-picker-search autocomplete="off"></label>
      <div class="damage-picker-facet-strip" data-picker-facet-strip>
      <div class="damage-picker-facet" data-damage-picker-element-row hidden>
        <span class="damage-picker-facet-label">Element</span>
        <div data-damage-picker-elements class="damage-picker-filters" role="group" aria-label="Element"></div>
      </div>
      <div class="damage-picker-facet" data-damage-picker-job-row hidden>
        <div class="damage-picker-job-options" data-damage-picker-job-options>
          <span class="damage-picker-facet-label">Job groups<span data-damage-picker-job-count></span></span>
          <div data-damage-picker-job class="damage-picker-filters" role="group" aria-label="Job groups"></div>
        </div>
      </div>
      <div class="damage-picker-facet" data-damage-picker-relation-row hidden>
        <span class="damage-picker-facet-label">Match</span>
        <div data-damage-picker-relation class="damage-picker-filters" role="group" aria-label="Combine element and job filters" aria-describedby="damage-picker-match-help"></div>
        <small id="damage-picker-match-help" class="source-note">Match any selection within each row. AND requires both rows; OR accepts either.</small>
      </div>
      </div>
      <details class="damage-picker-filter-panel" open>
      <summary class="damage-picker-filter-summary">Filters<span data-damage-picker-filter-count></span></summary>
      <div class="damage-picker-controls">
      <div data-damage-picker-filters class="damage-picker-filters" role="group" aria-label="Filter by group"></div>
      ${allowRoleFilter?'<div class="damage-picker-facet" data-damage-picker-role-row hidden><span class="damage-picker-facet-label">Role</span><div class="damage-picker-filters" data-damage-picker-role role="group" aria-label="Role"></div></div>':''}
      <details class="damage-picker-ability-options" data-damage-picker-ability-options hidden>
        <summary class="button client-enamel">More attack filters<span data-damage-picker-ability-count></span></summary>
        <div class="damage-picker-facet" data-damage-picker-type-row hidden>
          <span class="damage-picker-facet-label">Attack type</span><div data-damage-picker-types class="damage-picker-filters" role="group" aria-label="Attack type"></div>
        </div>
        <div class="damage-picker-facet" data-damage-picker-effect-row hidden>
          <span class="damage-picker-facet-label">Ability effects</span><div data-damage-picker-effects class="damage-picker-filters" role="group" aria-label="Ability effects"></div>
        </div>
      </details>
      </div>
      </details>
      <div class="damage-picker-active-filters" data-damage-picker-active-filters hidden>
        <span data-damage-picker-active-summary></span><button type="button" class="button client-enamel" data-damage-picker-clear>Clear filters</button>
      </div>
      <p class="source-note" data-damage-picker-status role="status"></p><p class="source-note" data-damage-recent-status role="status" hidden></p>
      <section class="damage-picker-formation" data-damage-picker-formation-group aria-labelledby="damage-picker-formation-heading" hidden>
        <h3 id="damage-picker-formation-heading">Current Formation</h3>
        <div class="party-pick-grid" data-damage-picker-formation-list></div>
      </section>
      <section class="damage-picker-formation" data-damage-picker-recent-group aria-labelledby="damage-picker-recent-heading" hidden>
        <div class="damage-picker-recent-heading">
          <h3 id="damage-picker-recent-heading">Recently Loaded Builds</h3>
          <button type="button" class="button client-enamel" data-damage-clear-recent>Clear recent builds</button>
        </div>
        <p class="source-note">Full loadouts and ally bonuses as loaded, not bare roster units.</p>
        <div class="party-pick-grid" data-damage-picker-recent-list></div>
      </section>
      <section class="damage-picker-formation" data-damage-picker-saved-group aria-labelledby="damage-picker-saved-heading" hidden>
        <h3 id="damage-picker-saved-heading">Saved Defender Builds</h3>
        <div class="party-pick-grid" data-damage-picker-saved-list></div>
      </section>
      <section class="damage-picker-normal-attack" data-damage-picker-attack-group aria-labelledby="damage-picker-attack-heading" hidden>
        <h3 id="damage-picker-attack-heading">Attack</h3>
        <div class="party-pick-grid" data-damage-picker-attack-list></div>
      </section>
      <section class="damage-picker-limit" data-damage-picker-limit-group aria-labelledby="damage-picker-limit-heading" hidden>
        <h3 id="damage-picker-limit-heading">Limit Burst</h3>
        <div class="party-pick-grid" data-damage-picker-limit-list></div>
      </section>
      <h3 class="damage-picker-normal-heading" data-damage-picker-normal-heading hidden>Abilities</h3>
      <div class="party-pick-grid" data-damage-picker-list></div>
      <div class="party-pick-pages"><button type="button" class="button client-enamel" data-damage-picker-more hidden>Show more</button></div>
    </div>
  </dialog>
  <div data-damage-formation-buff-contexts hidden></div>
  <dialog class="client-stats-dialog party-stats-dialog" aria-labelledby="damage-formation-stats-title" closedby="any">
    <div class="client-modal-title"><h2 id="damage-formation-stats-title">Stats Details</h2><form method="dialog"><button class="button client-enamel" autofocus>Close</button></form></div>
    <div class="party-stats-body" data-party-stats-body></div>
  </dialog>
  ${renderFormationActiveBuffDialog(true)}
  ${lab?'':damageCombatChecks(selectedCheck)}
  </div><script defer src="/formation-active-buffs.v12.js?r=outside-party"></script><script type="module" src="/damage-calc.game-forecast-v1.js?r=6.31.1"></script>`;
  if(component)return markup.replace(/<script\b[^>]*><\/script>/g,'');
  return layout(title,markup,lab?'/matchup-lab':'/damage-calculator',200,true);
}
