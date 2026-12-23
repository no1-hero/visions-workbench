# v125 player audit: Party Builder and Formation

40 checks **per page**, 10 in each category, highest impact first. **Fixed** is from this pass; **checked** is existing behavior traced in source or exercised by a regression; **open** is an unresolved improvement, not a shipped claim. This checks presentation and state, not unverified game formulas.

## Party Builder (40)

### Friction (10)
1. **Fixed:** Invalid boards, Truststones, tiers, and reincarnation now block sharing just like an invalid picker value.
2. **Fixed:** Build warnings link to and open the affected unit’s loadout; an invalid field gets focus.
3. **Fixed:** The complete TMR picker puts highest AGI first, after an exact named match when searching.
4. **Fixed:** Closing Esper and Truststone editors aborts their obsolete loads, rather than finishing requests the player will not use.
5. **Fixed:** Arrow Down from an empty search no longer jumps straight to an unrelated Remove button.
6. **Checked:** Choosing a unit requires a picker selection, not pointer hover.
7. **Checked:** Undo after clearing a unit restores its occupied equipment, support, resonance, and Esper values.
8. **Checked:** Preview failure can retry in the same view; no full reload is required.
9. **Checked:** Clearing through the unit picker uses the same undoable operation as the card’s X.
10. **Open:** Touch users still lack an equivalent visible shortcut to the full equipment directory from each inline field.

### Readability (10)
1. **Fixed:** TMR rows state the AGI value used to sort, rather than making the ordering look arbitrary.
2. **Fixed:** The Builder surfaces a compact Build choices to review list without opening the Stats Details popup.
3. **Checked:** The application distinguishes an empty choice from a currently selected record in the picker.
4. **Checked:** Unit choices show rarity, job, and cost, instead of only archive names.
5. **Checked:** The upgrade checkbox explains that it changes suggestions, not already equipped items.
6. **Checked:** Esper choices show AGI and HP; resonance separately shows the selected level and percentage.
7. **Checked:** The build header uses normal player-facing names, not hidden record IDs.
8. **Checked:** Truststones and Esper Board are named secondary controls, separate from selecting the item.
9. **Open:** Same-name records can still fall back to “Option 2”; show game-backed distinguishing details when available.
10. **Open:** A compact explanatory badge for each conditional modifier would still help new players read lengthy stats panels.

### Accuracy (10)
1. **Fixed:** Share eligibility now derives from the same server validation used for JSON export.
2. **Fixed:** Invalid but incomplete edits no longer wipe out the last usable saved draft.
3. **Checked:** Supports are limited to the unit’s own options, with duplicates rejected.
4. **Checked:** Esper Resonance is validated from 1 to 10, selected per slot, and represented in portable JSON.
5. **Checked:** Reincarnation defaults to the unit’s recorded cap; off and exact rolls retain their distinct meanings.
6. **Checked:** TMR remains a separate category and Cosmetics stay out of equipable choices.
7. **Checked:** Elder is only applied to eligible sub cards; Holo Mastery cards are excluded.
8. **Checked:** Old portable files remain readable without inventing absent Truststone selections.
9. **Open:** Source attribution and results for any still-unverified stat layers need direct client comparison; subtype and naming alone do not verify stacking.
10. **Open:** Whether every equipable item matches all private-server restrictions remains a source-tracing question, not something the visible type filter can prove.

### Quality of life (10)
1. **Checked:** Reload and navigation restore the last usable browser draft without requiring a new import.
2. **Checked:** File and pasted JSON are separate import paths and both ask before replacement.
3. **Checked:** Portable export retains boards, resonance, Truststones, support choices, and reincarnation.
4. **Checked:** Link copying falls back to selecting the URL when clipboard access is unavailable.
5. **Checked:** Live same-unit, same-mode previews keep the relevant expanded stats sections open.
6. **Checked:** Preview and data-fetch failure feedback explain that the existing party did not change.
7. **Open:** Import confirmation could compare old and incoming loadouts by slot, not just list the incoming party.
8. **Open:** Copy setup between member slots remains manual.
9. **Open:** Named export filenames would make multiple downloaded builds easier to recognize.
10. **Open:** Cross-tab updates share a latest draft; named saves exist as separate snapshots but there is no conflict prompt for simultaneous draft edits.

## Formation (40)

### Friction (10)
1. **Fixed:** Formation’s Copy, Export, and Save agree with underlying build validation rather than appearing to work on invalid board or roll data.
2. **Fixed:** Closing a right-side Esper/Truststone editor stops its abandoned fetch.
3. **Fixed:** The Formation editing panel links from grouped validation notices back to the appropriate unit rather than requiring a hunt.
4. **Checked:** Portrait and name directly open a unit picker, without an intermediate generic Edit layout.
5. **Checked:** Equipment, TMR, Esper, and both cards are individually actionable.
6. **Checked:** Separate support, reincarnation, resonance and Elder controls preserve edit access without the former catch-all button.
7. **Checked:** Opening the full ability report does not replace the Formation page or modify the active party.
8. **Checked:** Focus returns to the originating tile after a picker or drawer closes.
9. **Checked:** Cancelling a saved-build replacement preserves the current formation.
10. **Open:** A narrower/mobile viewport still benefits from a real device pass for drawer reachability and scrollbar clearance.

