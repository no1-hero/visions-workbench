# WOTV edit-pack checker (local preflight)

This is a standalone, read-only checker for the contract orphenlegato supplied in the Dec. 18, 1:32 p.m. CST Workshop chat. It is not the server checker or evidence of approval. It neither applies nor exports packs, and doesn't interact with Review drafts, browser storage, save files, or the online game.

From the Visions Workshop checkout (PowerShell):

```powershell
$launcher = (Resolve-Path '..\..\..\Game data and tables\master game folder\Tactician Launcher').Path
python .\scripts\check-wotv-edit-pack.py --launcher "$launcher" --fingerprint
python .\scripts\check-wotv-edit-pack.py --launcher "$launcher" .\my-pack.json
```

Record the fingerprint when drafting from that snapshot. To reject a different snapshot on a later check, pass `--expect-baseline <sha256>` (use the same `--english` option in both runs, if applicable). Ordinary `before` values are checked even without a prior pin; a copy has no per-row `before` in the supplied contract, so the snapshot pin is needed to detect drift in a donor that hasn't been separately asserted.

Pass `--english <path to the existing pinned English extraction>` when the pack contains English text. The extraction, Launcher bundle and manifest are checked against known hashes; no extraction or archive decoding is performed by this checker. With no verified extraction, text entries are rejected.

## What is checked
- One JSON file: `title`, `notes`, `changes`, `new_rows`, `text`. Duplicate keys, redundant or overlapping edits, stale values, invalid types, unknown inames and collisions are rejected.
- The before value must equal the master field without coercion, or equal the localized English string as recorded. The comparison ignores JSON object member order, not values, text or list order.
- A new row must copy an existing same-table row; edits to a new row are its differing fields. Existing edits must be proved exclusive to TEST/Custom units; originals, shared and unassigned records, global job edits, deleted rows, economy and account changes are blocked.
- In-memory references can point to valid same-pack copies. Copied unit boards are checked against their owner's native panel and cost IDs in `UnitMaterialItem`, including element. Conditional Buff pairs must use the same iname and a recorded trigger/companion pairing. Distance effects with observed kinds 364/365 must resolve to a distance-bearing `SkillExc`; reversed distance bounds are rejected. Edited numeric fields must remain in their observed ranges or recorded categorical combinations.
- The report records the published Launcher version, exact per-file SHA-256 and combined baseline fingerprint. Exit codes: **0** local pass (or fingerprint shown), **1** rejected pack, **2** unreadable or unverified input.

## Where this preflight is intentionally narrower
The server's wire syntax for nested field paths, English keys and new unit naming was not supplied. Local conventions are top-level keys or RFC 6901 JSON Pointers for nested **existing** fields; qualified English keys such as `SkillExpr:INAME`; and a new `_TEST`/`_CUSTOM` id or a numbered copy of the source. The checker holds new localization keys (no exact Before), added/removed nested keys or slots, unrecognized fields and unproven condition/cost shapes rather than guessing. Known reference and condition rules are based on the current static snapshot, not private runtime logic, so this cannot verify server parity, actual game loading, or balance.

## Run the regression suite
```powershell
$env:WOTV_CHECKER_LAUNCHER = $launcher
# Optional: $env:WOTV_CHECKER_ENGLISH = '<verified English extraction>'
python .\scripts\test-wotv-edit-pack.py
```
The fixtures are in memory; no pack is written or sent by the tests.


## Package one validated JSON locally

The separate `package-wotv-edit-pack.py` command requires the fingerprint recorded at authoring time. It reruns this checker, then saves a ZIP containing one unchanged JSON. It rejects existing destinations and output anywhere in Tactician Launcher. It does not read Workbench drafts, submit, apply, or verify server acceptance.

```powershell
python .\scripts\package-wotv-edit-pack.py --launcher "$launcher" --expect-baseline <authoring-fingerprint> .\my-pack.json .\my-pack.zip
python .\scripts\test-wotv-package-edit-pack.py
```

Use the same `--english` input as when recording the fingerprint if applicable. `edit-pack.json` is a local member name, not a verified maintainer naming requirement. Keep the local status report separate rather than adding files to the ZIP. The Review drafts download control uses the same packager in memory through the private 4200 wrapper.


## Local Workbench Review

