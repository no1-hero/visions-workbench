
# Workbench desktop checklist re-score: local build 6

This is the same eleven-row scope as build 185, not a total parity score. Local build 6, checkout HEAD 55c8e4e6a7cfc57e3713085ac0d1afd726086733 plus Workbench source overlay; artifact SHA-256 1ea9453bce63ce47d7fc113bad0a36586c4b6389ff08c1c87b3bdafea3b2287d. Launcher 202603/558d5384_pro_346_enc615affb; data revision 311aa900413fdc832e8cb5300ed0ac3ca6e8f6deb332d210fc414f7caa579793. Desktop Chrome 1440 CSS px, separate disposable contexts, no phone runs. No game exports, installs, runtime, changes to the owner's FF7 pack, push, or hosted change.

**7 Pass · 3 Partial · 0 Missing · 0 Not tested · 1 Out of scope.** This is a browser-only run: the historical build 185 tally of 9/11 used different scope including export. Do not report an apples-to-apples percentage.

| Row | Status | Build 6 evidence |
|---|---|---|
| WF-02 | Pass | Aerith’s Clothing rank 4 → Flowers’ Protection → exact original Buff → reverse usage → keyboard Back returned to the exact tier; five ranked links preserved with unchanged storage. |
| WF-04 | Pass | Holy Prayer Review shows TP 34→35 and heal 210→211% MAG; technical paths retained; desktop refresh passed. |
| WF-07 | Pass | Filtered previous/next, arrow/Home/End, boundaries, focus, and guard against abandoning unsaved edits. |
| P0-01 | Pass | 17,473 unique Skills + 23,931 unique Buffs match Launcher records structurally one-for-one in 27,810 search groups. Desktop pagination, Haste ranks, ID-only and wrong-table/empty negatives passed. 21,740 lack direct English names; not newly translated. |
| P0-02 | Partial | Selected native cases passed, including separate Shell/barrier and retained effects in Healing Wind and exact Ray geometry limitation. Not a complete operator, condition or field matrix. |
| P1-01 | Pass | 33 scoped sets; Rune Knight action swap, reaction and support replacements, exact slot validation, reload, undo, immutable source/sibling job and ability records. |
| P1-02 | Partial | Queen kept the same native TEST ID across six browser stat edits, reload and no added copy; Aerith Original rejected. The historical export portion was explicitly not run. |
| P1-03 | Pass | Distinct Doom Twilight IDs and stats; Heaven’s Cloud +1 native max tier, 2B-eligible/Tifa-ineligible, local named assign → reload → clear; preserved draft. |
| P1-04 | Pass | 87,429 resolved edges forward/reverse with exact use/owner context; 2,144 held lanes not offered as proven. Browser links and focus verified in Unit/Job/Board/Ability/Buff/Artifact witness paths. |
| P1-05 | Out of scope | Exact cross-tab validation/download with stale-revision rejection would require hitting the prohibited game export path. |
| P2-01 | Partial | 11/11 scoped units created disposable TEST Unit/Board and reloaded with immutable originals. Broader roster and historical export gates not enabled or rerun. |

**Effect-link versus new-ability attachment:** Reproduced both unit and equipment effect-link loops independently on build 6: Healing Wind + same-native DEF Target witness; Flowers’ Protection + compatible Area Attack Res. In each: cancelled one pending add (no saved changes), added and saved, reloaded, changed only the receiver-owned effect value, reloaded, removed, saved and reloaded. Original arrays, source effect, TMR reference, and sibling original ability links stayed unchanged. This does not attach a newly authored ability to an item, export an effect, or test gameplay. The new equipment-granted ability attach/detach gate remains **Not tested**, separate from the scored eleven rows. User's independent Flowers test also showed pruning and keeping their separate Healing Wind proposal; they did not assert a build number.
