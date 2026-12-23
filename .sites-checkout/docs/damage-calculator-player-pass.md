# Damage Calculator: SLU + PFU

The automatic attacker → move → target path stays unchanged. Below are ten player checks in each category for this surface. Some checks verify behaviors worth keeping, rather than counting them as new changes. Run `npm run build && node scripts/check-damage-calculator.mjs` for route, labels, benchmark damage, and the chain/context comparison.

| # | Workflow friction | Readability and clarity | Content definition and accuracy | Quality of life |
|---|---|---|---|---|
| 1 | Load saved slots without an import gate. | Two short optional headings, rather than one long form. | The selected move supplies known attack values. | Restore loaded values without dropping the matchup. |
| 2 | Use a standalone unit when there is no build. | Keep numeric controls next to their labels. | A custom attack does not inherit an archive multiplier by assumption. | Undo a clear within the page. |
| 3 | Enter commits a single matching unit or enemy. | Chain buttons use text-equivalent labels. | Existing chain count is for links before the first hit. | Clear chains and contextual reduction together. |
| 4 | A manual attack opens Attack values directly. | Common tweaks are separate from hit rules and caps. | The comparison keeps the move's own hit chains. | Controls update the result immediately. |
| 5 | A custom target opens Target defenses directly. | Defense rows say Target, Down, and Pierce. | Penetration is a rate; Down is a subtraction in points. | No hidden changes to the saved Formation. |
| 6 | +/− adjusts chain links without typing. | A collapsed Battle adjustments shows an active count. | Against a nonmatching attack, existing links have no modeled effect. | The threat of caps or rounding is represented by real damage, not guessed percentage deltas. |
| 7 | Normal setup needs no Calculate action. | Incomplete selections use a plain next-step hint, not an error. | Situational reduction is separate from ordinary Phys/Mag reduction. | Before-and-after shows both totals and their difference. |
| 8 | The archive selector preserves the current match while filtering. | Dmg Limit uses the game's wording. | Bravery and Faith fields change with the chosen damage rule. | Restore does not clear starting chains. |
| 9 | Optional fields have no required clicks on the regular path. | The comparison uses labels and numbers, not color alone. | Zero for a custom cap means it is disabled. | Numbers and intentional blanks still survive navigation. |
| 10 | One result scrolls horizontally only if its table actually needs it. | The two-bar chart appears only when there is a scenario to compare. | No change to the verified engine or to in-game balance. | A hidden or irrelevant comparison does not take up space. |

## In-game-style forecast

