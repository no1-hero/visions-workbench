# Workbench regression contract

## Before calling a workflow fixed

1. Pin exact checkout, record ID/variant, desktop route, and tested source/artifact identity. Check writer scope and current served build. Use `http://127.0.0.1:4200/_offline/wotv-record-workbench` when that existing server is the assigned route. Don't reconstruct test evidence from a build number.
2. Establish the baseline before editing. For shared code, enumerate affected supported input families from the editor, validator/materializer, and actual data. Use existing tests first.
3. Exercise the real path: open editor, change the value, check live display and pending state, save to a disposable TEST pack, reopen/reload, inspect exact materialized data, then remove or cancel and verify the unchanged state. Add a nearby unaffected case and a disabled/incompatible case. Test the affected consumer if the task crosses into Formation or reports.
4. Never edit the user's existing FF7 draft, the Launcher, or game files. No download/export, game launch, second listener, unrelated checkout edit, or hosted release by default. Record any separately authorized extra gate independently.
5. Report: route/build or artifact, exact case, expected/actual, pass/fail/not run, original unchanged, and outstanding uncertainties. Update the rework tracker for meaningful implementation work. State what is visible, what persisted, and what is not proven in battle.

## Starter regression map

| Workflow | Existing checks / useful negative |
| --- | --- |
| Added effects | [Added effect removal](../scripts/test-workbench-added-effect-removal.cjs): distinct added records; cancel and remove independently; native records unaffected. |
| Healing cleanses | [Healing cleanse workflow](../scripts/test-workbench-healing-cleanses.cjs): check heal and DEF unchanged, and Curse removal distinct. Differential check to confirm separately if not already covered: choose before-resolution, reload, then on-resolve, reload. Check source ID, order, and description change together while healing, DEF and Curse remain fixed. |
| Description | [Automatic description](../scripts/test-workbench-automatic-description.cjs): pending → cancel → save/reload; description reflects effective data and doesn't overwrite authored text. |
| Recipient and targeting | [Effect recipients](../scripts/test-workbench-effect-recipients.cjs): Caster, Target, Both against exact linked data. For footprint changes, compare the preview with the saved tuple and distinguish cast range from impact area. |
| Missing support | Name the unsupported condition or unresolved source conflict. Verify that the UI doesn't silently substitute Original, discard an unrelated edit or report an unverified mechanic as applied. |

## Small refactors, not surprise rewrites

Name the source owner and consumer boundary first. Lock behavior with a narrow fixture; extract one coherent seam and compare before/after. Keep feature and behavior changes out of a pure refactor. Review by symbol and call site, not by whether a massive diff builds.
