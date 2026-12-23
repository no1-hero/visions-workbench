# Map Browser: follow-up and reaction evidence

Follow-ups, KO-triggered extra commands, after-hit survival effects, and equipped or granted Reactions are different events. Dispatching every linked command immediately would change the order and target.

## First executable family to validate

[Square Enix's Noctis release notes](https://players.wotvffbe.com/1389/) explain **Power of Kings → Conjure Armiger** (Japanese name: 武器召喚). Paraphrased:

- The parent has to be an attack ability that actually deals damage. An evade or a zero-damage hit does not trigger the follow-up.
- The follow-up uses the original action's hit rate.
- The follow-up neither increases nor clears type or elemental chains.
- Unit Attack Res applies to the follow-up, including when the parent attack is AoE.
- The follow-up does not trigger extra effects gated on a critical hit. This is not a statement that the follow-up cannot itself deal critical damage.

The original English archive agrees on no chain interaction and independent, non-elemental MAG-based damage. Its linked command is a zero-AP, one-impact, non-elemental Magic-class hit with no weapon attack type, using MAG and weighted DEX/AGI/Luck. The upgraded link adds a pre-hit Unit Attack Res break; the base link does not have that effect. Do not inherit the parent attack's category, Attack Res, Unit/Area choice, AP cost, or modifier. Noctis's original release rules do not prove every later self-follow-up has identical exceptions.

## Separate archive families

- **Self follow-up:** 41 effect records contain type 512. Of these, 37 are calc 30 grants pointing to 34 distinct linked instant commands; four are calc 31 removals, not grants. Lightning's Ready to Pursue and the various Power of Kings records use the grant path. Familiar-looking upgrades often add a linked imperil, conditional count, or self effect.
- **Ally-triggered follow-up:** Nine effect records contain type 552: five calc 30 grants and four calc 31 removals. Ignis's Mark traverses a separate after-action link into this family: an ally, not Ignis, has to damage with an attack ability from within the recorded diamond around him; the linked attack belongs to Ignis and carries its own penetration and absorption. It cannot be implemented as a repeat of the triggering ally's attack.
- **Granted Reaction:** 29 type 523 grants point to 23 distinct Reaction commands. The linked actions use four distinct archive timings (4, 5, 6, 9); they are not replacements for an attacker's primary hit roll. 2P's Trace Counter Mode contains both a self follow-up and a distinct granted evade Reaction, so test them separately.
- **Equipped Reaction:** Fixed trigger prose, activation rate, and counters must be carried from the selected Reaction, not assumed from job name or from equipped gear. [Square Enix's Pissaro example](https://players.wotvffbe.com/2658/) confirms the evade Reaction is not guaranteed and is affected by Brave, Reaction Activation Rate Down and Reaction Block Rate. This does not establish the full rate formula or event ordering.

## Gates before release

1. Noctis: one normal hit, declared critical hit, miss and immune/zero-damage hit. Verify whether the inherited hit *rate* means a shared roll or a separate roll. Confirm independent follow-up crit behavior without adding another on-crit proc.
2. Compare parent single-target against AoE and multi-hit, including one missed target and one KO'd target. Verify which targets get the linked hit and whether it uses any preexisting chain damage bonus while leaving chain counters untouched.
3. Compare parent lethal hit, Courage, and Reraise; verify the follow-up's order against barrier charge consumption, timed debuffs, reactions, and after-hit healing. Check that the follow-up's own Damage Limit and resource behavior do not charge the parent twice.
4. Ignis: in-range and out-of-range ally attacks, ally enters and leaves after Mark, parent misses, one-use consumption, linked strike against more than one target, then verify which unit's stats and HP absorption are used.
5. 2P: parent hit and parent evade with the same build; verify activation rate, reaction range and height, and whether a counter can recursively trigger another follow-up or Reaction.

No execution change was made in this pass. Keep the current warning and preserve these as distinct runtime families rather than enabling effects from the presence of a linked ability alone.