The left-side command panel takes its blue forecast ribbon, opposing portraits, and projected-HP treatment from the [in-game damage forecast captured for Altema’s worked example](https://altema.jp/ffbewotv/keisansiki). It uses existing Workshop art. No hit rate or map state is invented. Archive targets start at the selected stat row's HP unless Current HP is entered, and changing HP does not change the damage formula. The forecast shows the only headline damage total. The right-side hit-by-hit table, effective defenses, and stages remain available. Effective defenses use the same keys and labels as Stats Details, with the raw value, reductions, and piercing shown where relevant.

## Board-aware reduction

An optional custom rule models one active distance reduction. Enter panels apart, the first protected panel, the full-strength panel, the per-step rate, and the applicable damage lane. Farther-away and closer-in use the same calculation with opposite directions. Known values can populate the same fields in future; there is no preset picker. The forecast shows the applied estimate. A manually known effective percentage is still available for other situational reductions; the calculator does not assume stacking.

[Square Enix’s description](https://players.wotvffbe.com/6425/) confirms the long-range ramp and cap. The forecast estimates one step at the first protected panel; verify against game readings before treating the panel formula as exact.

## Forecast pickers
The attacker, ability and target cards open the same modal pattern as Formation, not visible dropdowns. Search covers every loaded entry and visible stats; filter chips narrow by element, source or attack area. Monster cards show HP/DEF/SPR and archive IDs for similar variants. Formation builds and un-geared playable-unit snapshots remain distinct. Existing test cases still use unchanged underlying calculation.

## Status odds and chain limits

Direct hostile status rolls are read from the selected max-rank Skill/Buff records and displayed separately from hit damage. The formula is the truncated sum of both units' Faith times the base rate minus matching resistance (percentage points), clamped to 0–100%. The resistance grid, numbered in the same visual order as the in-game Stats Details screenshot, uses original ailment icons from the art archive. Unlisted Faith defaults to 97 for playable units and 50 for monsters or a custom target. Unlisted resistance defaults to 0. Both assumptions are editable. Crit-gated statuses are inactive in the non-critical forecast, and other conditional effects aren't assumed. This is not a battle simulation: linked status triggers, later turns, damage over time, or instant KOs aren't included in the damage number.

The type chain and element chain can each reach 20 links. Extra hits stop growing that track at 20. This is a fixed rule, not a calculator override; the separate +400% ceiling on the combined damage bonus remains as documented in the supplied formula notes.


## Battle context and high-impact effects

Quest, Arena, and Guild War use the Formation projections for their mode, including known Holo Mastery bonuses. The calculator inherits Formation’s saved mode unless the player picks a mode here; Formation's combined comparison opens as Arena. Mode changes do not rewrite the saved party. The picker separates loaded Formation slots and the Limit Break from normal results, and shows only the seven high-impact removal chips plus delivery type, element, and area.

A barrier and hit-limited DR are independently charged reductions. The estimate applies each relevant percentage before chaining and the per-hit cap, then uses the remaining protection on the remaining hits; their exact interaction with the cap has not been independently game-tested. A documented pre-damage break removes only matching barrier types. The target can also track Courage, Reraise, Haste, Protect and Shell removals. Protect or Shell needs a supplied rate to affect the damage number, and revival HP is not simulated.

### Crush at the defense-debuff step

A 60% Crush keeps 60% of the positive affected defense, dropping the fractional part before piercing. The forecast uses the strongest applicable same-lane debuff (flat or Crush) rather than counting both, consistent with the calculator’s existing same-lane policy. It does not use Crush to raise an already negative defense. Only a matching pre-damage effect can change the selected attack; on-hit and unresolved conditional effects are reported without affecting the cast.

Archived direct DEF, Unit Attack Res, and Area Attack Res Crushes use the max-rank value from the Buff table (calculation code 50). Mont’s enhanced Limit Break uses `BUFF_LB_LW_MONT_10_T2`: Area Attack Res, 60% remaining, before damage. Custom Crushes use the same logic and explicitly ask for the percentage remaining.

### Target-count damage

The supplied game-code rule applies to Archive Skill `strength` rows with `type: 75`, skill-power destination `dst: 0`, and additive `calc: 0`. Clamp the entered hit-list count to the row's breakpoint. Formula 0 floors count × rate ÷ breakpoint. Formula 1 floors the count's percentage of the breakpoint first, subtracts it from 100, then floors the resulting share of the rate. Add the result to the skill modifier before calculating damage; do not multiply final damage. Status chance and buff-strength destinations are not damage. The user enters the hit-list count because eligibility of allies, obstacles, and boss parts is unverified.

### Reusing the archive's conditional rules

Treat each row as four separate questions: which input the condition reads, how the formula transforms it, which value receives the result, and whether it adds or multiplies. Do not infer a different operation or recipient from a common formula number. Where possible, match the ability description, timing, and exact linked effect as independent checks.

- Type 75 reuses the same code for all 49 archive rows. Forty-four add to skill power. The other five map to verified linked effects: Lightning Res Down before damage (two Sphaera Historia versions), caster CT after the attack, Healing Power Down on hit, and Rose Blast's Sleep base rate before Faith and resistance. Counters, CT changes and ongoing effects do not advance a turn here. Negative-rate integer rounding is provisionally floored as described; verify a fractional signed example before declaring game parity.
- Formula 1 is a plausible fit for the ten type-72 height-based damage rows: a signed low-height penalty fades to zero at height 15, matching the text's increasing damage and negative rate. This is an opt-in forecast estimate, not verified. Record the lowest known height, one fractional case, and the breakpoint with a fixed target; capture one move per family, not all ten.
- Do not treat formula 22 divisibility, formula 51 distance, formula 40 condition multipliers, or linked effects as interchangeable with 0/1. Spell text and multiple records can support a hypothesis for a new pairing; any unresolved trigger, baseline, destination, units, or ordering stays disclosed instead of silently changing the result.

## Attack-granted buffs in Stats Details

The Active Buffs list uses resolved main-job abilities and the resolved Limit Break. Direct pre-damage self effects are marked separately from triggered effects; a recorded turn count means the buff persists, while a direct untimed bonus applies only to that attack. Selection is a temporary scenario, not a permanent build stat. In Hyoh's build, with Holo Mastery off, Merciless Heart and MA3 give 40 Slash and 40 Area penetration. Extreme Nova adds 40 to each before its own damage (3 turns). Beast's Roar gives 40 DEF penetration (4 turns); maximum Tier 2 Reincarnation adds 15 permanent DEF penetration, making the total 80 Area / 80 Slash / 55 DEF. The Damage Calculator already reads the chosen move's native pre-hit penetration.

The damage result header contains **Buffs active: Yes / No / Mixed** for optional attacker kit effects. It is hidden when none are available and never disables the selected move’s automatic effects. Detailed individual controls remain under Attacker kit effects.

For an imported team, the calculator opens the same Formation Stats Details and Active Buffs editor for the selected attacker or Formation target. Both views use the exact same browser-local team/slot scenario. Numeric effects are projected where the forecast supports them without double-counting the chosen attack's native piercing. The Active attacker effects summary displays MAG/ATK, resistance, penetration, Courage, and Reraise first; other effects are in More effects. A reported status may be useful context even when it is not part of damage math.

**Current Formation** and **Recent builds** are independently selectable from either side of Damage Calculator. Recent entries store the full fetched team and original per-slot inputs, rather than just a unit ID. If an occupied slot is replaced, the selected old build is pinned and the incoming team appears separately. Up to ten past build entries are shown in addition to the current formation. Legacy drafts without a loadout query retain snapshot numbers but cannot open the exact archived stat sheet.

## One-glance forecast

Before adding or moving a control, check whether it reduces the eye travel needed to answer the player's question. Keep the primary answer and its two odds in one compact block. Use one aligned value column, with Accuracy above Critical Hit; distinguish critical chance **if it lands** and label headline damage non-critical. Follow with Target HP and then Impact on this move, with aligned before/after values. Put explanations and diagnostic details after the outcome; do not print facts the archive can supply. Keep this reading order at phone widths and don't move information users already know how to find unless the new position is demonstrably easier to scan. Verify on a desktop and a narrow phone layout.
