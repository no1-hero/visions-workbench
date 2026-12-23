# Cleanse coverage: local Workbench build 6

Scope: 15 direct HP recovery Skill records (counting upgrade variants) in the 407 indexed Skill records across 11 units. No cast expansion. This is the desktop editor and exact Launcher records, not battle or export proof.

| Coverage | Records | Evidence |
| --- | --- | --- |
| Debuff and status | 9 | Pray and Holy Prayer (two records each), Healing Wind, Chakra, Breathing Technique, Saintly Healing, Knight’s Remedy. Choices match action type, recipient, skill timing, effect type, and self selection. Native active Job and Limit Burst witnesses establish that slot alone is not a delivery restriction. |
| Debuff only | 1 | Healing Ward. Exact standalone target-group precedent: SK_LW_CLR_S_1_KADI -> BUFF_LW_CLR_S_1_KADI_1. No matching status-cleanse witness. |
| Reaction held | 3 | Reactionary Heal, Counter Chakra, and Fighting Spirit. Counter Chakra already has native Esuna in the same recovery Buff; that is not proof of adding a second independent cleanse to the reaction. |
| Dual-recipient held | 1 | A120: Repair has the same heal links in Self and Target; do not silently redirect a new cleanse or run it twice. |
| Condition held | 1 | 2B non-damaging-action recovery below 70% HP uses a conditional Buff. Preserve that threshold before offering a related cleanse. |

## Verification

Run scripts/test-workbench-healing-coverage.cjs, test-workbench-cleanse-ownership.cjs, test-workbench-healing-cleanses.cjs, and test-workbench-automatic-description.cjs against the existing local 4200 using the project Node/Playwright setup. All passed on build 6. The matrix checks wiring for all 15; actual save/reload checks include the newly enabled Healing Ward, owned debuff/status, and both-way donor isolation. The builder now explains the excluded contexts rather than presenting a silent or generic dead end.

## Build 7: universal cleanse authoring in the current roster

The build 6 table above is historical, not the current capability matrix. All 15 indexed direct HP-recovery records now expose both cleanse categories in the shared desktop ability editor. Templates describe payloads and indicate witness status; they no longer determine whether a recipient ability exposes the controls. The user can choose before resolution or on resolve, and for dual-lane heals choose which healing lane receives each cleanse.

The implementation snapshot is owned by the TEST ability. The chosen existing heal lane supplies the recipient and trigger, including exact conditional references. The base Skill trigger and original healing links remain untouched. Newly formed delivery/timing combinations are authorable and explicitly not assumed to be battle-verified.

### Where the workaround kept failing

1. Build 4 proved a donor ID could survive a reload. That was a dependency, not the requested copy.
2. Build 5 gave supported cleanse templates owned, independent Buff payloads, but did not uniformly expose them.
3. Build 6 narrowed the heuristic but still withheld controls for five direct heals and one category on Healing Ward. Its test treated those exclusions as expected.
4. The new build 7 spec failed first on the existing routes. Shared subjob copies skipped rendering, then rejected save for the cleanse field, then refused to open a shared reaction with no older editable numeric fields. These were separate guards on the same feature. The shared panel-bound path now supports the same authoring operation while preserving exact panel ownership.

### What passed on the actual localhost artifact

- Reconciled 15 direct-heal records among 407 indexed Skills across 11 units. All 15 opened through the shared editor, selected a debuff and status cleanse, saved, reloaded, and materialized two owned Buffs without changing base healing links or Skill trigger. Shared skills were tested on a representative eligible unit's native panel, not all possible consumers.
- 9S's panel-bound Fighting Spirit stayed a reaction. A2's A120: Repair kept the original Self and Target heals; the test added the status cleanse to Self and the debuff cleanse to Target. 2B's below-70% recovery preserved Buff condition 207 in both owned cleanses.
- The exact Healing Wind inverse test still passes: donor fixture timing 1 -> 2, stored recipient timing 1 -> 1. Changing the owned copy did not change Dagger's original. Stable ID, Cancel and removal passed.
- An unseen synthetic Skill ID with the same healing shape received the controls; a non-heal control did not. This is a matcher test, not a future roster import.
- Game-style description still updates without dumping coordinates or costs into the prose. No existing draft, full roster expansion, hosted build, game export or battle state was changed.

### Guardrail for future parity work

The acceptance matrix must be based on the requested user operation, not inferred from what successful builds already do. Name the population, inventory supported entry points, run the operation through all relevant record shapes, and report editor save/reload, export, and in-game behavior as separate gates. Registration alone, matching IDs, and one passing specimen are not parity.
