# Workbench parity audit • 20 December 2026

Reference is the extracted Downloads/FFTPatcher_497 distribution (FFTPatcher.exe SHA256 FA64AAAD459DACEC625343904E154972004FBA97840C6C4BF51DFCA40D20A075) and the [tagged control inventory](workbench-master-control-checklist.md). Original ZIP unavailable. Executable metadata confirms AllAbilitiesEditor, AbilityEditor, CommonAbilitiesEditor and AbilityAttributesEditor. Static comparison, no FFT game session. Historical test results need replay. Start with the normal unit card.

## First fix the ability inspector
- [x] Replace scroll jumps with single-page selection. Keep the current ability, separate settings, targeting, effects, text, source and review. Preserve an all-fields view.
- [ ] Preserve pending values and selection through redraws. Surface invalid fields even when another page is open.
- [ ] Compare original values beside edits and show outstanding changes without leaving the page.

Local build 4 tests
- Focused Shot+ passed at 1600×1000 and 390×844 through Targeting, Review, All fields, invalid range rejection, save and reopen.
- Healing Wind retained both native links and added Shell plus a two-hit 50% magic barrier after reload. Desktop Cancel stayed accessible. The direct Self link test used a separate skill.
- Numeric rows show saved values. Original Launcher JSON remains under Sources & advanced. The Review badge counts summary rows. Original and saved can differ.
- Still open: invalid-field focus across every nested editor, all owner paths, and full export verification.

## Then close data gaps
- [ ] AB-02 through AB-05. Check type, costs, timing, targeting and formula operands independently for active, reaction, support, LB and equipment grants. A raw value or label alone fails edit parity.
- [ ] AB-06 and statuses. Verify exact recipient, timing, chance, duration and order for Healing Wind and Immobilize. Reject incompatible donors. Never infer a Self link.
- [ ] Skill sets and Jobs. Replay the 33 sets, follow the exact upgrade and return to its owner. Verify rank and board edits leave shared rows intact.
- [ ] Items and equipment. Distinguish direct item changes from granted abilities. Check both links after reload.
- [ ] Cross-editor workflow. Compare Review, reopened TEST, downloaded records and private calculator against the same edit. Verify Cancel and unrelated originals separately.

For remaining FFT tabs see the linked 17-tab inventory. FFT-only formulas, flags and ISO operations require no invented WOTV equivalents.

## Screenshot comparison • local build 5
- [x] Desktop Edit ability opens with the dossier ability list alongside compact Settings and Targeting. The Inspector supersedes the single-page default above. [Screenshot](workbench-ability-inspector.png)
- [x] Barret at 1600 × 1000 switched by exact record, returned and blocked a second switch with an unsaved edit. The range transaction passed again at 390 × 844. Healing Wind and direct Self link checks passed.
- [ ] Extend the index beyond the current dossier category. Verify shared panel and equipment paths separately.
- [ ] Match the Jobs, View Stats and Skill Sets examples with native WOTV controls. Keep unverified formula meanings explicit.

## Direct value editing • local build 10

[Healing Wind in the Effects editor](workbench-inline-effects.png)

- [x] Select the underlined number in a supported effect sentence to edit it there. The compact inputs below share the draft and show saved values. Save to TEST commits the ability and the supported effect changes together.
- [x] In the expanded targeting tuple, change the input or list in the row itself. Focused Shot+ held focus during refresh at 1600 and 390 px. The narrow dialog and tuple had no horizontal overflow.
- [x] Edit supported header badges, description and pending field values in Review. Source records and saved baselines remain read-only.
- [x] Healing Wind at 1440 and 390 px passed validation, Cancel, changing 310 to 305 and duration 3 to 4, Review and reload. The same test checked Immobilize chance, description and AP cost edits followed by Cancel. See scripts/test-workbench-inline-effect-values.cjs.
- [x] Local review ZIP contained recovery 305 (Healing Wind) and 18 (Refocus) with no original row changes. Custom effects passed same-row editing, removal and separate owner checks. Their existing local-only limit remains.
- [ ] Shared AP reduction on Ray of the Ancients has two ability owners. The inline editor lists them and keeps the shared value read-only. Additional shared-owner workflows, unknown numeric fields, conditional profiles and all ability families still need independent coverage. No battle test.


## Takeover acceptance — 20 December, local build 1 after restart

- [x] Restored the last successful Codex bundle on the sole localhost:4200 listener after its final turn stopped. Exact served Worker: 7bc059028c580a5da8020748c7269a7f09d50c71b65ee0188f1e60f9f9010bc1. Confirmed active Workbench JavaScript matches the saved client plus the generator's shared proof/resolver injection. No rebuild or source changes were needed for this handoff.
- [x] Pinned source: Launcher revision 311aa900413fdc832e8cb5300ed0ac3ca6e8f6deb332d210fc414f7caa579793; compared all 407 scoped Skills and 410 scoped Buffs byte-equivalently as decoded JSON rows. Targeting endpoint rendered 288 of 293 templates; 5 retained text-only/no grid. Verified plus, diamond, cross with side strips, line/rays, fan, two wings and directional T as covered by the pinned templates; shape 99 and arbitrary unmatched directional input stay held. Focused Shot+ pending minimum-range edits, Cancel and reopen passed in desktop Chrome. Template pass is not in-game positioning proof.
- [x] An existing shared native Buff can be edited in place in Effects. Saving Ray of the Ancients' Target AP reduction and A2's Self effect each created one ability-slot-specific TEST copy. Invalid save and Cancel changed nothing; Review, reload, repeat edit, and Formation kept that same copy and the other owners kept their original links. Codex also passed the alternate 2B Self fixture on this artifact.
- [x] Workbench, Review, reload and Formation agree for six mirrored links in both directions: Reraise+ (2), A2 (2), Sephiroth (FF7 Remake), and 9S. A mismatched substitute Buff was rejected. Older records can only use a proven upgrade route when it resolves to one eligible active slot.
- [ ] Adam remains a source conflict, not a mirror-witness failure. The Formation archive's linked base action SK_NIER_P_ADAM_5 uses Self BUFF_LW_EC_MNK_A_01_S; the pinned Launcher base uses BUFF_LW_EC_MNK_A_01_S_ADAM with different potency. The TEST upgraded action SK_NIER_P_ADAM_5_C was saved, but Formation explicitly held the projection. Do not simply relax the exact-match guard or substitute the generic Buff. Reconcile which native baseline Formation should use before enabling that projection.
- [ ] Still unverified: arbitrary conditional effects, the entire game population, export of these edits, and Offline battle behavior. No FF7 draft, Launcher, game export, hosted or Git changes.

Repro commands: scripts/test-workbench-shape-families.py; scripts/test-workbench-minimum-cast-grid.mjs; scripts/test-workbench-minimum-cast-grid-browser.mjs with WORKBENCH_TEST_LIVE=1; scripts/test-workbench-shared-effect-isolation.cjs (default Target case and CASE_UNIT=UN_NIER_P_N2TA, CASE_ID=SK_NIER_EC_N2TA_C_01B, CASE_LANE=s_buffs); scripts/test-workbench-inline-lane-parity.cjs.
