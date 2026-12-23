# Ability rules reference

Tags: **ENGINE** = read in the game's code or seen in game. **OUR CHECK** = our own tools refuse it. **PATTERN** = only seen in the data. **UNKNOWN** = we don't know. "Not seen in the data" never means "illegal".

The companion file `ability_rules.json` has every list of values with names, the fields of `Skill`, `Buff`, `SkillExc` and `BuffCustomCondition`, and every buff type/calc pair with its record count and one example. Enum names come from the game's code (ENGINE). Counts and "optional / every row" come from the data (PATTERN).

## 0. General rules
- ENGINE: a `Skill` says who, where and how much. A `Buff` says what effect. A `SkillExc` holds extra settings that don't fit in either.
- ENGINE: `Skill.s_buffs` go on the user, `Skill.t_buffs` on the targets. Both are lists of `Buff` inames.
- ENGINE: one `Buff` row has up to 8 effects (`type1`/`calc1`/`val1`/`val11`/`id1` … `type8`). Its timing, duration, chance and conditions apply to all of them.
- ENGINE: `val` / `val1` style pairs (`val1`/`val11`, `eff_val`/`eff_val1`, `eff_rate`/`eff_rate1`) are the value at skill level 1 and at max level.
- **ENGINE, OUR CHECK: a `Buff` with condition 25 in `conds` or `continues` needs a `BuffCustomCondition` row with the same iname. Missing = nobody can log in.**

## 1. Which skill is what, and how a unit gets it
`slot` says what kind of ability it is, `type` what behaviour class. ENGINE for the names, PATTERN for the pairings.

| Kind | `slot` | `type` | `timing` | How the unit gets it | Example |
|---|---|---|---|---|---|
| Command | 1 | 1 | 0 | board panel (`panel_effect_type` 1), `get_job` picks the job | `SK_LW_WAR_S_1_INIT` |
| Support | 3 | 3 | 1 | board panel | `SK_LW_PLD_P_1` |
| Reaction | 4 | 2 | 4, 5, 6 or 9 | board panel | `SK_LW_WAR_R_1_MONT` |
| Limit Burst | 6 | 1 | 0 | `Unit.limit` | `SK_LB_LW_MONT` |
| Master Ability | 7 | 3 | 1 | `Unit.mstskl[]`, unlocked by the character quest (5.2) | `SK_MA_LW_MONT_3` |
| Vision (party) | 8 | 9 | 1 | `VisionCard.card_buffs[]` | |
| Upgrade carriers and levelled passives | 9 | 3 | 1 | board panel 1, 3 or 5 | `SK_LW_EC_MONT_C_01`, `SK_UN_BD_EC_DL_2000` |
| Unit-leader (commander) | 10 | 1 or 16 | 0 or 1 | `UnitCommander` | |
| Normal attack | varies | 0 or 1 | 0 | `Unit.atkskl` | |
| Equipment grant | none or 1 | 4 to 6 and 13 to 15 | | `Artifact.skl1` to `skl5` | `SK_ACC_LW_MONT_1_1` |
| EX upgrade (EX star) | 3 | 3 | 1 | `Unit.ex_star` chain (5.2) | `SK_UES_LW_MONT` |

- "Mastery" as a separate thing: `VisionCard.mastery_id` exists, but we have not traced it. UNKNOWN.
- "Dream upgrade": UNKNOWN (see 5.2).
- `Job.sklinfos` only sets cast / motion info per command type (`job_skill_info_type` in the JSON). It does not grant skills. PATTERN.
- A board ability is levelled with `AbilityLvTbl`, scaled by `Skill.lvup_cost_rate` (percent), up to `cap`. PATTERN.

## 2. How effects are attached and timed
| Field on `Buff` | Values | Meaning |
|---|---|---|
| `timing` | 0 QuestStart, 1 SkillBefore, 2 SkillAfter, 3 SkillReaction, 4 Critical, 5 Damage, 10 Weather, 20 Move | when the effect is applied. ENGINE |
| `chktiming` | 0 Eternal, 1 ActionStart, 2 ActionEnd, 6 SkillAfter, 10 ClockCountUp, 20 Weather, 30 Conditional | when its duration is counted down or checked. ENGINE (names); exact counting UNKNOWN |
| `chktgt` | 0 Target, 1 User | whose timing `chktiming` follows. ENGINE (names) |
| `turn` | 1 to 9999 | duration. PATTERN: absent on permanent passives |
| `rate` | usually 200, also 25, 50, 67, 100 … | chance to apply. PATTERN: 200 is the usual "always". UNKNOWN how it meets resistances |
| `no_dupli` | 1 | does not stack with itself. ENGINE (field name); exact rule UNKNOWN |

