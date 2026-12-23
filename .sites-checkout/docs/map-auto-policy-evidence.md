# Map Browser Auto: archive trace and proven rules

## Sources

- December 8 archive: `tables/Unit.json` supplies `ai`, `buff_pri`, and `debuff_pri` per unit; `tables/BuffPri.json` resolves 14 named priority groups to raw effect-ID arrays. The generated roster map resolves 368 of 369 units to 214 unique AI IDs. The roster's Trance Zidane ID does not match a row in this archive; no fallback profile is assumed.
- Sylvie: `UN_LW_P_SLVE` → `AI_PLAYER_LW_SLVE`; both `BUFFPRI_HEALER` and `DEBUFFPRI_HEALER` reference `[23,22,24]`. This shows MAG/DEF/SPR entries in both lists; these are not the action ordering or movement implementation.
- Hero's server rules: Charm uses normal Auto including useful non-attack moves. It retains the acting unit's profile. A zero-damage hostile move can be a fallback when no damaging option can connect. Sylvie is a healer anchor; do not extrapolate her post-buff movement behavior to the other healer profiles.
- Square Enix's public [status descriptions](https://players.wotvffbe.com/6425/) corroborate that Charm removes manual control and makes a unit attack its former allies. The [AI update](https://players.wotvffbe.com/1235/) lowers targeting priority for a charmed unit. It does not supply numerical priority, selection thresholds, or movement weights.

## Executable groundwork

Map Browser can evaluate profile-aware candidates without editing unit team membership. Original membership still drives auras, victory and gauge ownership. The temporary command perspective targets former allies as enemies and accepts beneficial heals and buffs on the opposing team. A calculated no-op heal is not useful. Resolution reuses existing cost, range, status, and damage handlers. A non-damaging hostile effect is omitted while a damaging option exists.

This is the planner kernel, not an enabled full Auto turn. It returns evaluated legal candidates and an explanation when rankings or outcomes are unknown. The public turn controller, movement planning and risky/charged/complex choices still need rules; Charm, Confusion and Berserk coverage remain partial.

## Needs confirmation

Find the table or engine records resolving `AI_PLAYER_*` IDs. Specifically recover profile thresholds for healing vs KO, movement before/after useful support, and tie-breaking among attacks. Preserve Sylvie's anchor behavior without assuming every healer has it. Reuse the same profile table for normal and Charm Auto.
