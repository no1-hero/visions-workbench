# Workbench archive parity audit

## Dec. 19, 2026, 7:36 p.m. Central — local build 74

**Verdict: not at full archive parity.** Reference coverage, exact native row equality, editor coverage, and local ZIP eligibility are different gates. The archive is the pinned Tactician Launcher release 202603/558d5384_pro_346_enaabbb3ba. Snapshot fingerprint bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17; all 23 inputs in the served manifest independently hash-matched. There are 401 masterparam JSON files; this is not an instruction to expose or edit all tables.

| Area | Native archive | Workbench build 74 | Result |
|---|---:|---:|---|
| Skills | 17,473 unique IDs | 17,473 exact reference rows in 17,323 browse groups; 407 rows in the scoped editor payload | Exact discovery pass; editing partial. |
| Buffs | 23,931 unique IDs; 23,932 native rows including one identical duplicate | 23,931 exact reference rows in 10,487 browse groups; 410 rows in the scoped editor payload | Exact discovery pass; semantics and edits partial. |
| Jobs | 1,033 | 58 scoped exact records | Partial; no original/shared job writes. |
| Unit ability boards | 368 | 11 scoped exact records | Partial; full data reference and isolated TEST work remain separate. |
| Skill extensions | 593 | 10 scoped exact records | Partial. |
| Buff conditions | 402 | One raw companion in the scoped record model | Partial. Known pair and append checks are not global companion coverage. |
| Dream / respective skill rows / reincarnation | 367 / 734 / 110 | 11 / 22 / 6 scoped exact entries | Partial. |
| Equipment | 3,035 | 2,028 IDs in the Formation projection; 11 scoped exact records | Formation omits 1,007 native IDs, which need eligibility/relevance classification before counting them as defects. Direct item and granted-ability ZIPs are separate holds; shop editing stays out of scope. |
| Units | 2,511 native IDs | 11 new TEST-copy profiles, 7 existing TEST profiles (raw HP only), 2,493 not enabled for authoring | Partial; native rows include non-playable/internal variants. Denominator is not the number of playable units. |

All 1,129 scoped rows across 16 tables match the exact raw native row. An exact native record is not proof all fields are rendered, named or safe to edit. On both 390 and 1440 px, the actual Full Launcher UI again passed paginated discovery, grouped ID lookup, exact alias and round-trip test save.

**English/semantic coverage, not a localization release:** 13,990 Skills and 5,674 Buffs have a direct English name in the served catalog. Among Buffs lacking a direct name, catalog-specific metadata finds 1,930 with a decoder label and another 12,513 with a named parent but no decoder label. Another 3,814 have none of these three signals. A named parent is context, not an effect translation. Runtime rendering may show additional context; these are catalog metadata counts, not assertions that the native archive never translated them.

**Scope clarification (Dec. 19):** compare like-for-like native record types and supported subtypes only. For attachment, compare native ability type, slot and receiver lane. Cross-type donors and unrelated archive families do not count against parity. Raw archive totals above are inventory context, not the edit denominator.

**Completion gates:** On one exact served build, independently reconcile IDs and raw fields for agreed Workshop-supported tables, audit native links and source-backed presentation, and verify the agreed TEST edit/export workflows with originals unchanged. Separate excluded tables, non-playable/internal records, labels that don't exist in source, and in-game or maintainer outcomes; an in-scope gap is not an exclusion. First actionable step: classify the omitted equipment and unit records, then inventory condition/extension links and unresolved effect labels. Never weaken the export guard to claim parity.

**Reproduce from the Windows checkout:** run scripts/audit-wotv-workbench-archive-parity.py with --launcher pointing at the pinned Tactician Launcher and --expect-build 74; run scripts/test-wotv-full-effect-search.cjs against 4200 for the actual UI. The independent audit compares the served scoped data and generated catalog with the archive, and the browser regression checks the served catalog path. No game data, real drafts, product code, or public site changed. No maintainer/in-game test was run.

## Dec. 19, 2026, 10:16 p.m. Central - local build 154 re-audit

The same independent Launcher comparison passed on build 154: 23 input hashes, all 1,129 scoped rows across 16 tables, zero source mismatches. Exact reference catalog: 17,473/17,473 Skill IDs and 23,931/23,931 distinct Buff IDs. Authoring remains limited to 11 new TEST-copy profiles and 7 existing TEST profiles (raw HP only); the full 2,511-record inventory includes internal/non-playable rows. Equipment classification covers 3,035 native records; 2,028 belong to the scoped Formation picker. Core scope counts match build 74, not full feature parity. Raw source equality does not prove labels, relationships, presentation, edit completeness, export scope, or game behavior. Same-tab Formation load passed functional tests; the owner screenshot blocks final layout acceptance. The public v6.51 baseline is separate.

## Dec. 19, 2026, 10:33 p.m. Central - build 162 re-audit

