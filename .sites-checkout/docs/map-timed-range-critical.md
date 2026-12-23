# Map Browser: timed Range and Critical modifiers

Archive fields 152, 157, 158 and 159 map to Range, Critical Damage, Critical Hit
Rate and Critical Evasion Rate. Apply only recognized timed flat rows with
ordinary recipients and supported application gates. Damage-linked target
penalties use the existing after-hit path; they cannot affect the triggering hit
or apply on a miss. Existing unsupported riders stay visible and do not count
as resolved.

- Aimed Fire: caster and affected allies gain Range +1 for 3 turns. A permitted
  skill extends by one panel; non-range-boostable skills retain the archive
  geometry, and height/visibility rules still apply.
- Critical Air: nearby allies receive the archived +20 Critical Damage for 3
  turns. The separate critical damage forecast uses current effects, saturating
  at the Workshop's existing assumed stat cap. Normal damage is unchanged.
- Devotion: the archived +15 Critical Hit Rate affects the Workshop forecast
  until it expires. The simulator still uses player-declared outcomes where
  its battle UI requires them; no new automatic critical or reaction roll.

Focused checks: `node scripts/check-map-range-critical-buffs.mjs` and
`node scripts/check-map-bulk-timing.mjs`. The full roster audit governs coverage
counts; this work does not establish live-game parity.
