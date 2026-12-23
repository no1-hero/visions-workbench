# Neutral Max HP damage and AP drain

The archive separates a move's scaling stat from both attack type and Physical/Magic category. For this pass only records matching the neutral structure, text, and noncritical flags are eligible.

- **Drain Force:** the max-rank modifier is 37% of the caster's current Max HP (not remaining HP), plus applicable unconditional killer modifiers. No ATK, MAG, Bravery, Faith, attack-type/elemental damage channels or DEF/SPR. Unit Attack Res, broad barriers, and the unit-to-unit elemental matchup still apply. Healing uses resolved capped damage. Supported after-hit negative ATK/MAG effects use Basic ATK/MAG and the archived duration, independently of the current damage. Active chain interactions, other unresolved riders, and future changes to game mechanics are not inferred.
- **Seize AP / AP Drain:** the supported 25% max-rank records resolve against the caster's Max AP. The loss is bounded by the target's current AP; the caster's gain depends on the calculated value and their AP cap, not the amount lost by the target. One cost and use, no HP damage or chain changes. AP Pilfer has an unrelated ATK formula and remains separate; TP equivalents are not treated as copies before confirming how they interact with an exhausted target.

Evidence: [Square Enix's Drain Force description](https://players.wotvffbe.com/2688/) confirms Max HP damage, drain and ATK/MAG reduction. [Original JP Drain Force observations](https://www.reddit.com/r/wotv_ffbe/comments/ggwhj1/a_brief_look_at_drain_force_as_a_tank_buster/) and [reported Drain Force and Seize AP battle tests](https://www.reddit.com/r/wotv_ffbe/comments/huwmex/some_additional_insights_on_drain_force_power_of/) support the numerical branches and mitigation distinctions used here. Workshop checks are not current private-server playtests.

## Max TP drain

The verified instant Max TP profile (Duskblade, Osmose Force and Osmose Field) uses its recorded multiplier on caster Max TP. Unit Attack Res and critical damage apply. Barriers neither reduce the result nor spend a charge. The target only loses available TP; the caster recovers from the calculated amount even when the target started at zero, capped by the caster's Max TP. This does not inflict HP damage or alter chains. Charged MAG-based Osmose stays separate.
