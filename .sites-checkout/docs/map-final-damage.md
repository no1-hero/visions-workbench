# Final damage modifiers

Private-server clarification (December 11, 2026): Dmg Down and Dmg Taken Up apply as separate steps after damage is calculated. Do not add Dmg Down to Damage Boost or subtract Dmg Taken Up from Damage Reduction. Apply each to the existing result using the calculator's per-step rounding; the normal damage limit still applies.

- Noel (LRFFXIII), Dual Assault: target gets 15% Physical and Magic Dmg Down for three turns, after the hit.
- Snow (LRFFXIII), Brutal Axe: target gets 20% Physical and Magic Dmg Taken Up for three turns, after the hit.
- Jayden, Rainbow Wanderer, Bushido: Flame Vein: the 20% Dmg Taken Up is pre-hit and affects the hit that applies it.
- Fryevia: the linked Magic Dmg Taken Up on her Limit Break applies only while Immobilize is active, with no independent timer.

Archive codes 536/537 and 565/566 are separate lanes for outgoing and incoming modifiers. Their record sets the target, timing and duration; the maximum-ranked field sets the number. Ordinary Dispel does not remove these debuffs; Debuff Cleanse removes timed copies. A pre-hit application and an already-active copy on the same lane do not add together.

This change covers ordinary physical and magical hits. It does not infer how two different magnitudes interact on mixed damage or repurpose untimed trigger rows as ordinary debuffs.
