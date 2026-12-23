# Private Formation browser evidence

Build 113 stayed served throughout the four passing regressions. Local 127.0.0.1:4200, workshop/review at 55c8e4e plus working changes. Launcher 202603/558d5384_pro_346_enaabbb3ba, fingerprint bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17. Disposable Chrome contexts only. Run scripts/test-workbench-private-builder.cjs and scripts/test-workbench-formation-stats.cjs with Node from the checkout. Companion checks are scripts/test-wotv-workbench-formation-removal.cjs and scripts/test-wotv-formation-native-provider.cjs. Both start at the Unit Browser and use the served client without intercepting requests.

## Report evidence

| Surface | Evidence and limit |
|---|---|
| Builder | Reference and TEST compared at 390 and 1440 pixels for cards, form, edit controls, Stats Details, dialogs and viewport overflow. Keyboard entry. Public share and export unavailable. |
| Ability report | Active TEST rows for Protective Familiar, Ray and Healing Wind. Protective Familiar reads 45 TP and its barrier remains 35% for three hits. An earlier pass caught inherited prose still claiming Immobilize after removal. The modified assignment now uses parsed effects without that prose. Targeting stays on the existing renderer. Shape codes are never used as distances by the preview adapter. |
| Cost report | Calculator Formation inputs derive from active actions in the incoming calculation, including barrier skills. Original 44 TP versus TEST 45 TP. Protective Familiar is cost only. No barrier damage outcome is inferred. Bounds 0 and 69 included, −1, 70 and fractional cost rejected. A barrier shape change is held. |
| Ray | SK_FF7_EC_AERT_C_01B retained target AP reduction −20, 185% and edited 21 AP. Removed BUFF_FF7_EC_AERT_C_01B via the inherited effect editor with the shorter SK_FF7_AERT_M_2 as native witness. Original still has Immobilize and 20 AP. The older ability itself is not the active slot. |
| Healing | 310 → 320, numeric fixture only. 2,436 MAG and 97/50 Faith, no extra Healing Power. 11,099 → 11,458 potential, +359. Both restore 500 with 500 missing. Original arithmetic checked in the native-provider regression. TEST potential and cap checked in the real Calculator. No secondary cleanse forecast. |
| Unit stats | Edit TEST stats → tier 3 HP 1,230 → 1,330 → save → reload. No equipment. Stats Details 7,513 → 7,877 (+364). Calculator 7,877. The difference includes job and percentage scaling. |
| TMR | Equipment → Edit equipment in TEST → tier 2 HP 378 → 388 → save → reload. Stats Details with AF_CLT_FF7_AERT_1 equipped 7,891 → 7,901 (+10). Calculator retains 7,901 after swaps. No edits to the shared item. |
| Equipment | The existing [3,035-row disposition ledger](../docs/workbench-formation-equipment-disposition.csv) classifies the TMR as armor and AF_LW_ROD_007_6 as a weapon. The staff was picked in the real UI. Separate default-type regression gives +255 MAG. Craft-specific stats vary. Classification alone establishes neither wearer eligibility nor arithmetic. |
| Slots | Add Tifa and Barret, swap Aerith 1 → 2 → 3 with her TMR. Calculator lists Tifa, Barret and Aerith (TEST) in that order. This proves one edited wearer alongside two regular units, not three concurrent custom drafts. |
| Stats Details | Checked Status Resistances, Piercing / DR, Attack Modifiers, Job Lv. Bonus, Affinity / Resonance, Permanent Stats, Commander and Vision Mastery, and source notes for all three. Checked HP numerically. Other section checks establish presence, not independent verification of each total. |
| Bestowed effects | Opened for every slot. No claim that conditional grants are active. |
| Recommended Stats and Party Coverage | DPS, Healer, Tank and All roles change both sets of visible rows at 390 and 1440. Fixed a control overlap in the private preview. Coverage is a Workshop estimate. |
| Party Abilities | Waited for the Vision Card report to load. No card equipped, so no card recipient arithmetic claimed. |
| Party Buffs | Waited for resolved party buffs, including Healing Wind. Actual range, turn order and in-game activation require encounter inputs. |
| Isolation | Original and TEST switch with the same loadout. Test verifies stale draft, untouched regular storage and old route. Disposable context only. No release, transfer to the game, or maintainer acceptance. |

## 30-law review

Design observations are distinct from player behavior. The named checks follow the existing Workbench reference.

| Law | Evidence or exception |
|---|---|
| Aesthetic-Usability | Canonical controls reused. No perception study. |
| Choice Overload | One preview entry and one switch. Reports open on demand. |
| Chunking | Ability rows, per-slot stats and party reports remain grouped. |
| Cognitive Bias | Unsupported outcomes labeled. Bias unmeasured. |
| Cognitive Load | Saved edit travels to Calculator without typing it again. |
| Doherty Threshold | No latency distribution. Some local rebuilds exceeded initial test timeouts. |
| Fitts | Private buttons have a 44 px minimum height. Pointer checks cover role filters at both widths. |
| Flow | Authoring through forecast exercised. No sustained player study. |
| Goal-Gradient | No artificial progress scale for free-form editing. |
| Hick | One Calculator entry. Native picker choices remain searchable. |
| Jakob | Existing Builder interaction patterns retained. |
| Common Region | Comparison and loaded input report grouped in private header. |
| Proximity | Original, TEST and delta share a row. |
| Prägnanz | Exact values for mixed units without extra chart axes. |
| Similarity | Same slot controls and report order. |
| Uniform Connectedness | One role selection controls both recommendation and coverage panels. |
| Mental Model | Original and TEST use the same wearer and loadout. |
| Miller | No recall measurement. |
| Occam | One renderer and the existing calculation path. |
| Active User | Keyboard route tested without an import or separate setup screen. |
| Pareto | No usage telemetry to infer frequency. |
| Parkinson | No user time budget imposed. |
| Peak-End | No satisfaction or recall study. |
| Postel | Enforce native field bounds and reject unsupported changes explicitly. |
| Selective Attention | Private status and source visible above existing controls. |
| Serial Position | Comparison precedes reports. Recall unmeasured. |
| Tesler | Native matching handled by provider. Unknown links remain held. |
| Von Restorff | Text distinguishes TEST independent of color. Recognition unmeasured. |
| Working Memory | Paired values visible and reload preserves the saved changes. |
| Zeigarnik | Interrupted draft reload tested. No study of resumption behavior. |

## 31-chart selection

The paired-value table is appropriate for two recorded endpoints and mixed AP, TP, HP and modifier units. Signed deltas retain direction. Paired dots would require separate axes, grouped bars would obscure small differences and lines imply unobserved intermediate values. No distribution, trend, spatial or part-to-whole claim is supported. Existing charts remain in the canonical reports.

## Boundaries

No exact inference for missing condition companions, inactive variants, unsupported barrier edits, map geometry, movement, range eligibility, AI, turn timing, external gear grants or unverified archive layers. The preview is bounded by the local JSON transport and one selected draft. Unselected catalog records are regular Builder inputs. No human usability or in-game validation was performed.
