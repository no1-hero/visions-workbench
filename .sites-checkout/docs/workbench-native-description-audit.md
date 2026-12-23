# Workbench description parity evidence

Build 37 on local port 4200. Eleven units; 407 Skill records, 380 English descriptions preserved exactly as displayed when unchanged, 27 with no verified English source description. Run node scripts/audit-workbench-description-branches.cjs to list exact actions, locations, Buff signatures and reachable effect/condition/upgrade edges. The audit does not write drafts or export game data. It traced 786 nodes and 568 edges, with no unresolved linked key in this indexed graph. That is not a complete game graph.

## What is proven

- SK_FF7_EC_AERT_C_01B: TEST Ray keeps native AP reduction and Immobilize; the added on-hit Unit Attack Res reduction renders in sequence, not as a raw number. One timing/recipient group shows the exact values. Reload, Cancel and removal verified.
- SK_FF7_BART_S_1: the native ATK reduction clause can be rewritten without title-casing “target & lowers”.
- SK_FF13_SNOW_S_4 / BUFF_FF13_SNOW_S_4: Unit Attack Res reduction follows damage. SK_LB_NIER_N9TS_B / BUFF_LB_NIER_N9TS_B_T: before-damage reduction precedes “then deals”. The exact profiles, not the sign alone, distinguish them.
- SK_ANIM_01_M_05: Magic Spikes destruction is before damage, independently of CT reduction. The owner approved adjacent “Magic Dmg / Magic Spikes” phrasing. Ray exercises neither → spikes only → both → barrier only → neither, with no duplicate clause.
- Newly authored Sorcerous Storm EX result: Magic Barrier Break appears before damage in both the unsaved editor and reopened TEST kit, preserving the native enhancement and its other link.
- Healing Wind: native heal and DEF, distinct cleanse timings, barrier, separate custom wording. Numeric effects and targeting stay outside the generated description.

## What remains

The generic renderer recognizes 198 of 285 direct effect links on ordinary cast actions. The other 87 comprise 64 needing a dedicated direct adapter or preservation of an already accurate native clause, 17 nested links, and 6 condition graphs. These are not 87 confirmed bugs or a parity percentage. Check exact type, calc, timing, recipient, conditions, linked payload and verified English. Ability prose, structured effect tags, Formation projection, and in-game behavior are separate. No hosted, Launcher, FF7 pack, or export changes.
