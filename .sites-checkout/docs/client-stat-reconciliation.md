# Client stat reconciliation

Reference: the December 6 Sterne, the Lion's Blade **Stats Details** capture,
and the same build shown in Formation. These are player-specific values, not
defaults for every copy of the unit. The executable fixture stores the Basic,
equipment/guild, Esper, and party columns separately, including displayed
rounding discrepancies. Never set a calculator output directly to the fixture.

## Reproduced

- **Basic:** 15 rows with archive-backed values, including 4,579 HP, 463 MAG,
  59 AGI, 197 Luck, and Range 1. These are independent of gear and do not include
  maxing the reincarnation track.
- **Esper:** Madeen at third awakening and resonance 9 is the only archived
  stage/rank pair matching the six unmodified observed Esper values. Each
  applies upward rounding after scaling. Legal board nodes 1, 2, 11, 24, and
  25 account for +3 ACC and +20% MAG. At 90% resonance, Madeen contributes
  118 MAG; the board contributes floor(463 × 20%) = 92, for 210 Esper MAG.
- **Direct unit board:** read only unconditional stat panels from
  `UnitAbilityBoard` and `Buff` against the verified maximum job record.
  Sterne's ordinary board includes +100 flat HP and +87 flat MAG; the unit
  board's separate +20% MAG is shown, not applied under an assumed percentage
  formula. Unmapped and linked effects aren't silently treated as zero.

## Controlled main-card removal

Removing Ships Across the Sea changed HP by 482, DEF by 3, AGI by 5, and DEX by
50, exactly its raw card stats. MAG fell from 2,278 to 1,977, all in the
equipment/growth column. Party MAG remained zero and Esper MAG stayed at 210.
From the 301 MAG loss, 162 is the card's raw stat; 139 matches its +30% bestowed
applied to 463 Basic MAG (138.9 before rounding). This does not distinguish
round-to-nearest from round-up, nor establish the bases of other layers.

## Max EX board nodes

The previous calculator read direct board stat panels but skipped learnable EX passives.
At max rank Sterne's job level 19 node adds **2,000 Damage Limit** and the job
level 25 node adds **30 MAG**. His 9,999 record value therefore becomes 11,999
before other sources of Damage Limit. These nodes are separate from reincarnation.
The projection walks each unit's own records; it does not copy Sterne's MAG to other units.

The separate sub-card removal capture (main card restored) measures +38 MAG,
+206 HP, and +1 DEF from the sub slot. It does not prove a universal ratio or
how both cards interact when removed together.

## Controlled completed TMR comparison

The Unit Status comparison showed 76 AGI with the Trust slot empty and 90
on previewing the completed TMR with the other two slots unchanged. The
archive-backed contribution is 8 native TMR AGI, 1 raw AGI from each of
three selected Speed stones, and 3 from the Speed set. Raw AGI participates
in equipment overlap once and is broken out from equipment in the source
ledger. The +14 delta does not establish the remaining source breakdown
of the 76 AGI baseline.

## Not yet reproduced

- The reference equipment/growth column is a combined output, not each
  individual item, Vision Card, statue, or support effect. The same portrait
  and equipment name need not imply the same item design, upgrades, or
  Truststone rolls. In the earlier archived loadout, the combined modeled SPR
  already exceeds the client total; treating every residual as a missing
  positive bonus would be incorrect.
- The current archive includes the flat/percent records for guild statue
  tiers and compatibility buffs. Own Affinity applies only in battle and is
  intentionally excluded from permanent stats. The player's active statue tiers,
  exact six Truststones, gear designs and rolls,
  and all applicable percentage bases/rounding weren't captured.
- Displayed AGI sources sum to 129 but the client reports 130. This could
  be rounding or another component; the fixture preserves both rather than
  adding a fabricated point.
- Bravery/Faith are character state (both 97 in this capture), not inferred
  from static unit records.

Next comparison: use the same card on a unit whose 30% of Basic MAG has a
nonzero fractional part below 0.5. That separates round-up from round-to-nearest.
Guild tiers and exact Truststone rolls remain separate inputs.

```sh
npm run build
node scripts/check-client-stat-capture.mjs
```

## Solo Sterne, with Belle and Jayden removed

