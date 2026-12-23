# Map Browser: stat reductions after damage

A shared resolver uses the authored target effects with both application and check timing set to the after-hit lane. It applies deterministic reductions to ATK, MAG, DEX, Luck, Accuracy and Healing Power only when the action text supports the reduction. Percent-stat reductions use Basic stats; Accuracy and Healing Power use flat points. Effects apply on a landed hit to a target left standing and do not affect the triggering damage. Existing duration and stronger-effect precedence are preserved.

- Psaro's Falcon Slash: Accuracy −25 for three turns after a hit.
- Ibara's Malevolent Lightning: DEX/Luck −40% and Healing Power −70 for three turns in the reviewed after-hit rows. The other timing lane with AGI and Elemental Chain Res is not enabled by this pass.
- Other riders and triggers remain separately unsupported where applicable. Workshop tests validate compiled records and state changes, not current private-server parity.
