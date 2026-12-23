# Workbench ability-field extension - local build 188

Scope: P0-02 for the current TEST cohort only. Source is the pinned Tactician Launcher 202603/558d5384_pro_346_enaabbb3ba, revision bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17. All fixtures use disposable browser contexts. Nothing was submitted, applied in game, or published; no new unit was enabled for editing.

| Actual ability card | Exact fields read back from the validated one-JSON ZIP | Interpretation shown on the TEST card |
|---|---|---|
| Aerith - Ray of the Ancients | ct_spd1 280 to 300 | Max-rank cast speed, raw; not a duration |
| Aerith - Protective Familiar | eff_l 1 to 2 | Area radius 2 tiles |
| Barret - Enraged Counter | eff_rate1 20 to 25; range_m 1 to 2 | Raw effect rate; minimum cast range 2 tiles |
| Barret - Maximum Fury | combo_num 3 to 4; combo_rate 77 to 80 | 4 hits; raw combo rate, not a hit chance |
| Barret - Point Blank | range_w 2 to 3 | Recorded cast width; not a new shape guarantee |
| Cloud - Triple Slash+ | hit 100 to 95 | Raw hit adjustment; no claim about the separate Guaranteed Hit behavior |
| A2 - Berserk Mode | hp_cost 10 to 15 | 15% of own max HP for this instantaneous source record with native full-rate own-HP cost; not generalized to other payment settings |
| 9S - Linear Spearshot+ | range_mh 5 to 6 | Exact native code, no invented height interpretation |

Every row above passed live-card edit, save, reload, unchanged original and exact local ZIP. The raw/decoded distinction also applies in Review. Ray's separate geometry check confirmed a TEST diamond on the actual grid while the native plus stayed unchanged, and incompatible geometry stayed held.

Reproduce: WB_MATRIX_EXTENDED=1 scripts/test-wotv-ability-field-matrix.cjs; scripts/test-wotv-test-targeting-grid.cjs. Run scripts/audit-wotv-ability-field-families.py --expect-build 188 for the scoped inventory (407 abilities, 410 effects, 10 extensions, one direct condition record). Counts are source field availability, not comprehensive authorization or per-record coverage. Unverified formula and special shape codes stay technical; local ZIP acceptance is not game-side acceptance.

Regression on the same build: Protective Familiar hit barrier 50% / four hits preserved its original physical reduction; Barret distance extension 7 -> 8 preserved both typed links; 2B paired Master Ability condition and separate AP cost packed together; 2P nested follow-up range 9 -> 8 packed the three-link chain and rejected an unresolved link. None of these runs broadened the allowed edit-pack tables.