The solo sheet shows **114 AGI**, **66 Unit Res**, **34 Area Res**, and
**55 Magic DR piercing**. The last total reproduces as +20 from Lion’s Fang,
+20 from the max Dream Enhancement passive and +15 from Madeen’s selected
board. The same Dream Enhancement passive supplies the missing +20 Unit Res;
Ships Across the Sea supplies +24 party Unit Res, Madeen +20, and Arena Vision
Mastery +2. For Area Res, Oath of the Lion’s Blade gives +12, Arena Vision
Mastery +2, and Madeen +20. Its board also explains +3 CRIT, and resonance
rank 9 explains +73 Luck. These effects are sourced from each unit’s own
records and conditions, never copied from Sterne.

Arena Holo records explain +2 DEF piercing (A Journey Going Nowhere), +2
unit piercing (What Fills the Heart), and +2 of the +62 equipment/growth
Area piercing (A Soul of Despair Across Time); Oath and Lion’s Fang supply
the remaining +40 and +20. The +15 party Area piercing is still present in
the solo capture and is not assigned to a guessed teammate or card.
Sterne’s +12% support AGI is consistent with +7 of his Basic 59 AGI; it closes
the solo gap, using a conservative floor. The capture cannot distinguish
floor from nearest. The party screenshot still contains a separate one-point
AGI discrepancy. Other unmatched totals remain partial; the +5 attack-type
piercing records for Light Elemental Mastery are identifiable but depend on
account progression that the builder does not know.

The generic max Dream Enhancement passive adds +15 SPR piercing, completing
the observed 57 (40 Oath + 15 Dream + 2 Arena Holo). It also adds +5 ordinary
physical and magic DR, distinct from wider-area DR. The remaining +12 on
each solo DR row agrees with Maximillian +1's archived HP ≥50% passive:
20 support + 5 Dream + 1 Arena Holo + 12 conditional = 38. Workshop keeps the
+12 visible but separate from the 26 always-on subtotal.

## Commander and formation size

