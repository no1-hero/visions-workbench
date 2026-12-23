# Target displacement in Map Browser

Draw-in moves a hit, surviving unit one panel toward the chosen **effect center**, including a diagonal step. A unit on the center stays there. Knockback moves away from the caster on the supported direct-hit path. The archive controls the displacement distance: one panel for ordinary records, two only when explicitly recorded. Classification requires the supported archive operation and matching English damage/effect wording. It does not infer movement from a skill name. This is separate from moving the caster.

Resolve the hit against the original target positions, then move surviving recipients. Preserve facing and apply the move's AP/TP/use exactly once. Fail atomically on occupied destinations, path conflicts, blocked panels, changes in height, and unknown survival/zero-damage interactions rather than guessing a collision order. A miss or KO does not relocate a unit in this lane. Other effects on these actions retain their own coverage flags.

Supported pull examples: Gravisphere, A2's YoRHa Annihilation Assault, and Mont's Leonis Will Never Fall! The user's direction rule is the basis for the Workshop model; these local behavior checks are not a game-server playtest. AoE knockback, compound caster movement, and conflicting archive/prose remain separate.

Tempest is a documented self-centered area push: its archive area and recipient filter determine the hit list; one, two, or three or more eligible enemies give 200%, 215%, or 230% damage potency on the current max-rank record. The pre-damage Area Attack Res reduction remains separate from landed displacement. The specific verified ramp does not change formula 51 on other commands.
