# Workshop design parity: practice, not a replacement game

The bar is that a WOTV player can ask a concrete question, form a prediction, play the scenario with legal actions, and reproduce or compare the result. Copy the useful design pattern, not unrelated game modes. Ranked ladders, matchmaking, live PvP, imported esports rules and claims of WOTV AI fidelity are out of scope.

| Reference | Pattern | Existing Workshop behavior | Remaining acceptance test |
|---|---|---|---|
| [Pokémon Showdown](https://pokemonshowdown.com/), [damage calc](https://calc.pokemonshowdown.com/), [replays](https://replay.pokemonshowdown.com/) | Builds, forecasts and shareable battle records form one workflow | Saved formations, Matchup Lab, shared damage formula, recorded outcome replay | Export teams, map, rules, opening state and engine revision together. A fresh browser recreates the same forecast; unsupported revisions are identified, never silently recalculated with different rules. |
| [Street Fighter 6 training](https://game.capcom.com/manual/SF6/en/ps5/page/8/6) | Record and replay a practice opponent | Named Battle Study lines and rewind | Record exact opponent move, target, hit choices and wait; replay from the same checkpoint, stopping clearly on the first illegal action. Deterministic practice is not live-game AI. |
| [Into the Breach](https://www.subsetgames.com/itb.html) | Show threats before a decision is committed | Queued cast overlays, damage and targeting preview | Differentiate committed casts, legal threat footprints, and unknown intent. Move preview recomputes threat coverage without changing game state. |
| [Final Fantasy Tactics](https://www.square-enix-games.com/en_GB/news/final-fantasy-tactics-tips-tricks) | Terrain, useful target previews and move/action order | Rotating terrain, height, facing, move before/after action | Select multiple independent legal targets when the archive allows it: show each outcome, charge once, then undo positions, resources, statuses and the exact chosen targets. Also validate movement skills and attacks through occupied lanes against the archive. |
| [Tactics Ogre: Reborn](https://www.square-enix-games.com/en_US/games/tactics-ogre-reborn), [Lichess studies](https://lichess.org/page/blind-mode-tutorial) | Rewind and compare branches from the same state | Phase undo, session Battle Study branches and state restore | Add readable branch annotations and portable named checkpoints. Reopen in a clean browser and compare positions, AP/TP, cast queue, and resolved outcomes. |
| [Expedition 33 gameplay](https://www.expedition33.com/post/your-first-look-at-gameplay-from-clair-obscur-expedition-33), [Lumina balance notes](https://www.expedition33.com/post/patch-1-4-0-is-now-live) | Make build cost and resource synergies legible | Per-move penetration sources and validated one-slot swap | Compare two changes against the same test: show the source, trigger, uptime or cost and the damage/accuracy/KO threshold that changes. Keep reaction-dependent or unverified values separate. |
| [Unicorn Overlord](https://unicorn-overlord.atlus.com/?lang=en), [FFXII Gambits](https://www.square-enix-games.com/en_EU/news/final-fantasy-game-should-play-first) | Explainable conditional action priorities | Manual decisions for both sides | After opponent recording, optionally expose simple practice rules with visible priorities. Report why a rule selected or skipped a move; never pass an illegal or unsupported action. |

## Release order
1. Make legal actions actually resolve. Independent selection is first; casting, resources, per-target forecast, and undo must share a resolver. Next cover forced movement and displacement, lifesteal, through-target attacks, and real status/linked-effect resolution; retain honest per-action limitations.
2. Add exact opponent recording and replay, then version-pinned scenario export/import.
3. Add threat envelopes and annotated branches, then extend source/timing comparisons and measured build tradeoffs.

Do not label the simulator complete until archive coverage and end-to-end checks establish parity for the relevant player-facing rules. Do not hide legal skills merely because their implementation is pending.

### Formation Check
Formation and the alternate Builder expose the archived loadout verifier for the
selected game mode. An issue names the affected slot and jumps to the available
control. Gear compatibility uses the same predicate as the picker; invalid gear
is rejected for shared or imported formations, not silently cleared. Optional
custom caps compare units alone, units with Vision Cards, or both with Espers.
A partial cost cannot pass a cap; caps do not prevent saving build drafts and do
not certify eligibility for a community league. No tournament data is inferred.

## v4.57 implementation boundaries

- Action Order shows the projected start/release timing of a selected legal cast and modeled status expiries. It uses the turn engine on an immutable projection; hypothetical cast effects are not applied to later rows.
- Possible attacks from current enemy positions are separate from committed casts. Movement, AI intent, and unmodeled attacks are not predicted.
- Scenario import uses canonical map and formation resolution and rejects mismatched Workshop versions. Practice steps are user-recorded choices, not server AI.
- Saved build variants can be ranked at explicit fixed-hit thresholds. Two-unit CT comparisons are not a full-match or uptime simulation. Existing historical snapshots are not altered by later editor changes.
- Full action parity remains open. The stock, unequipped roster scan covers 369 units, 1,105 unit/subjob loadouts and 3,345 actions: 1,101 are blocked in every tested loadout; 1,201 runnable actions are partly modeled. These counts do not prove in-game parity.

## v4.58 build and practice tools

- Following the current Formation is opt-in on Damage and per side in Matchup Lab. Saved formations, historical snapshots and replays stay pinned.
- Matchup search checks a page of candidates at a time, holds locked slots, can reserve teammates' equipped records, and reruns normal Formation eligibility before forecasting. Does not certify league legality or combine arbitrary slots.
- Opening AGI and second-turn thresholds use the shared CT model and stated starting assumptions. Combined-goal and saved-opponent comparisons report unresolved conditions rather than treating them as passes.
- Named opening benchmarks preserve map/rules version and formation inputs. Scenario HP overrides never rewrite the underlying build. Each benchmark has an independent practice state.
- Recorded action windows show modeled effects and resources at actual committed steps. Optional Practice Auto is bounded and deterministic: stationary, guaranteed, supported instant single-target attacks after a recorded opponent line, otherwise Wait. No unsupported effects or server AI fidelity is claimed.

## v4.59 shared healing
The Damage Calculator and Turn Simulator read the same direct HP recovery record. The simulator also commits verified timed riders from the command, with caster effects applied to the caster only. Unknown scaling, cleanses, mixed HP costs, and independent multi-select heal variants are still gated rather than approximated. No live-game parity claim.

## Direct action execution
For supported direct actions, the formation adapter reads the archived ability and compiles its rows into a per-action list of operations. Each operation carries its recipient, application time, numeric units, and archive reference. The map executes the same sequence for a preview or a committed action, including HP/AP/TP recovery and timed effects, without adding individual ability IDs. The engine calculates into temporary patches before applying any change; an invalid operation does not partially spend an instant action. Existing move-specific handlers remain for several validated complex mechanics while their underlying operators are implemented. Unknown conditions, damage-triggered effects, and unsupported targeting still do not execute.

### Recursive action-coverage audit

Build first with `npm run build`, then run `node scripts/audit-map-action-coverage.mjs /tmp/current-map.json`. Optional positional files after the output are Workshop formation exports to audit equipped loadouts. Compare equivalent before/after inputs with `node scripts/audit-map-action-coverage.mjs /tmp/after-map.json --compare /tmp/before-map.json` (both snapshots must use this version of the audit). Run `node scripts/check-map-action-gap-inventory.mjs` to verify the graph logic, including Summer Glaciela's nested aura, trigger and heal records.

The report keeps the real Workshop action gate, preview, execution, and charged release checks. `mechanics` adds three separate kinds of evidence per family: Workshop blocker/partial reasons, actual failures in the test fixture, and archived mechanics reachable through linked abilities/effects. `archiveBehindBlocker` and `archiveOnPartial` are follow-up queues, **not bug counts**: an archived rider may work, need a new fixture, or be masked by a different first blocker. Families can overlap; each count is distinct actions within its column. Structured examples carry the referral path to the actual archived effect. `mechanicDeltas` compares the same columns by family; changes in archive-only columns do not prove added execution coverage or agreement with live behavior.

The audit always reads the Damage Calculator’s curated condition index. With the original December 6 archive available, extract `tables/SkillExc.json` outside the checkout and append `--skill-exc /path/to/SkillExc.json`. This also follows raw conditional buff and chained-action references, without shipping the source table or expanding the Worker bundle. A known record is structural evidence, not runtime support. “Conditional damage runtime gap” reports a real unresolved rule exposed by the Workshop damage compiler, while “Condition reference outside loaded extracts” only describes an incomplete audit input. “Reference not found in loaded archive sources” is limited to the inputs then available; it is not a claim that the game never had that ID. Compare only snapshots with equivalent condition input sources.