- ENGINE: timing is a property of the `Buff` row, not of the effect type. The same type/calc can sit on a before-damage row or an after-damage row, whatever the skill's category. To do both, use two rows.
- UNKNOWN: whether any particular type/calc ignores a given timing. We know of no illegal combination of `type`, `timing`, `chktiming` and `chktgt`; unusual ones are just untested.
- PATTERN (common shapes): passive = 0/0/0. After-hit debuff = `timing` 2, `chktiming` 2 or 1. Boost that must count in this attack = `timing` 1, often `chktiming` 6 with `chktgt` 1.
- Examples: `BUFF_LW_PLD_P_1_S` (passive), `BUFF_LW_WAR_S_1` (after the hit, 3 turns), `BUFF_FF15_PRMT_M_1` (before damage).
- Skill-level stacking: `Skill.dupli` (number) and `gdupli` (group name). UNKNOWN exact rules.

## 3. Effect construction
### 3.1 Type and calc
`calc`: 1 Strength (flat), 2 StrengthRate (percent), 3 Resist, 4 ResistRate, 10 to 12 heals, 20 to 22 damage, 30 Grant, 31 Release, 32 ReleaseBuff, 33 ReleaseDebuff, 40 Invalid, 50 / 51 "sum rate down". ENGINE names.
The data uses 403 type/calc pairs; see `buff_pairs` in the JSON. A pair with no record is unobserved, not illegal.

Some effects: `BUFF_LW_PLD_P_1_S` type 22 (DEF) calc 1 and type 1 (HP) calc 2. `BUFF_UN_BD_EC_DL_2000` type 312 calc 1, value 100 to 2000.

### 3.2 When `idN` is required
The `id` of the same effect number points to another row. PATTERN for which type uses which table:
- **child `Buff`**: 123 CondEnchant, 509 CondEnchantSkill, 559 CondAuraBuff.
  Example: `BUFF_DRAFTMATCH_028_2` (type 509) → `BUFF_DRAFTMATCH_028_2_EN`. `BUFF_UMWS_M_05_6` (aura, 559).
- **child `Skill`**: 509 CondEnchantSkill, 512 CondEnchantSkillOnly, 514 CondEnchantAutoDmg, 515 CondEnchantAutoReraise, 516 CondEnchantAutoSkillEnd, 523 CondAdditionalSkill, 524 CondEnchantAutoSkillDmg, 525 CondEnchantAssistSkillOnly, 526 CondAreaBuff, 547 CondEnchantAutoNoAttack, 548 CondEnchantAutoKnockout, 550 CondEnchantAutoSideTakedown, 551 CondEnchantAutoDmgValue, 552 CondEnchantAllySkillOnly, 558 CondEnchantAutoMultipleDmg, 560 CondEnchantAutoKnockout2, 564 CondEnchantAutoCommandStart.
  Example: `BUFF_EN_SLIM_M_01` (type 514) → `SK_EN_SLIM_M_01B`. `BUFF_GARENA_00022` (area, 526).
- **`SkillExc`**: 364 OtherReducePhyDmgDist, 365 OtherReduceMagDmgDist, 521 CondAddCostMP.
  Example: `BUFF_GARENA_00021` (364) → `SKE_LGVG_026_3` with `reduce_dmg_dist_min` 4, `max` 7.
  OUR CHECK: a distance reduction (364/365) without it is flagged. ENGINE (seen in game): it does nothing.

A trigger effect is usually `calc` 30, `rate` 200 on the parent; the child carries the real effect and its own timing. PATTERN.

### 3.3 Conditions
- ENGINE: `conds` (needed to apply) and `continues` (needed to stay) hold `buff_condition` numbers, e.g. 11 to 18 elements, 21 ally side, 22 enemy side, 23 self, 24 takedown, 175 to 177 HP above, 201 to 207 HP below. Example: `BUFF_MA_LW_MONT_2` has 14 (Earth).
- Condition 25 = custom. The `BuffCustomCondition` row has any of `content_condtions` (game modes; that spelling is the real field name), `visioncard_jobconds` (→ `VisionCardJobConditionGroup`), `visioncard_limitedconds` (→ `VisionCardLimitedCondition`). Example: `BUFF_MA_LW_FINA_3_S_2`. UNKNOWN: the meaning of each mode number.
- `tagN`: a list of number tags on one effect. UNKNOWN meaning.

