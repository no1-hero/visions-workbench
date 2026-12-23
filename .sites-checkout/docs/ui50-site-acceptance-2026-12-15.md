# Workshop 50-list: site acceptance
December 15, 2026, Central Standard Time (UTC−06). Source: Hero's private Library proposal, Visions-Workshop-50-UI-and-Balance-Recommendations-for-Himmel.md. Work scope: #1–25 site UI; #26–50 are balance methodology, not approved roster/engine changes. Local 4200 only. Core formulas, game data, permissions, and publisher unchanged. Launcher changed only for the approved loopback import path. Baseline HEAD 55c8e4e6a7cfc57e3713085ac0d1afd726086733 plus retained prior work. Served checkpoint 17 after the 4:10 p.m. CST preview restart (formerly 99). Verified below means the stated UI acceptance was exercised within the described scope, not release clearance or exhaustive full-site parity.

| # | Status | Verified result or remaining gate |
|---:|---|---|
| 1 | Verified | Standard and WBEL carry exact trio/loadout, mode, supported modifiers and archive fingerprint. A nonmatching archive cannot be treated as the same verified comparison. Buff and chain setup outside scope is called out. |
| 2 | Verified | Five visible outcomes. Browser proof covers a real change to the CT opening threshold, damage/no-gain, and rejected unknown or unchanged cases; a separate positive first-hit survival fixture was not run. |
| 3 | Verified | Standard/WBEL one-slot equipment and support return unsaved; illegal/no-gain/stale returns blocked; Undo and both drafts/named saves isolated. |
| 4 | Verified | Exact pair, map variant and validated row/column/height reference carry to Lab. 1920/390 tests covered switching variants, incomplete placement and returning. Reference tiles do not feed forecast geometry. |
| 5 | Verified | Changing Nasha’s selected attack invalidates Mont’s pinned result. After repinning at 3 panels, Lab and the unsaved Formation preview name the replacement move and distance. Verified at 390/1920. The UI distinguishes a selected attack from AI choice. |
| 6 | Verified | Keep frozen result for reference or explicitly refresh from the newer draft. Verified stale WBEL fixture and no draft write; standard stale preview is disabled. |
| 7 | Verified for archived records | Durandal (cap 1) names current wearer and Gear 1; cancel changes nothing, confirm moves it. Charlotte’s Shield (cap 99) equips a legal second copy for Veritas of the Earth without moving Charlotte’s copy. Standard desktop and WBEL phone passed; separately verified held TMR. No explicit cap-0 record exists in this 3,034-row archive. Per Hero, omitted caps evaluate as 0 for the move decision; archived cap 99 is retained on the exact item. |
| 8 | Verified | Shared exact name/effect match sampled across catalog and both Formation pickers. Attack Type Res label matches unchanged semantics: A Blessed Sun Rises positive, Duet of Spear and Sword nonmatch. |
| 9 | Verified | Unit Browser and both Formation pickers keep Element, Job and common kit-effect chips available at narrow widths; advanced filters stay in a disclosure. Exact archive match/nonmatch for all three chips agrees with the WBEL catalog too. Multiple chips are OR; none shows all. 44 px touch targets and Reset verified. |
| 10 | Verified | Exact wrong job, wrong slot, and Main-only effect get distinct explanations without becoming selectable; tested catalog and both Formation routes. |
| 11 | Verified | Existing browse preserves legal exact matches that Fits my team omits; checked Gaffgarion/Sterne/Lenna with Mad Flames; WBEL card cases also preserve underlying eligibility and exact recipient portraits. |
| 12 | Verified | Sky-Soaring Boots current wearer portrait, source and destination, cancel no mutation, confirm vacates exactly the prior TMR slot. |
| 13 | Verified | Unit Browser, shared equipment picker, and Equipment, Vision Card, and Esper catalogs suggest a single exact-count change without silently applying it. 390px catalog checks restored Tide Ring (1), Dark Anima (2), Odin (2); impossible queries stayed empty. |
| 14 | Verified | Shared mobile picker jump lands on results or empty status; keyboard/Escape returns to opener without equipping. Shared standard/WBEL fixture at 320, 390 and 1920. |
| 15 | Verified | WBEL 390 Odin board preview showed 852-SP cap, valid partial selection, cancel unchanged, and explicit Use only. Separate exact-cap and overspend fixtures passed. |
| 16 | Verified | Formation and Calculator distinguish Basic 428, standing 1,171 (Durandal +200), and Shout+ +256 temporary power. Exact-ID handoff and changed-gear nonmatch verified; Lab correctly does not carry active buffs. |
| 17 | Verified | Opening Timeline pairs modeled CT readiness, selected actions and AGI shifts. Hermes Sandals changes Mont’s opener from behind Nasha to ahead; Beast Breaker remains selected and Blade Bash’s unsupported result is labeled not verified. It does not claim observed, AI-selected or executed attacks. 390/1920 browser checks passed. |
| 18 | Verified | Existing Lab card shows named incoming attack and remaining HP or unknown under fixed inputs. Desktop/phone synthetic Rain threat verified. Not a generic HP rank. |
| 19 | Verified | A tradeoff names the improved raw stat, the unchanged chosen outcome, supported costs, and unknown comparisons separately. Hermes Sandals raises Mont’s AGI 53→59 but does not improve Beast Breaker’s 307 damage, so a damage-goal swap cannot apply; the CT goal still verifies who readies first. |
| 20 | Verified for entered timing events | Damage Calculator shows named source/recipient, applied and expiry ticks, and active/expired at readiness. One-turn Haste from Alaya to Lasswell: active on recipient turn 1 (tick 10), expired before turn 2 (tick 20), browser 1920/390. No actual hit or unknown archive timing inferred. |
| 21 | Verified | Regular/custom/WBEL expandable spreads retain focus/filters and actual counts. WBEL banned-only denominator checked; updated source and keyboard fixtures. |
| 22 | Verified | Missing Unit Attack Res (Nasha's Blade Bash against Mont) blocks damage and HP thresholds but retains 100% hit and independent CT order. Known full barrier remains a genuine zero. Calculator guard and stale-result fixtures preserve unrelated conclusions. |
| 23 | Verified | Same-origin loopback JSON preview on 4200, exact path and 32 KiB maximum. Standard 1920 and WBEL 390 exercised invalid JSON, per-slot changes, cancel, stale draft rejection and explicit replace; named saves preserved. Other write paths remain blocked. |
| 24 | Verified, narrowed to filter | Hero replaced the eligibility proposal with one Eras tier filter in the normal Unit Browser. Uses the December 4 snapshot: 312 matched tier rows in 325 visible records. Jayden variants, unlisted and Reset verified at 390/1920; WBEL and Custom catalogs unchanged. |
| 25 | Verified | Shared exact Ibara positive/nonmatch and standard/WBEL × 320/390/1920 browser keyboard fixtures. Includes search, empty result, reset, focus return and no unintended equip. |

Acceptance complete for the 25 approved site proposals as scoped here. This is a local 4200 checkpoint, not public release clearance or a new WBEL or Eras ruling.

Build 84 final verification: exact shared picker contract and all six width/route keyboard cases passed together; clickable spread fixture passed.

Additional build 84 check, #2: verified the positive CT opening threshold through the real Standard Lab on desktop. Mont gains readiness over Nasha by replacing 3D Battler: Cloud Model +5 with Hermes Sandals. Damage is unchanged, other stats worsen, so only the chosen opening check allows an unsaved return. Both draft and named saves remain unchanged. This verifies the requested selected-outcome threshold gate in addition to the no-gain fixture; a separate positive first-hit survival fixture remains desirable.

Build 89: Formation page exit retains the server-resolved gear ID and effective Vision Mastery choice for the same validated build. Tested normal and older links on desktop/phone, removed-gear negative and WBEL draft isolation. Existing combat formulas and public v6.31 unchanged.

Build 92: Exact Agrias Normal Attack (840 with unknown Protect, 630 at 25%) and Halloween Alaya Normal Attack (1,200 with unknown Shell, 900 at 25%) matched the prior totals. The known Human target Belle clears the species warning. Single-target Lab cards and the Calculator report the same assumptions. Existing broad Calculator test still expects the older Copy Scenario button label. No public release.

Build 94: verified actual in-browser equipment-cap behavior without changing application source. Artifact cap counts: 152 cap 1, 180 cap 99, and 2,702 unspecified; zero explicit cap-0 records. Scope is archive copy behavior, not owned inventory or new cap rules.

December 15, 4:11 p.m. CST: local listener restarted in 2.61 seconds for the approved read-only JSON validation route; the build counter restarted. Exact route/method/origin, unsaved preview, cancel, stale draft, and 32 KiB guard verified. Hero confirmed damage, hit chance and crit are visible to AI; weights and tie-breaks remain unverified. No publication or game-data changes.

Build 14: focused browser checks passed at 390/1920. Common chips passed at 320/390/1920 in build 11 with positive/nonmatch source joins, OR and Reset. Legacy threat-matrix fixture now loads the actual survival/timing helpers and passes. No gameplay or public release.

Build 17: Eras is only a filter on the normal Unit Browser. No new report page, eligibility checks, or inferred tier assignments.
