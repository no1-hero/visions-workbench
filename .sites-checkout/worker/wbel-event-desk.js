function wbelEventMapChoices(){
  return friendMapCatalog(workshopFriendPvpMaps()).entries.map(entry=>[entry.key,friendMapEntryTitle(entry).primary]);
}
function wbelEventDesk(){
  return layout('WBEL Event Desk',`<div class="canvas client-frame wbel-page"><div class="client-titlebar"><h1>WBEL Event Desk</h1>
    <p class="workshop-page-lead">Check readiness before the official draft.</p></div>
    <div class="wbel-content" data-event-desk>${wbelNavigation('/wbel/event-desk')}
    <p class="team-footnote">Private organizer workspace. This planning record stays in this browser. No registrations, standings, draft picks, or public posts are created here.</p>
    <form data-event-plan method="dialog">
      <div class="wbel-event-save-rail"><h2>Event setup</h2><p><button class="button client-enamel" type="submit" disabled>Save this plan</button> <button class="button client-enamel" type="button" data-event-export>Export saved plan</button></p></div><div class="wbel-draft-controls">
      <label>Event name <input name="title" maxlength="70" required></label>
      <label>Season / division <input name="season" maxlength="60"></label>
      <label>Rulebook or revision <input name="rules" maxlength="100"></label>
      <label>Time zone <input name="zone" value="America/Chicago" maxlength="64" autocomplete="off" required></label>
      <label>Check-in closes <input name="checkIn" type="datetime-local"></label>
      <label>Draft starts <input name="draft" type="datetime-local"></label>
      <label>Play starts <input name="play" type="datetime-local"></label></div>
      <h2>Player match</h2><div class="wbel-draft-controls">
      <label>Official Challonge bracket or set <input name="challongeUrl" type="url" maxlength="2048" placeholder="https://challonge.com/…"></label>
      <label>Match deadline <input name="matchDeadline" type="datetime-local"></label>
      <label>Assigned map (exact variant) <input name="matchMap" list="wbel-event-map-choices" maxlength="160" autocomplete="off"></label>
      <datalist id="wbel-event-map-choices">${wbelEventMapChoices().map(([key,name])=>'<option value="'+e(key)+'">'+e(name)+'</option>').join('')}</datalist></div>
      <p class="team-footnote">All match fields are optional. The deadline uses the event time zone. Saving does not update Challonge or share this plan.</p>
      <h2>Readiness checklist</h2>
      <fieldset><legend>Before opening the event</legend>
        <label><input type="checkbox" name="rulesReady"> Rules and eligible pool confirmed</label><br>
        <label><input type="checkbox" name="staffReady"> Organizer and dispute owner confirmed</label><br>
        <label><input type="checkbox" name="seatsReady"> Entrants and draft order confirmed</label><br>
        <label><input type="checkbox" name="scheduleReady"> Deadlines and map pool confirmed</label><br>
        <label><input type="checkbox" name="recoveryReady"> Practice draft and backup restore checked</label><br>
        <label><input type="checkbox" name="commsReady"> Public information reviewed for release</label>
      </fieldset>
      <p><label>Load a plan for review <input type="file" accept=".json,application/json" data-event-import disabled></label></p>
      <p role="status" data-event-status></p>
    </form>
    <h2>Open a working tool</h2><ul><li><a href="/wbel/units">Review the eligible pool</a></li><li><a href="/wbel/draft">Practice the draft</a></li>
    <li><a href="/wbel/formation">Check a lineup</a></li><li><a href="/wbel/matches">Report or review a match</a></li><li><a href="/wbel/organizer">Review organizer evidence</a></li></ul>
    <noscript><p>Saving and exporting this local plan require JavaScript.</p></noscript></div></div>`,'/wbel/event-desk',200,true);
}