### 3.4 `SkillExc` uses
`strcnd` + `targetBuff` (extra effect while a status holds), `reduce_dmg_dist_min`/`max`, `serialSkill` (follow-up chain), `add_skill`, `content_condtions`, `target_side`, `HandlingType` (text), `addCostRate`, `buffParams`.

## 4. Ability behaviour
### 4.1 Target and range
| Field | Meaning | Tag |
|---|---|---|
| `target` | `target` enum: 0 Self, 1 NotSelf, 10 own side, 11 enemy side, 12 all, 20 to 22 knocked out, 90 grid | ENGINE |
| `range_s` / `eff_s` | shape of the range / of the effect area (`range_shape` enum) | ENGINE (enum), PATTERN (which field) |
| `range_m`, `range_l`, `range_w`, `range_h`, `range_mh` | min distance, max distance, width, height, max height | PATTERN |
| `eff_l`, `eff_w`, `eff_h` | size, width, height of the area | PATTERN |
| `line` | 1 straight, 2 arc | ENGINE |
| `selfsel` | user may pick itself | ENGINE (flag name) |
| `selectable_target_num` | number of targets to choose | ENGINE (name) |

### 4.2 Damage
| Field | Meaning | Tag |
|---|---|---|
| `atk_type` | 1 physical, 2 magic, 3 both | ENGINE |
| `atk_base` | stat it scales from (`atk_base` enum: ATK, MAG, HP, AP, damage …) | ENGINE |
| `atk_formula` | 0 default, 1 Brave/Faith | ENGINE |
| `atk_det` | 1 slash, 2 pierce, 3 blow, 4 shot, 5 magic, 6 jump | ENGINE |
| `eff_val` / `eff_val1` | power is 100 + value, in percent (60 to 100 = 160% to 200%) | PATTERN |
| `atk_formula_t1` to `t3` | numbers used by the formula | UNKNOWN |
| `elem`, `elem_pri` | element list; priority skill or unit | ENGINE |
| `combo_num`, `combo_rate` | extra hits and their rate | UNKNOWN details |
| `cost_type`, `cost_ap`, `cost_mp`, `count` | 0 AP / 1 MP / 2 both; cost; uses per battle | ENGINE / PATTERN (`count`) |
| `def_wep` | weapon model used when the unit's own doesn't apply | PATTERN |

Example: `SK_LB_FF15_ARNT` (ATK, pierce, 160% to 200%, 27 AP). `SK_LW_WAR_S_1_INIT`.

### 4.3 Scaling (`Skill.strength[]`)
Each entry: `type` (what is counted), `formula`, `dst` (what it changes), `calc` (0 add, 1 multiply), `val1`, `val2`, `rate1`, `rate2`, `exc`.
With n = the counted value, ENGINE, whole numbers:
| `formula` | result |
|---|---|
| 0 Linear | min(n, val1) × rate1 ÷ val1 |
| 1 ReverseLinear | (100 − min(n, val1) × 100 ÷ val1) × rate1 ÷ 100 |
| 2 Fix | n = val1 ? rate1 : rate2 |
| 3 / 4 Decay | n = val1 ? rate1 : the linear / reverse formula using rate2 |
| 5 GreaterFix | n ≥ val1 ? rate1 : rate2 |
| 6 LessFix | n ≤ val1 ? rate1 : rate2 |
| 7 GreaterLessFix | val1 ≤ n ≤ val2 ? rate1 : rate2 |
| 20 to 24 Modulo | rise and fall repeating every val1. Exact shape not written up: UNKNOWN |
| 40 Mul, 50 Rate1, 51 GraduallyWithinRange | UNKNOWN |

`type` includes distance, height, target count, CT, level, action and damage counts, knockouts (`strength_type` enum).
Special types with `exc`: 100 extra effect through `SkillExc`, 103 follow-up skill, 104 added skill, 102 name handling.

"Extra effect while the target has X": `strength` = `{type: 100, formula: 5, dst: 21, val1: 1, rate1: 100, exc}`, and the `SkillExc` has `strcnd: [{tar: 1, type: <buff type>, calc: 4}]` and `targetBuff: [{iname}]`. Several `strcnd` entries are "any of". Example: `SK_DRGN_M_01_RP` / `SKE_DRGN_M_01_RP`. PATTERN: copied from how existing skills are built.

