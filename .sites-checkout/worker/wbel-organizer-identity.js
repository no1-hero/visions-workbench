const wbelOrganizerIdentityMarkup=`
<section class="wbel-organizer-identity" data-roster-identity aria-label="Explicit identity links">
  <h3>Link a player’s handles</h3><p>Link only identities you have checked. Links stay in this browser and never merge roster rows.</p>
  <form><label>Exact roster handle <input name="roster" required maxlength="64" autocomplete="off"></label>
    <label>Challonge alias <input name="challonge" maxlength="64" autocomplete="off"></label>
    <label>Discord handle <input name="discord" maxlength="64" autocomplete="off"></label>
    <button class="button client-enamel" type="submit">Save explicit link</button>
  </form><p data-link-feedback role="status"></p><ul data-link-list></ul>
</section>
<section class="wbel-organizer-identity" data-roster-drafts aria-label="Draft-only follow-ups">
  <h3>Draft a player follow-up</h3><p>Check the recipient yourself. This makes a draft only and never pings or sends.</p>
  <form><label>Follow-up roster handle <input name="recipient" required maxlength="64" autocomplete="off"></label>
    <button class="button client-enamel" type="submit">Draft next action</button></form>
  <p data-draft-feedback role="status"></p><label data-draft-output hidden>Draft to review <textarea readonly rows="4"></textarea></label>
  <button class="button client-enamel" type="button" data-draft-copy hidden>Copy draft only</button>
</section>`;