The game archive has 50 Commander records and 78 paired passive effect
groups. The separate Commander slot doesn't occupy a deployed unit slot or
increase unit cost. Glaciela (Sea God's Maiden) resolves to the base party
effect and its enhancement: **+9 and +6 Area Res piercing**, respectively.
With the verified Arena recipient Sterne, 62 + 15 reproduces the screenshot's
77. The active Wounded Wolf's Pride is presented separately, not as a
permanent Haste or buff-removal protection. Main/sub VC winners remain separate
from the independent additive Commander layer. The archive lacks the full
Commander eligibility table, so unverified mode/recipient combinations do not
enter totals unless manually confirmed in the matching mode.

Workshop's Quest mode has five active deployment slots; Arena and Guild War
have three and display the other two as locked. Locked slots are invisible to
the cost, effect, report, sharing, and export calculators. The same browser
retains their exact choices on switching modes or between the two Builder
views. Legacy three-member Quest build files are still accepted.

## Controlled Oath removal

The equipped formation displayed **2,370 MAG (−111)** and **54 Area Res
(−12)** with Oath of the Lion’s Blade removed. The red deltas refer to this
formation; the older 2,278 MAG capture had different gear/cards and is not
the baseline. The implied same-build total with Oath is 2,481 MAG. The
111 loss matches 24% of 463 Basic MAG, not 24% of geared MAG. Workshop
now includes unconditional equipped-support MAG percentages using the
verified Basic MAG basis, with the conservative floor (nearest gives the
same result here). This does not validate the separate Master Ability,
unit board, guild, mastery or party-card percentage layers.

## Equipped build source audit

Run `npm run build && node scripts/audit-equipped-stats.mjs` for an independent
comparison of 33 pictured rows. The audit enters the item values from the
client instead of changing the game catalog or setting totals to the capture.
Its reference is the solo 114 AGI / 2,278 MAG formation. The later 2,370 MAG
Oath-removal screenshot was a different build and is used only for its red
−111 MAG / −12 Area Res deltas.

- **Gear ability vs gear sheet:** Lion's Fang matches the archive. Shield
  Maximillian +1 has 1,495 HP, 26 DEF, 9 SPR, and 17 critical evade, unlike
  its generic archive stat export. The equipped Hairpin totals already
  include 702 HP, 86 MAG, and 3 AGI from raw Truststones. Capture totals
  override the corresponding gear record values before gear overlap.
  Truststone set/perk effects stay separate; the raw rolls are not added twice.
- **Sub VC:** The isolated max standard Siesta swap is now counted as 206 HP,
  38 MAG, and 1 DEF. This doesn't generalize DEF rounding or apply to Elder
  ranks or other cards. Remaining cards need an exact stat-kind/rank mapping.
- **Holo/Main/sub/Commander:** Arena Holo contains 9% MAG, 12% HP, 9% ATK,
  5% DEX and 3% Luck in this max-unlock scenario; these percentages are now
  disclosed by source rather than discarded. They are not converted into raw
  points without a verified basis. The Commander +15 Area piercing and the
  main card 139 bestowed MAG are separately tested and independently counted.
- **Account:** Light Lv. 60 reproduces the missing +10 critical evade and
  +5 in each attack-type piercing row on this unit. An optional selector
  applies the records only to Light units. The exact Guild statue tier
  records are selectable independently. Snake's +2 SPR, Bull's +2 DEF, and
  Giraffe's +5 CRIT identify ranges of candidate tiers, not a unique set.
  Hunt at Lv. 5 adds 7 ACC and 6 evade; the client gap is 7 ACC and 5 evade.
  A single statue assumption does not close both.
- **Still unverified:** Skill/EX and Master Ability percentage bases,
  which Master Ability ally effects apply back to the caster, statue
  percentages, whether enabled Holo tiers match the tested account, party
  percentage/compatibility rounding, complete equipped Truststone perks,
  mode/map and trigger restrictions, and account levels. These are listed
  or excluded, not invented. The client also shows 97 Bravery and Faith;
  those are account inputs, not output of the unit calculator.

With entered gear and verified sub VC, the MAG subtotal is **1,858 / 2,278**
(a gap of 420). Multiplying the main card's +30% by Oath's +24% on the same
Basic MAG would introduce another ~33 MAG: the isolated observed deltas are
instead 139 bestowed main-card MAG and 111 Oath MAG. This is consistent with
Basic (raw corrected for job growth) first, percentage sources using separately
resolved layers, then flat additions. Matching the two deltas is not a proof
that every percentage source shares a bucket or rounding rule. A matched
loadout with and without the main card, toggling Oath in both states, can
reject the remaining combinations without relying on totals from different
parties.

## Three-member Arena capture, Stag as sub card

The matched Workshop export reproduces 1,737 MAG. It does not contain selected
Esper nodes. The in-game Madeen board screenshot maps to 23 nodes costing 850 of 852 SP.
It matches +92 MAG, +3 ACC, +20 Unit Res, and +20 Area Res
from the earlier candidate path and adds the pictured Elemental Res, Magic
Attack and HP Absorb nodes. Standard HP and MAG use the global
slot ratios from VisionCardSubStatus, corroborated by the controlled Siesta
swap, so Standard Stag adds 181 HP and 55 MAG. Its other stat ratios, and
the extra raw bonuses from Elder Awakening, are not inferred.

The exported Standard rank was wrong for the matched capture: the original
card screen shows Elder Stag. The Elder sub-slot multipliers reproduce 217 HP,
74 MAG, 27 DEX and 10 Luck from the card's archive stats. AGI 1 is directly
observed; its general multiplier remains unknown.

Sterne's actual MAG columns are 463 Basic + 1,669 equipment/statue/etc. +
210 Esper + 138 party. These shown columns sum to 2,480, one less than the
displayed total of 2,481; no rounding adjustment has been inferred. The 30%
Stag party bonus is
floor(463 × 0.30) = 138; adding the flat Unit (+87) and EX (+30) board
nodes to its base would incorrectly make it 174. Madeen independently matches
118 resonated MAG + floor(463 × 0.20) = 210. The earlier fit against the
Standard-rank export is superseded. This does not verify the percentage
basis for Master Ability, Truststones, guild statues, or any other source
in the mixed equipment/statue column.

Compared with the solo Standard Siesta capture, the in-game combined MAG column rises from 1,605 to 1,669. The swap raises raw MAG by 36 (74 versus 38), leaving 28 for Elder Stag’s +6% personal bonus. This matches round(463 × 0.06), independently of the +138 in the party column. Standard ranks and other sub-card bestowed percentages remain unverified.

## Matched Arena recapture without Sterne’s two VCs

Leaving the other party members and Sterne’s loadout alone, the capture
shows 15,174 HP, 1,939 MAG, 125 AGI, 515 DEX, 474 Luck and 42 Unit Res.
Workshop's direct card deltas are 1,935 HP, 541 MAG, 6 AGI, 77 DEX,
10 Luck and 24 Unit Res. These match the game's deltas except for
one point of MAG: the published game total falls by 542.

The same reconstructed build without Sterne’s own cards reports 1,528
MAG. That is 411 below the 1,939 capture, versus 412 with the cards on.
The large deficit is therefore independent of Sterne's two equipped cards.
The comparison leaves his non-VC percentage sources and raw equipment
rolls unchanged; it does not identify any one of them as the cause.

## Per-layer core-stat estimates

Select the highest eligible percentage within each competing layer and
apply it independently to Basic. Keep distinct layers additive and label
the result as an estimate rather than changing the verified Basic,
known card/Esper deltas, or game rounding records. The matched Arena trial
projects 2,485 versus 2,481 MAG and 17,098 versus 17,109 HP. With Sterne's
two cards off it projects 1,944 versus 1,939 MAG and 15,163 versus
15,174 HP. AGI, DEX, and Luck still miss by six in the dressed comparison.

### Default rounding

Round fractional modeled bonuses upward across stat families. This applies
to estimated Basic-stat percentage bonuses, weighted equipment overlap,
and scaled sub-slot VC party and bestowed effects. Unverified Standard
sub-card raw HP and MAG use the same default. Exact integer values are
unchanged. Retain observed calculation stages that contradict the default:
Basic job growth, the combined main/sub party AGI amount, the captured
Stag/Siesta contributions, and measured Esper-board and support deltas.
This policy is not a claim that every in-game rounding stage rounds up.

## Arena combat-stat recapture

- Critical Evasion: raw Shield armor 17 plus half of the Hairpin's 9
  gives 21 with truncation, not 22 with round-up. Permanent passive
  sources add 75, for 96 across both views. The separate DEF capture also
  requires truncation: 26 from Shield plus 1 from the Hairpin (6 × 20%).
- Pierce Res Piercing: Oath 40 and Light Mastery 5 give 45 before an
  equipped UR Pierce Piercing Truststone perk. Adding the archived +10
  perk to the reconstruction gives 55. The screenshot does not identify
  which source was actually equipped.
- Luck: Basic 197 and Esper 73 already match. The reconstructed
  equipment/account column is 216 instead of 214; the four estimated
  Luck percentages total 40%. Applying those together and flooring would
  fit this capture, but does not establish the game's layer order.
- Critical Rate: Esper 3 matches. The reconstructed equipment/account
  column is 85 rather than 77. The known subtotal still depends on the
  precise equipped TMR and account state; no correction is inferred.

### Guild statue totals

The player's Unlocked Effects capture shows +10% Max HP, with Serpent Lv. 5
and Knight Stone Statue Lv. 5 (+7 ACC, +6 EVADE), matching the archive’s
`HUNT` effect record.
Their +5% HP bonuses add; they do not compete for a maximum. Workshop
now sums rates within the selected guild package before projecting them
from Basic, without changing saved statue levels. The same capture shows
Lion Lv. 8 (+8% ATK, +1% AGI, +6% DEX), whereas the shared reconstruction
had Lion Lv. 5. Guild rates are confirmed; the Basic basis and fractional
round-up are still projections, not independently isolated in the client.

### Elemental Master Ability HP

The client’s 17,036 HP capture for Sterne has 453 more HP than the calculator after the guild statue correction. The December 6 unit record links his resolved Master Ability to the +10% Max HP / +15 Light Attack effect restricted to Light units. Its owner qualifies. Apply the corresponding archive package to each qualifying owner, in a layer separate from elemental account mastery, guild statues, and Truststones. This capture does not establish how multiple allies' Master Abilities interact. The same saved build projects 17,041 HP (5 high, 0.029%).

### Esper board core stats

Black Dragon’s archived ATK nodes are valid purchases that previously appeared as modifiers but were omitted from final ATK. Apply the summed percentages once to Basic for supported core stats, as in the controlled Madeen MAG capture. ATK and other percentage projections are marked estimated until checked against an equivalent controlled in-game capture. Esper Affinity still scales raw Esper stats only.

### Standard sub-card raw ATK and AP

The December 6 `VisionCardSubStatus` table exports max ratios of 30% for the ATK/MAG classes and 50% for HP/TP/AP. An [original JP sub-slot test](https://ameblo.jp/a2-suz/entry-12710730929.html) independently reports the same max fractions. Belle's Holo sub card stays Standard and contributes floor(162 × 30%) = 48 ATK and 40 × 50% = 20 AP. This is separate from Black Dragon Esper stats and board nodes. With the matched Aim build, projected ATK moves from 1,799 to 1,847 versus 1,947 in game; AP moves from 286 to 306 versus 305. The remaining ATK gap is not attributed to the slot ratio.

### Unit Master Ability self and ally stacking

The earlier result counted only the owner's element-gated package. The player
confirmed Belle and Jayden, Rainbow Wanderer each receive both Fire packages.
In the December 6 records both give eligible Fire allies +10% HP and +15 Fire
Attack. Resolve each active member's highest Master Ability and apply the
archive's recipient condition to the inspected unit, including the owner.
Distinct eligible owners stack; hidden slots in three-unit modes and repeated
IDs do not add a bonus. Keep separately listed all-ally and element-ally grants (e.g. Gladiolus). Sum HP rates before estimating points from Basic HP.
Account elemental mastery stays independent.

The roster regression checks 369 archived unit records. 324 element-gated
packages match their owner, six have no element restriction, and 24 specify
an element different from the owner (follow the game record). Sixteen
self-target records store personal effects in the target list; include their
permanent, unlinked effects for the owner only. One archive record (FFIX
Zidane variant) has no Master Ability link. Linked or battle-conditional
effects remain excluded from permanent totals. The localized masteries
for Adelard, Dario and Tyytas identify their type-502 rows as Frostbite Res.

Belle's saved build with the corrected support: 17,588 → 18,046 HP against
17,996 in game, leaving +50 HP (+0.28%). Jayden contributes +458 in this
projection. Light Sterne does not receive either Fire package.

### Party TMR inventory rule

One copy of a TMR record can be equipped across active party slots. The
TMR picker excludes equipment held by another active unit. A manually
entered or legacy duplicate is kept visible for repair, but only its
first slot contributes the item, bestowed effects and Truststones.
Import and export reject duplicates. Inactive Quest reserve slots do
not take a TMR away from the active three-unit party.

Elsirelle's Quest capture shows 53 Basic AGI, 30 equipment and other AGI, 22 Esper AGI, and 14 Party Ability AGI (119 total). The builder previously excluded Delinquent Chocobo because the card's expanded job list omitted Nightblade. Explicit modern Vision Card job-group condition IDs now supplement that list for the recipient's main job only; other restrictions still apply. A single nearest-integer conversion of the combined 18% main and 7.5% sub rate gives the captured 14 at Basic 53, while preserving 14 at Basic 56 and 15 at Basic 59. The archive’s Lv. 10 Lion Stone Statue (2% AGI) adds 2 in this replay and reproduces the captured 119 total.

### Elemental resistance sources

Elemental Paladin records share the Paladin identity for equipment benefits; element variants are not distinct jobs for these benefits. This is scoped to the archive’s regular Paladin IDs and does not infer equivalence for other jobs, EX records, or Vision Card rules.

The Workshop benchmark uses the requested Sea Deity’s Sword +6 rule: eligible +10 All Elemental Res wins over a lower matching individual Truststone resistance perk rather than adding both. Independent stone raw stats and perks such as HP are unaffected. This is not a new general rule for combining all-element rings, armor, masteries, or other bonuses. The archived Alexandrite Ring uses a +3 effect at early awakening and a replacement +5 effect at the fifth awakening, including both craft +5 and +6. “All Elemental Res” is displayed separately from “All Elemental Attack” and individual elemental resistance.

Stats Details shows the total first, with counted and excluded item/Truststone sources available on request under each resistance. The Formation preview and Damage Calculator import consume the same resolved totals. Named and exported snapshots remain explicit copies; this is not a bidirectional sync of saved builds.