### 4.4 Barriers (`Skill.barrier`)
`type`: 1 Guard, 2 Life, 3 Count, 4 CountLife, 5 Turn, 6 TurnLife, 7 Element, 8 to 12 counter shields. `tar`: 1 all, 2 physical, 3 magic damage. `val` amount (count or turns), `scut`/`ecut` damage cut at level 1 / max, `slife`/`elife` shield life, `sref`/`eref` counter shield rate, `self` on the user, `mot`/`eff` animation. ENGINE for names; which fields a given type ignores is UNKNOWN.
PATTERN of fields by type: type 3 = `tar, val, scut, ecut, mot`; type 2 = `tar, slife, elife`; type 9 adds `sref, eref`.
Example: `SK_SHGN_M_03` (3 hits, magic, 30% to 50%). `SK_MA_LW_MONT_3` (type 9).
`bbrk` / `csbrk` break barriers / counter shields (damage type). ENGINE (names).

### 4.5 Reactions
- `slot` 4, `type` 2. `timing`: 4 DamageControl, 5 Reaction, 6 FirstReaction, 9 AvoidReaction, 10, 11. ENGINE names.
- Trigger: `react_d_type` (1 any, 2 physical, 3 magic) or `react_d_det` (list of attack kinds, as `atk_det`). PATTERN: a skill uses one of the two.
- PATTERN: `eff_rate` / `eff_rate1` is the activation chance.
- Example: `SK_LW_WAR_R_1_MONT`, `SK_FF7R_E_RUDE_R_1` (`react_d_det` [1, 5]).

### 4.6 Other sub-objects
`kback` (knockback: rate, val, dir, ds), `move` (type, flock, height, ismov), `wth` (weather: rate, id), `reflec`, `mafuken`, `replace` (section 5). Fields are listed in the JSON. Behaviour beyond the field names: UNKNOWN.

## 5. Upgrades and independent TEST copies

### 5.1 How an upgrade works
There is no "upgrade table". An upgrade is a **carrier** skill whose `replace` list says "while the unit has me, use `skill_after` instead of `skill_base`":

```
carrier Skill { replace: [ { skill_base: X, skill_after: Y } ] }
```

- ENGINE: the client resolves `replace` at run time; the unit keeps owning the base ability. Y is an ordinary Skill row and needs no ownership row of its own.
- PATTERN: every `replace` entry in the data has exactly these two fields.
- PATTERN: carriers chain. A second carrier replaces the result of the first (Y to Z), so point it at the latest result, not the original.
- UNKNOWN: which entry wins when two carriers replace the same `skill_base`.

So to make a new upgrade: (1) add the result Skill Y with its own Buff rows; (2) add or edit a carrier with `replace` X to Y; (3) give the carrier to the unit through one of the routes in 5.2.

### 5.2 What can carry an upgrade, and how the unit gets the carrier
| Route | Link chain | Carrier `slot` seen | Tag |
|---|---|---|---|
| Ability board panel | `UnitAbilityBoard` (iname = unit) `.panels[].value` = carrier. `panel_effect_type` 1 = learn ability, 3 = levelled passive, 5 = Limit Burst enhancement | 9 (also 3 for ordinary passives) | ENGINE for the effect types |
| EX star (Transcendence) | `Unit.ex_star.skill_set_id` > `UnitExStarSkillSet.skills[]` > `UnitExStarSkill.skills[]` = carrier. The set lists one entry per tier; a later tier's entry lists everything held at that tier, including the earlier carrier | 3 | PATTERN |
| Master Ability | `Unit.mstskl[]` (one per tier). A tier unlocks when the character quest with `Quests.skl_iname` = that skill is cleared | 7 | ENGINE (slot 7 is read as the Master Ability) |
| Weapon / accessory | `Artifact.skl1` to `skl5` (lists of skills). `passives_condition[i]` locks only the i-th skill of the list to certain units or jobs through `ArtifactPassivesCondition` | weapon passives | PATTERN |
| Vision card | `VisionCard.card_buffs[]` / `self_buffs[]` | 8 / 3 | PATTERN |