Read-only live local audit: 23 pinned Launcher inputs verified, all 1,129 scoped rows across 16 tables exact, zero source mismatches. Skill/Buff reference coverage is still 17,473/17,473 and 23,931/23,931 distinct IDs. Authoring scope, equipment classification, and English/semantic counts are unchanged from the build 154 checkpoint. Formation and Calculator visuals and the Aerith TEST workflow were independently rerun at 390, 1440 and 1920px. This is a feature gain over 154, not wider archive coverage or evidence of game-side parity.

## Native relationship parity - build 162, Dec. 19 at 10:39 p.m. Central

Reproduce from the checkout: py -3.12 -B scripts/audit-wotv-workbench-native-links.py --launcher "<canonical Tactician Launcher>" --expect-build 162. The independent script verifies the four source file hashes against the served manifest and rechecks the served build after comparing the complete native tables and the Workbench reverse index.

| Gate | Result |
| --- | --- |
| Direct Skill -> Buff | 8,579 Self and 12,738 Target placements. All 21,317 resolve in Launcher; zero disagreements with the catalog reverse index. 81 distinct Skill-Buff pairs occur in both lanes and must keep both. 17,623 Buff IDs have a direct Skill link. The remaining 6,308 are not automatically unused; this is only the direct ability index. |
| Condition companions | All 402 same-ID BuffCustomCondition rows and their Buff records exist; catalog companion rows are exact. No blanket claim that the scoped editor can change every condition. |
| Skill extensions | All 593 catalog SkillExc rows match. 296 targetBuff placements and one add_skill placement resolve; 56 of 57 serialSkill placements resolve. The exact native exception is SKE_LW_EC_EXIA_02_C_01C serialSkill[0] -> SK_LW_EC_EXIA_02_C_01C_AD. Exact search across the 401 decoded masterparam files finds this reference only in SkillExc.json, no native Skill row. Keep it as a source gap, never synthesize or substitute a Skill. |
| Buff ID links | 2,242 fields id1-id8 resolve by exact membership to one of the three audited target tables: 879 Buff, 1,013 Skill, 350 SkillExc (154 distinct extensions). Membership is not an opcode interpretation or edit permission. |
| Catalog wording gaps | Of the same 3,814 unlabeled records from the previous checkpoint, 3,268 have an additional exact witness in these lanes (2,997 unnamed Skill parent, 150 incoming Buff, 121 condition companion; counts are not separate translations). 546 have no witness in the tested lanes. Native identity is preserved; English semantic parity is not claimed. |

No product code, existing drafts, Launcher records or public site changed. Next data pass: expand reverse usage to verified non-Skill sources and typed upgrade/serial paths; only promote a wording label when its native semantics and English witnesses both match.

## Equipment grants and native replacement lineage - build 162

Reproduce with scripts/audit-wotv-workbench-grant-upgrade-links.py --launcher "<canonical Tactician Launcher>" --expect-build 162. The audit pins the local build before/after, prints all five source hashes, and compares each served TMR field and replacement tuple with the decoded source.

| Gate | Result |
| --- | --- |
| Equipment-granted ability IDs | All 21,432 placements in Artifact.skl1 through skl6 resolve to Skill, across 2,457 equipment records and 2,576 distinct Skill IDs. The five skl6 placements are AF_LW_GUN_003_1 through _5; keep that field distinct from the five-level viewer. These links alone prove neither activation nor equip eligibility. |
| Condition links | All 1,238 passive-condition placements resolve in ArtifactPassivesCondition. Of 3,016 equip-condition references, 3,015 resolve. The exception is Garrousa Specific Weapon (AF_KAT_LW_GRZA_2) -> AEC_KAT, absent from ArtifactEquipCondition. The local Formation picker holds that item; do not infer eligibility from its name or weapon class. Equip permission and recipient-restricted bestowed passives are separate. |
| Scoped TMRs | All 11 exact owner -> Artifact links and all 55 grant field positions in ranks 1 through 5 match Workbench's served row/field model. This is not a full-archive front-end display pass. |
| Explicit replacements | All 1,938 native Skill.replace placements have both exact Skill endpoints. 1,538 owning rows, 1,799 distinct before/after pairs, 109 pairs with multiple owning rows. Preserve the owner and placement index; do not flatten them into a global active upgrade. All 52 scoped placements expose both correct field addresses in Workbench. This covers explicit native replacement fields, not every lineage convention or runtime unlock rule. |

The separate build 162 Exia SkillExc.serialSkill source gap remains; this explicit Skill.replace pass does not resolve it. No product, drafts, Launcher files, or public changes.

Browser cross-check: all 11 actual Equipment cards and Aerith Flowers' Protection effect edit/reload passed on a disposable browser draft after invoking the existing test with its old "Edit granted ability in TEST" locator replaced in memory by "Edit ability." The original test file still expects the retired label and remains a test-maintenance item. Value 25 -> 26 stayed on Aerith's TEST equipment chain; original and export hold unchanged.
