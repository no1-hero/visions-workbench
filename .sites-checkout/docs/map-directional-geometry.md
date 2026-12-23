# Directional Map Browser geometry

The player's confirmed rule is that through-target and wide attacks affect every eligible unit in the affected footprint, not just the selected aim point.

Archive targeting keys are cross-checked against WotV-Calc's own public [grid renderer](https://wotv-calc.com/main.227b6e2742fbcab6.js) (module 3307, `formatRange`, `formatSquare`, `aoeSquare` and `aoeLine`). Its visual geometry, not its damage behavior, is the reference for:

- Range shape 10: a cardinal lane from the caster, with side offsets smaller than the recorded width and no larger than the length. Missing width or width 1 is one panel across. Wide lanes may be aimed using an empty centerline tile if that direction hits a legal unit.
- Area shape 2: a square around the aim point, including its corner cells.
- Area shape 3: a line perpendicular to the caster-to-aim direction. Width 2 adds rows forward, away from the caster, using the recorded radius. Diagonal aim is left unavailable for this shape because the archive/reference does not establish how to orient it there.
- Cardinal through-target: units on the line no longer count as projectile obstructions. Apply the effects to legal living units in range and height; never treat an adjacent off-axis unit as a target. Other through-target geometry, terrain cover interactions and displacement combinations require separate verification.

Each placement uses its recorded height limit. The existing minimum-range convention remains in force; none of the newly modeled shape-10 lanes or cardinal piercing records has a nonzero archived minimum. A legal shape is not a claim that all riders, reactions, or damage mitigation match live WOTV. Knockback, shapes not supported by independent evidence (including area shape 6), and diagonal projectile paths are outside this change.

## Additional cast-range patterns

The same public WotV-Calc grid defines three distinct casting patterns. These are not effect-area shape keys even when the numeric index matches.

- Range shape 2 (`formatSquareNoAOE`): a cross with one-panel side strips, bounded by the recorded radius. At range 1 it includes all eight adjacent panels. An ordinary move still hits only the selected unit; this pattern does not turn it into AoE.
- Range shape 13 (`formatV`): a forward fan with 1, 3, 5… panels along successive rows, excluding the exact diagonal boundary. A legal unit inside uniquely establishes the direction; an empty cardinal aim panel also works.
- Range shape 11 (`formatL`): two forward strips, one panel to each side of the centerline. The centerline is not hit. A first-row diagonal lies in two possible orientations, so Workshop asks for a cardinal direction rather than picking one arbitrarily. A legal unit farther down one strip can directly establish direction. These directional attacks use Area in the Map Browser (the Damage Calculator's independent classifications were not changed here).

The renderer does not settle target code 1's affected allegiance, so caster-centered attacks using that code still fail closed. Existing target 11/12 recipient rules and per-panel heights apply once a footprint is known. Unknown height outside these documented patterns, displaced casters and compound actions still keep their original guards.

## Through-target moves with diamond cast range

The same cardinal ray now works when the archived selectable range is a diamond, not just a cross. A cardinal aim still chooses one direction; every living in-range unit on its legal panels takes the action, subject to its archived allegiance filter. Minimum cast distance, height, the command's own Unit/Area classification and one use/AP payment are preserved. An off-axis target does not silently define a different ray. Unverified diagonal projection, non-line piercing, forced displacement and shape 14 are still separate cases.

## Directional T: Crimson Cuts

The [Japanese Crimson Cuts targeting diagram](https://img.altema.jp/ffbewotv/hani/icon/81.jpg) shows one tile at forward distances 1 and 2, then three across distance 3. Apply the rotated five-tile footprint for the matching archive range shape, range 3 and width 2. Use the archived height limit of one relative to the caster. The archive allows targets rather than enemies only; the same selected direction can hit allies or enemies on legal tiles. The Workshop treats the hit as Area and pays 30 AP and one use per cast. The fixture covers all four directions, off-footprint rejection, height, empty-panel direction selection and shared cost. Not yet compared against a private-server cast.

## Caster-centered attacks that say “targets”

A self-selection flag can set the center of an attack without making the caster a recipient. For the verified instant caster-centered shapes (plus, diamond, square and X), the archive's both-sides target code and “targets within area around self” schedule damage against legal allies and enemies, excluding the caster, within the stated height. Explicit enemy-only moves stay enemy-only. Nightveil verifies targeting and damage; this does not implement any unrelated ailment or conditional rider. Float-gated attacks and records without matching targeting language are not enabled by this rule.