The carrier does not have to be a separate passive. PATTERN: 14 carriers are ordinary abilities that also have `replace`:
- slot 1 (command, 9 rows) and slot 2 (2 rows): taught by a board panel, or the result of another carrier. Examples: `SK_FF7_TIFA_S_2`, `SK_LW_BIGA_S_4`.
- slot 6 (Limit Burst, 3 rows): the unit's own `Unit.limit`, or the result of another carrier. Example: `SK_LB_FF5_BATZ`.
So any ability the unit holds can carry an upgrade.

Examples:
- Command upgrade from a board panel: unit `UN_LW_P_MONT`, panel 91 = `SK_LW_EC_MONT_C_01`, replaces `SK_LW_WAR_M_4` with `SK_LW_EC_MONT_C_01B`.
- EX star on top of it: `SK_UES_LW_MONT` replaces `SK_LW_EC_MONT_C_01B` with `SK_LW_EC_MONT_C_01C`.
- Limit Burst: panel 75 (`panel_effect_type` 5) = `SK_LB_LW_MONT_B_CH`, replaces `SK_LB_LW_MONT` with `SK_LB_LW_MONT_B`.
- Master Ability tier 3: `SK_MA_LW_MONT_3` (quest `QE_CH_LW_MONT3`) replaces `SK_LW_WAR_M_2_INIT` with `SK_LW_WAR_M_2_INITB`.

"Dream upgrade": nothing in the data has that name. UNKNOWN which screen it is; one unit that has it would be enough to trace it.

### 5.3 Board panel rules
- ENGINE: `panel_effect_type` 1 ability, 2 stat buff (`value` is a Buff iname), 3 levelled skill (needs `lvup_item_id` for its materials), 4 raises the level cap by `ival`, 5 Limit Burst enhancement.
- ENGINE: `unlock_type` 1 = owned from the start, 2 = unit level, 3 = job level, 4 = unit awakening count (needs `unlock_value` + 1). `get_job` (1 to 3) says which of the unit's jobs; `need_level` is that job's level.
- ENGINE: a Limit Burst enhancement carrier must be among the unit's abilities (opening the panel adds it).
- `jp` = cost; `open_item_id` points to `UnitMaterialItem`. `lines[].line_id` points to `Line`, whose `panel_id` pair joins two panels (panel 0 is the centre).
- ENGINE (seen in game): **do not reorder `panels`.** A board with the same panels in another order froze the ability screens. Change fields in place.

### 5.4 Making an independent TEST copy
Rule: every row you might edit gets a new iname; every list that names the original also names the copy.

**Most common case: changing ONE ability on a TEST copy that already exists.**
Minimum: if the `Skill` and its `Buff` rows belong only to the copy, edit just those rows (and the ability's text). If any of them is shared with another unit, make a new iname for it and repoint whatever named it on the copy (board `value`, `Unit.limit` or `mstskl`, `replace`, EX star skill list, or the `Skill`'s buff list). A new `Buff` with condition 25 also needs its `BuffCustomCondition`.

For a whole new copy:

**New rows (copy, rename, repoint every reference inside them):**
`Unit`, its `Job` rows, `UnitAbilityBoard`, `UnitClassChangeCondition`, `UnitExStar`, `UnitExStarSkill`, `UnitExStarSkillSet`, `UnitJpPoolRate`, every `Skill`, `Buff` and `SkillExc` the unit owns, **`BuffCustomCondition`**, the unit's shard `Item` and its `ItemConvertToSpirit` row, and the character quests (`Quests`, `OpenCond`, `QuestMission`) that unlock the Master Ability.

References to repoint: `Skill.s_buffs` / `t_buffs`, `Skill.replace`, `Skill.strength[].exc`, `Buff.id1`…`id8` (a Buff, Skill or SkillExc, depending on the type), `SkillExc.targetBuff` / `serialSkill` / `add_skill`, board `value`, quest `skl_iname`.

**Shared, do not copy:** job level tables (`JBLV_*`), job and recipe material items, AI rows, weapons, accessories, vision cards, stock quest missions.

**Append the copy's unit and job inames to every list that names the originals:** `ArtifactEquipCondition`, `VisionCardLimitedCondition`, `VisionCardJobConditionGroup`, `JobList` (entries are objects `{"job": "JB_..."}`, not plain strings), `ArtifactPassivesCondition`. Without this the copy can't equip things or enter job-limited quests.

**Rules that break the game**
- **A Buff with condition 25 in `conds` or `continues` must have a `BuffCustomCondition` row of the same iname. If it is missing, nobody can log in: the game hangs after the download.** ENGINE, OUR CHECK.
- Every iname in `s_buffs`, `t_buffs`, `replace` and `mstskl` must exist, or the data does not load. OUR CHECK (exact checks in section 6).
- ENGINE (seen in game): never delete a `Job` row that players already have; login crashed.

