# Unit roster and dossiers: 40-point user pass
Scope: official roster, custom roster, and shared unit dossier. Ranked most important first within each category. **Fixed** = changed in this pass, **Verified** = existing behavior tested, **Open** = not claimed complete.

## Friction
1. **Fixed:** Stats Details opens on click and keyboard activation; syntax regression has a failing test.
2. **Fixed:** The contribution report sits above the fold, alongside the gear slots, not in a third grid row.
3. **Fixed:** Empty result includes a visible recovery link for each roster.
4. **Verified:** Search and facets update without Apply with browser script loaded.
5. **Verified:** The URL retains the active filters and sort.
6. **Verified:** Back-to-roster restores the original filter set.
7. **Verified:** The header search can find named abilities.
8. **Verified:** Job and element chips link to filtered lists with JavaScript unavailable.
9. **Verified:** Clicking an attack opens the row without a second Open report button.
10. **Open:** Real-device scroll position on browser back varies; position is not explicitly restored.

## Readability and clarity
1. **Fixed:** Quick stats cluster as Resources, Offense, Defense, Movement & Luck.
2. **Fixed:** Permanent summaries omit Bravery and Faith; do not show invented replacements.
3. **Fixed:** Explicit 20-entry cap on the quick panel; the full report remains in the popup.
4. **Fixed:** Gear-slot hint tells the player what selecting a slot changes.
5. **Fixed:** Custom Relation group headers give per-group counts.
6. **Fixed:** Roster search says it covers Relation as well as unit and job names.
7. **Verified:** Rarity icon precedes the unit name with text alternative.
8. **Verified:** Name, title and main job are distinct on tiles.
9. **Verified:** Distinct ability timings and signed effect lists can each get their own line.
10. **Open:** Very long localized skill names still need more narrow-screen visual samples.

## Content definition and accuracy
1. **Fixed:** Pierce Mastery reads +15 on the linked original across its units.
2. **Fixed:** Deadly Mastery shows both ATK +24% and Critical Hit Rate +25.
3. **Fixed:** Deadly Mastery traces the 6% distance rate and 70% max-HP heal to linked records.
4. **Fixed:** Localized attack-type, resistance and stat synonyms share the same numeric resolver.
5. **Verified:** No made-up value is added if two linked values disagree.
6. **Verified:** Unit-specific signature weapon remains tied to exact records and effects.
7. **Verified:** Normal P5R and TEST variants stay separate source records and listings.
8. **Verified:** Supports, Buffs, Active Abilities and Reactions remain distinct when present.
9. **Verified:** Unconfirmed Relation is not inferred from artwork or a title.
10. **Open:** The archive does not resolve every combat condition, timing or calculated total; ambiguous text stays unquantified.

## Quality of life
1. **Fixed:** The compact sidebar crystal art leaves room for the navigation.
2. **Fixed:** Manual weapon, Esper and Vision Card slots remain directly accessible in the popup.
3. **Verified:** Closing Stats Details restores focus to its opener.
4. **Verified:** Scrollable targeting grids keep original labels and planned ranges.
5. **Verified:** Search results include a direct link to the corresponding ability report anchor.
6. **Verified:** Filters offer reset without leaving the current roster.
7. **Verified:** Unknown artwork has a fallback rather than replacing the unit identity.
8. **Verified:** Rarity, cost, element, Relation, and main job sorts retain selected filters.
9. **Verified:** Public roster does not expose editing controls.
10. **Open:** A local bypass for device-specific touch ergonomics is not claimed; the responsive layout is covered, not every handset.

Checks: Workshop integrated route suite, frontend parse and popup-handler tests, source-description coverage script, and live click/Enter verification on Sterne. API projections retain the archive source data.

### Basic stats and ability formatting
Every visible dossier uses the same verified maximum job-growth calculation as the Basic column in Formation Stats Details. Raw growth inputs stay available under their own heading, not as player-facing totals. Noctis (TEST), for example, reports 59 Basic AGI; 35 is the archive input. Board and loadout bonuses remain separate.
- Master Ability descriptions use active-ability tags in a three-column grid, with responsive wrapping and separate groups for their recorded audiences. Element icons identify only verified elemental ally scopes. Self and all-ally effects never inherit the unit header's element.
- Sterne, the Lion’s Blade is the first live dossier pilot: Formation-ordered Basic stats, labeled job-group icon, Master Ability-style Dream and scoped ability tags, with separate tags for follow-up targeting and status timing. The visible Equipment tab and Reincarnation passive text are omitted from this dossier only. Stats Details, build mechanics, archived values, and other unit dossiers are unchanged.
- Oath of the Lion’s Blade’s December 6 Buff records confirm Area and Unit Penetration −30 for four turns on hit; the ally-KO sub-skill’s raw CT value 250 displays as CT +25.

### Hollow Knight collaboration proposals
The Custom Units Browser renders three Hollow Knight workbook designs with the usual dossier layout, readable effects, and source-declared weapon families. The proposal registry is separate from the playable database and archive API; it does not supply Formation, computed loadouts, or fabricated game values. Targeting is shown using the workbook’s terms rather than guessed tile diagrams. Hornet’s first subjob is Soldier, as confirmed by the proposal author. The three signature weapons have linked equipment-reference pages, not selectable equipment records, and have no weapon artwork until it is provided. Only proposal fields and the provided unit portraits are included, not the workbook.

Hornet uses the dossier’s standard action cards and description layout. Common Soldier and Trick Lancer actions and reactions are sourced from Light-element archive records; Hazard Break is the confirmed additional Soldier action. Binding Javelin is explicitly named in her workbook, and its card reports the base range while the +1 remains scoped to Unwavering Javelineer. The equipment link is in Unit Info rather than a separate tab. Custom attack tiers remain qualitative until numeric parameters are supplied.

The Effects Guide’s Damage tiers page documents the proposal defaults (XS 86%, S 121%, M 165%, L 200%, XL 240%, XXL 275%). Hornet’s custom damage tiers use those explicit defaults; inherited moves keep their own recorded modifiers. CT, healing, and revival magnitudes are separate. No archive records or other proposal kits were changed.
