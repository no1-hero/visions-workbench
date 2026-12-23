# Native Workbench editor coverage

Scope: desktop localhost, pinned Launcher `202603/558d5384_pro_346_enc615affb`, Workbench catalog fingerprint `311aa900413fdc832e8cb5300ed0ac3ca6e8f6deb332d210fc414f7caa579793`. The archive lists 401 masterparam tables. The automated matrix covers editor-facing domains, not economy, accounts, or every game subsystem. The raw table lookup is read-only. FFT Patcher is the workflow reference; WOTV records decide the implementation.

Run from the checkout in PowerShell, with the current 4200 revision substituted:

```powershell
py -3.12 -B scripts/audit-wotv-native-editor-coverage.py --launcher '..\..\..\..\Tactician Launcher' --expect-build 21
```

The script pins the served revision before, during and after the read, records source SHA-256 and served client SHA-256, verifies exact indexed raw rows against the archive, and emits counts and witnesses per native path, cast tuple, optional-mechanic combination and Buff type/calc pair. The matrix separates native presence, indexing and exact declared editor fields. A declaration is not proof that a field is reachable, safe to serialize, exported, or used in battle. A single known record is not proof of an entire family.

| Area | Native census and current boundary | Highest-value gap and disproof |
| --- | --- | --- |
| Skill / targeting | 17,473 exact Skill IDs, 407 in scoped records; 1,099 distinct cast/area tuples and 101 combinations of tracked optional mechanics. | Keep cast and area independent; model each exact tuple with witnesses. Protective Familiar range 1/2 now round-trips as TEST. Do not draw its original area code 2 at radius 2 using the radius-1 grid by analogy. |
| Buff, status, extensions | 23,932 archive rows, 23,931 unique IDs (one identical duplicate); 403 native type/calc pairs across 36,550 lanes. Scoped: 410 Buffs covering 155 pairs / 603 lanes. Offline strict formatter returned text for 62 pairs, including 424 scoped lanes; formatting is not editing. SkillExc 593/10; BuffCustomCondition 402/1. | Search every ID/type together, then resolve typed child and same-ID companion. Audit AP Consumption, Regen, Protect, Shell and Courage labels/units. Every type 509/calc 30 lane has a child reference; do not flatten wrapper to a scalar. Rates include sentinel 200 and others; not all values are percentages. |
| Upgrade / grant graph | 1,538 native carriers, 1,938 ordered pairs, no missing Skill endpoints. 41 carriers / 52 complete pairs in scope. Native grants include Board, Dream, Mastery, one direct Unit.limit, and nested result-only carriers; quest references do not confer ownership. | Add exact J15-type-5 Limit Burst resolution for 2B and 9S. Rude's unrelated Ziza reference must not activate. Tifa's nested result carrier needs separate cycle/activation checks; Sorcerous Storm currently has no native edge. |
| Job, board, Dream | Job 1,033/58; JobLvTbl 1,389/96; Board 368/11; EX class-change conditions 367/0; Dream SkillSet 367/11 and Skill 734/22. Shared Job does not own unit-board skill assignment. | Resolve EX requirement and one actual rank transition in the Jobs editor. Aerith EX White Mage joins JBEX_WATER_UR and unit 99/jobs 15; Rune Knight must not inherit it. Verify cost indices and ranked memory separately from class change / join. |
| Equipment and grants | 3,035 Artifact rows, 2,028 scoped Formation catalog, 11 editable TMRs; 21,432 exact skill-grant links over ranks 1–6, 12 items change grant list length by rank. Conditions: 70 equip and 218 passive grant. | Teach Used by and direct editing to distinguish eligibility, recipient, rank and ordinal. A2 and Cloud can both equip Type-4O Blade +1, but only A2 receives the first grant; second is unrestricted. No invented shared FFT Item Attributes table. |

Priority: (1) inline effect clients show real names/type + target, compatibility and dependency for every source; (2) deterministic add/attach/reopen/remove gates by family; (3) native EX/Dream/LB activation, then Job requirements and granted equipment semantics. Read-only visibility is always allowed before semantics are verified; new write paths remain scoped. No game export, FF7, hosted change or in-game verification in this audit.


## Library-driven selection, not a hand-curated case list

Use the FFT Patcher interaction pattern: find the effect type in context, then show the effect's value, application and dependencies without moving the user to a second editor. The type chooser is built by enumerating every native Buff lane and deduplicating each type per source record. English labels come from the existing native-effect vocabulary; unresolved labels use the exact native type, not an inferred description. Selecting a type filters the same inline catalog. Discovery does not confer attach permission.

For each candidate the next edit-support gate is based on the actual owner and lane, receiver targeting/delivery tuple, positional capacity, and closure of linked dependencies. Keep reference-only records discoverable. Require a browser transaction test and unchanged shared/original records before adding an automatic authoring rule. This audit, and not manual case-by-case prompts from the owner, supplies the positive and negative fixtures.