1. In the Personal Preview at `http://127.0.0.1:4200/_offline/wotv-record-workbench`, make or open a scoped TEST proposal and open **Review drafts**.
2. Use **Export TEST edits** at the top of Review. **Validate maintainer ZIP** checks the current draft, the active Workbench manifest, and the independently pinned live Launcher hash. Older drafts can be projected for export without rewriting them: saved IDs and proposals are kept, a missing board is copied only from pinned native data, and provably automatic unused copies are omitted. Text edits, unresolved targets and unverified structural changes remain blocked rather than silently dropped.
3. After **Passed local validation**, choose **Download maintainer ZIP**. Changing the draft or pack metadata invalidates the earlier result. Browser downloads contain only `edit-pack.json`; this does not submit or apply anything. Formation, save data, and browser draft state are not included.
4. Maintainer checks and game-side application are separate. There is no endpoint in the public Worker or generic preview. The local 4200 wrapper refuses foreign origins, wrong methods/content types, stale snapshots, oversized requests, and concurrent validation.

Owner acceptance: `test-wotv-review-zip.cjs` drives a disposable Tifa range draft and Aerith stat draft through the UI, independently opens the download and compares it to the reviewed pack. `test-wotv-review-zip-legacy.cjs` reproduces the original two-copy, five-proposal Aerith Review and rejects loss of any proposal or draft state. `test-wotv-review-zip-gates.mjs` tests HTTP guards; `test-wotv-review-zip-stdin.py` tests the checker adapter’s authored and rejected fixtures. Before another Launcher revision can export, re-audit both pins and update the adapter deliberately. A new revision is not automatically approved.

## Local checker: receiving record and geometry gates

New rows in a pack must be isolated to one receiving TEST/Custom unit; unchanged native dependencies may still be shared. Board Skill replacements must match the native destination's ability type and slot, not just the Skill table. A different Buff template replacing a Skill effect must have a native use in that Skill type, slot and Self/Target lane. These are local Workbench parity gates, not newly claimed maintainer rules.

Launcher Skill range_s and eff_s are shape selectors, not distances. A changed selector must have a same-context native witness; unrelated geometry codes are not accepted just because their integers are within a global min/max. Tifa's Omnistrike verifies native range shape 2 at radius 1 and rejects code 11 in that receiving context. Separate height, radius and min-range fields are not collapsed into the selector. This checker fix does not update older editor labels yet.

## Two local export outputs

After validation, **Download maintainer ZIP** is the Orphen handoff: one edit-pack.json, authored changes plus only the TEST links needed to isolate them. **Download Offline bundle (ZIP)** puts the validated server tables and, if edited, the TEST localization handoff in one archive. The localization handoff is not an installable client asset. Use individual table downloads only when a standalone replacement is needed. For an existing TEST unit stat edit that can be one file (Unit.json). Aerith's full Protective Familiar edit needs Unit.json, UnitAbilityBoard.json, Skill.json and Buff.json together. Export is read-only against the game; there is no install button.

The native table downloader reconstructs the full table envelope from the pinned Launcher file, changes only verified existing TEST rows, then adds the exact copied TEST rows. It reruns whole-pack validation for each file and refuses untouched tables, stale source and unsupported edits rather than silently omitting them. Pin and validate the actual updated Offline source before using it with a newer game revision. The loader's 12/20 mods layout, actual game loading, and maintainer acceptance require separate evidence.

An absent Target list on a copied native hit barrier can now be exported for the verified two-effect pattern only. The checker requires an exact ordered native donor pair in the same recipient context and a separate native witness for the same barrier family carrying two Target effects. It also checks individual TEST ownership and unchanged barrier members. Swapped donor order is rejected. This is not generic permission to add fields or resize arbitrary lists, edit originals/shared records, export new localization keys, or include shop data.

### Dec. 20 Offline loader placement (owner-supplied)

Native server table JSON belongs under <Launcher folder>\data\offline-server\mods\masterparam. Keep the same filename. Each supplied table replaces its baseline table completely, so keep all files changed by one TEST pack together and only use output for the matching Launcher revision. The ZIP for Orphen is not a native table and is not installed there. Offline needs an initial launch to create the folder, and a restart after the user places the files. This is placement guidance, not a game-side test or permission to install anything.
