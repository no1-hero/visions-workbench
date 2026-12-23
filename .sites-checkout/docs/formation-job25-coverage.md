# Formation: recommended stats from Job Lv. 25

Each player Formation member gets the highest recorded direct HP-damage Job Lv. 25 action available to its chosen command set. This is a max-rank base-modifier comparison, not a prediction of AI choices, DPS, rotation, conditional final modifiers, chains or tactical value. Support-only and incompatible ties do not invent an offensive recommendation; Unit/Area Res and AGI remain visible.

Offensive checks use the skill's exact scaling stat, attack type, element, physical/magical formula and target size. A check is covered only if a selected Main/Sub Vision Card provides a positive, eligible effect that counts for that recipient and mode. Main, Sub, and wearer effects keep their provenance and scaling. Equipment, Espers, Truststones, Holo, raw VC stats, timed procs and bench cards do not get credit. Man Eater checks the human tag and the correct physical/magic lane.

Verified fixtures:

- Hyoh's Unknown Traitor: Titan (Main) provides +25 physical Man Eater; Ifrit (Sub) provides +30% ATK for Winter Ramada. Raw greatsword ATK is not card coverage.
- Summer Kitone's Broken Swords, Shattered Staves: Mad Flames of Gun and Axe provides +12 Area Attack Res in Arena only, not Guild War or to an ineligible teammate.
- Velric's Midnight Wall is a non-damaging J25; it does not create a fake offensive recommendation.
- Ibara's Lightning Shroud receives Magic Man Eater from Blossoms in the Dark; physical Winter Ramada does not. Lion Castle Reborn's unrelated species does not count.

Run `npm run build && node scripts/check-formation-job25.mjs`.