### Readability (10)
1. **Checked:** The card layout splits core stats from artwork and the ability report, making those jobs visually distinct.
2. **Checked:** Gear art, explicit slot names, and empty labels distinguish a missing item from a broken image.
3. **Checked:** Formation status separates an unoccupied slot from a filled slot’s stats.
4. **Checked:** A saved formation preview shows its mode plus occupied unit positions before loading.
5. **Checked:** Party Buff, Self Buff, J25, and Limit Break labels stay separate from the exact clicked report text.
6. **Checked:** Source subtotals expose provenance and any missing category remains marked rather than replaced by a fabricated value.
7. **Checked:** Unit and Vision Card costs are reported separately with incomplete markers.
8. **Checked:** When switching inspected units, Stats Details waits rather than displaying the previous unit as the new selection.
9. **Open:** The compact footer still grows when every optional editor is available; check long labels and wrap on a real narrow touchscreen.
10. **Open:** The card could indicate which relevant equipped passives were actually counted more directly, without duplicating the detailed report.

### Accuracy (10)
1. **Fixed:** Invalid or incomplete Formation input no longer overwrites a valid browser draft by default.
2. **Fixed:** Formation’s TMR drawer uses the same game-record AGI ordering and exact name priority as Builder.
3. **Checked:** Formation and Builder read/write the same actual party state, rather than tracking separate editable copies.
4. **Checked:** The exact dossier render is used for Formation action reports including matching normal and TEST versions.
5. **Checked:** Recorded Unit / Area Attack Res values appear only when backed by this stat report; personal Bravery and Faith are not guessed.
6. **Checked:** Arena and Guild War are alternatives, not stacked modes; combined view states its Arena subtotal convention.
7. **Checked:** Copy and JSON restore an identical set of selected Esper nodes instead of projecting a substitute legal path.
8. **Checked:** The Truststone editor is tied to a compatible equipped TMR; unsupported items are not presented as targets for it.
9. **Open:** Incomplete direct-stat inputs remain incomplete; do not label them final in-game values until the source agrees.
10. **Open:** Close the gap between recorded support descriptions and every condition being represented in simulated totals by tracing trigger and target rules, not assuming always-on.

### Quality of life (10)
1. **Checked:** Renaming a save preserves the stored build; same-name collisions do not overwrite another save.
2. **Checked:** Removing a named save requires confirmation and does not remove the active formation or its draft.
3. **Checked:** Older saves resolve unit names for preview; replies for a previous selection do not overwrite the current preview.
4. **Checked:** Cross-tab named save changes refresh the dropdown without forcing a party change.
5. **Checked:** Clicking Stats Details keeps the ability to return to the same member’s card.
6. **Checked:** Reloading Formation with a direct share link wins over a prior local draft.
7. **Checked:** A failed preview can retry within the visible stats dialog without losing selections.
8. **Open:** Export carries one formation; there is no portable backup of the whole named-save library.
9. **Open:** There is no direct “duplicate this saved formation” action aside from loading it or choosing a new save name.
10. **Open:** Formation could show a short edited-since-load cue for named saves before players switch to another, distinct from the automatic draft.

### Main-job defaults

Committing a different unit in either picker sets its main job as its subjob
and equips up to two recorded main-job supports and the main-job reaction.
These defaults are applied only on the unit pick; edited or empty selections
remain intact through previews, navigation and imports. If the source has
fewer than two main-job supports or no main reaction, no other job is used as
a substitute.

The Gear 1 and Gear 2 pickers on both builder surfaces expose **Show own equipment** as a checkbox for a selected unit. The optional per-unit **Equipment Report** lives at the bottom of its loadout on the Party Builder only, not in the equipment rows or Formation cards. Both views of own gear exclude TMRs.

Party Builder loadouts keep Subjob, Support 1, Support 2, and Reaction in one consistent stack of field-style picker buttons. Short labels and current selections stay on one line; long names remain available on hover and in the picker. The TMR and Esper actions have more space for their inline counts.

Gear 1, Gear 2 and TMR share a collapsible Equipment filters panel in Party Builder and Formation View. It uses the reference catalog’s sorting, upgrade, category, type, rarity, minimum-stat and effect matching rules, then stays within eligible gear for the current slot. The TMR picker also excludes TMRs already in use; its default remains highest AGI first. Picker filters reset to the Builder’s upgrade default and do not change the build.

Main and Sub Vision Card pickers on both Builder views list the entire available catalog on one scrollable page. Search and lazy-loaded artwork remain available; equipment pagination is unchanged.

### One copy per active party

Each Esper and Vision Card record can occupy one active slot. Main and Sub Vision Cards share the same pool, including both slots on the same unit. The complete picker and inline suggestions omit records equipped elsewhere. Hidden Quest slots are preserved but do not reserve copies in 3-unit modes. An older draft with a duplicate still opens for repair; the first equipped copy counts, later copies add no stats or effects, and invalid builds cannot be imported or shared.

Formation's mirrored piercing column shows nonzero stats only when the active kit provides a matching attack type, damage class, or targeting scope. Main-job actives, limit breaks, the selected subjob, the selected reaction, and explicit self follow-ups are considered. Normal attacks alone don't qualify. Raw totals and Stats Details still report the underlying bonuses, including Holo Mastery; this is a display filter only.
