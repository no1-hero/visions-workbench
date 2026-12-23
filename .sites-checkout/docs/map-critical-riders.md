# Map Browser: critical-only attack riders

The archive's critical phase is distinct from its ordinary on-hit phase.
Recognized single-hit attack records now offer the same normal/critical damage
choice as standard attacks. Supported critical-only ailments get a separate
landing choice only after a critical hit. Selecting a normal hit never
installs that ailment, even if an old selection is passed in. Ordinary same-move
ailments keep their own timing. Timed stat reductions compiled from the
critical phase are applied after that critical damage, not to the hit itself.

Focused runtime fixtures cover Curse Strike, Sleep Buster, Delay Buster and
Binding Javelin. Binding Javelin's Healing Power reduction waits for a critical
hit while Immobilize is evaluated independently. Unrecognized critical
mechanics, auto-critical records and uncertain multi-hit critical timing stay
guarded.

Next distinct Curse cases: Slaughter's Curse-gated CT Up nullification and AGI
reduction; Compressed Magic Burst's debuff-count-dependent Curse chance,
wider-area damage-taken rule, and persistent element chain. Do not use the flat
unconditional chance for that second case.