**Things that only show up in game**
- A skill iname shared by several units is one row. Editing it, or its text, changes all of them: copy it under a new iname and keep `motnm` / `effnm`.
- ENGINE (seen in game): a job placed on a different character model needs `cc_icon` to exist for that model, and its skill motions available to that model. A copy that keeps the same model does not.
- ENGINE (seen in game): a skill whose motion or effect file is not in the game data fails in battle with "Failed to read file".
- Give the copy names a visible "(TEST)" so nobody mistakes it for the original.

### 5.5 Progression and ownership
- ENGINE: a player owns a unit, its jobs, opened panel ids and learned abilities by iname. A TEST copy is a separate unit with its own progress; nothing carries over from the original.
- Changing a row the player already owns (same iname) keeps progress. Renaming it does not.
- ENGINE: the game loads all tables at startup, and the online side and the game need the same rows.

## 6. Where each restriction comes from
**Game engine (ENGINE)**
- Condition 25 without `BuffCustomCondition`: login hangs.
- A table with the same key twice: login stalls.
- A unit with an EX star whose shard has no `ItemConvertToSpirit` row: the unit details screen fails.
- At most 8 effects per `Buff`.
- A skill motion or effect file that isn't in the game data: battle fails.
- Board panels in a changed order: ability screens freeze (seen in game).
- A removed `Job` row that players own: login crashed.

**Our own tools (OUR CHECK)**, worded so an editor can copy them. Fail means refuse the save.
- Fail: for every `Buff` with 25 in `conds` or `continues`, a `BuffCustomCondition` with the same iname exists.
- Fail: every iname in a `BuffCustomCondition`'s `visioncard_jobconds` exists in `VisionCardJobConditionGroup`, and every one in `visioncard_limitedconds` exists in `VisionCardLimitedCondition`.
- Warn: every `BuffCustomCondition` has a `Buff` with the same iname.
- Fail: every iname in any `Skill`'s `s_buffs` or `t_buffs` exists in `Buff`.
- Fail: every `skill_base` and `skill_after` in any `Skill.replace` exists in `Skill`.
- Fail: every iname in any `Unit.mstskl` exists in `Skill`.
- Warn: every effect of type 364 or 365 has an `id`. Fail: that `id` exists in `SkillExc`.
- Fail: for every `Unit` that has `ex_star` and `piece`, an `ItemConvertToSpirit` row has that `piece_iname`, and its `spirit_iname` is an existing `Item`.
- Fail: every equipment skill's animation (`motnm`) and effect (`effnm`) files are in the game data.

**Only seen in the data (PATTERN):** everything tagged PATTERN above, including the slot/type pairings and which types use `idN`. Don't block an editor on these; warn at most.

**Practical advice:** block on the first two groups, warn on PATTERN, and test anything new in game. Rows that load correctly can still do nothing.

## Spot checks against real records
26 checks, all matched the records (this checks the data agrees with the rule, not that it was played):
command `SK_LW_WAR_S_1_INIT`; support `SK_LW_PLD_P_1`; reaction `SK_LW_WAR_R_1_MONT` and trigger list `SK_FF7R_E_RUDE_R_1`; Limit Burst `SK_LB_LW_MONT`; board upgrade `SK_LW_EC_MONT_C_01`; EX chain `SK_UES_LW_MONT`; LB enhancement `SK_LB_LW_MONT_B_CH`; Master Ability `SK_MA_LW_MONT_3` + `QE_CH_LW_MONT3`; levelled panel 126 and level cap panel 90 of `UN_LW_P_MONT`; timings `BUFF_LW_PLD_P_1_S`, `BUFF_LW_WAR_S_1`, `BUFF_FF15_PRMT_M_1`; children `BUFF_DRAFTMATCH_028_2`, `BUFF_EN_SLIM_M_01`, `BUFF_UMWS_M_05_6`, `BUFF_GARENA_00021`, `BUFF_GARENA_00022`; scaling `SK_DRGN_M_01_RP`; barrier `SK_SHGN_M_03`; damage and cost `SK_LB_FF15_ARNT`; condition `BUFF_MA_LW_MONT_2`; and across all rows: every condition-25 buff has its custom condition, every `s_buffs`/`t_buffs` buff exists, every `replace` skill exists.