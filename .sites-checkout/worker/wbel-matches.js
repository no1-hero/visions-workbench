function wbelMatchesPage(){
  return layout('WBEL Match Reporting',`<div class="canvas client-frame wbel-page"><div class="client-titlebar"><h1>WBEL Match Reporting</h1>
    <p class="workshop-page-lead">Record scores and review disputes.</p></div>
    <div class="wbel-content wbel-match-desk" data-match-desk>${wbelNavigation('/wbel/matches')}
    <p class="team-footnote">Private organizer tool. This ledger is stored in this browser only. It is not shared across organizers, an official results record, or a standings calculator. Use display labels only. Export a private backup before clearing browser data.</p>
    <p data-match-event-context class="team-footnote" hidden></p>
    <p data-match-desk-status role="status"></p>
    <div class="wbel-match-workspace">
      <section aria-labelledby="match-list-heading"><h2 id="match-list-heading">Saved matches</h2>
        <button type="button" class="button client-enamel" data-match-new disabled>New match</button>
        <label class="wbel-match-filter">Filter by status <select data-match-filter disabled><option value="">All statuses</option><option value="pending">Pending</option><option value="reported">Reported</option><option value="disputed">Disputed</option><option value="confirmed">Confirmed</option></select></label>
        <p data-match-count role="status"></p><ul class="wbel-match-list" data-match-list></ul>
      </section>
      <section aria-labelledby="match-edit-heading"><h2 id="match-edit-heading" data-match-heading>New match</h2>
        <p data-match-current-status></p>
        <form data-match-form method="dialog">
          <fieldset data-match-fields disabled>
            <legend>Match details</legend>
            <div class="wbel-match-fields">
              <label>Division <input name="division" maxlength="40" required></label>
              <label>Round <input name="round" maxlength="40" required></label>
              <label>Match label <input name="match" maxlength="60" required></label>
              <label>Scheduled time (local) <input name="scheduled" type="datetime-local"></label>
              <label>Time zone <input name="zone" maxlength="64" value="America/Chicago" autocomplete="off" required></label>
              <label>Participant A <input name="participantA" maxlength="60" autocomplete="off" required></label>
              <label>Participant B <input name="participantB" maxlength="60" autocomplete="off" required></label>
              <label>Score A <input type="number" name="scoreA" min="0" max="999" step="1" inputmode="numeric"></label>
              <label>Score B <input type="number" name="scoreB" min="0" max="999" step="1" inputmode="numeric"></label>
            </div>
            <label class="wbel-match-notes">Private notes <textarea name="notes" rows="3" maxlength="1000"></textarea></label>
            <p class="team-footnote">Leave both scores blank while pending. Saving both marks a new result as Reported, not Confirmed. No time-zone conversion is applied.</p>
            <button type="submit" class="button client-enamel" data-match-save>Save match</button>
          </fieldset>
        </form>
        <div class="wbel-match-actions" data-match-actions></div>
        <details data-match-history hidden><summary>Saved history <small data-match-history-count></small></summary>
          <ol class="wbel-match-history" data-match-history-entries></ol>
        </details>
      </section>
    </div>
    <section class="wbel-match-backup" aria-labelledby="match-backup-heading"><h2 id="match-backup-heading">Private backups</h2>
      <p class="team-footnote">Backup files include display labels, scores, notes, and result history. Keep them private. Imports only add records or extend their existing history, never replace or erase it.</p>
      <button type="button" class="button client-enamel" data-match-export disabled>Export saved JSON</button>
      <label class="wbel-match-import">Review a JSON backup <input type="file" accept=".json,application/json" data-match-import disabled></label>
      <div data-match-review hidden>
        <p data-match-review-summary role="status"></p><ul data-match-review-records></ul>
        <button type="button" class="button client-enamel" data-match-import-apply>Merge this backup</button>
        <button type="button" class="button client-enamel" data-match-import-cancel>Cancel import</button>
      </div>
    </section>
    <dialog class="client-stats-dialog wbel-match-decision" aria-labelledby="match-decision-heading" data-match-decision closedby="any">
      <form data-match-decision-form method="dialog" class="party-stats-body">
        <h2 id="match-decision-heading" data-match-decision-title>Review result</h2><p data-match-decision-context></p>
        <label data-match-reason-label>Reason <textarea name="reason" rows="2" maxlength="250"></textarea></label>
        <div class="wbel-match-actions"><button type="submit" class="button client-enamel" data-match-decision-apply>Apply</button><button type="button" class="button client-enamel" data-match-decision-cancel>Cancel</button></div>
        <p data-match-decision-status role="status"></p>
      </form>
    </dialog>
    <noscript><p>Private match reporting needs JavaScript and browser storage.</p></noscript>
    </div></div>`,'/wbel/matches',200,true);
}
