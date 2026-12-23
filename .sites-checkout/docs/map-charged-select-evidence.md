# Charged independent target selection

The archive contains **19** ability records that both charge and have more than one independently selectable recipient. They all have zero splash radius. Some are before/after ability variants, not 19 unique English moves. The user confirmed that each selected recipient uses the Unit damage lane rather than the Area lane.

| Archive lock field | Enemy/any records | Ally records | Example contrast |
| --- | ---: | ---: | --- |
| 1 | 3 | 7 | Dual Punisher, Dual Despair, Toad x Toad; Double Recover |
| 2 | 8 | 1 | Twin Strike, Paradox II, Scion's Flare; Twin Healing |

The records include cast speed, attack range, height, and target count. They do not define publicly what the above numeric lock codes mean. Both codes occur for offensive and ally skills; target relation and the presence of a separate targeting field do not explain their difference. Do not label one “unit lock” and the other “panel lock” on this correlation alone.

A [firsthand 4Gamer preview of the original game](https://www.4gamer.net/games/442/G044276/20191112033/) describes ordinary magic: Unit aim follows the moving unit, whereas Panel aim is fixed. This supports the distinction for ordinary casts, not whether a charged independent move retains all selected units, separately drops invalid recipients, or rechecks range/height. The independent recipient rules also cannot be inferred from the ordinary area aim path.

## Fixtures to establish before advertising parity

Repeat for Twin Strike or Paradox II and a lock-1 example such as Dual Punisher or Double Recover:
- Select two units; have only one move to a different legal panel before release. Check both original identities and original panels.
- Have only one move beyond original range or onto excessive height. Check whether it follows, drops only that unit, or fizzles the whole cast.
- Have only one become KO before release. Check whether the other resolves, whether any new unit is substituted, and the spent use/AP/TP.
- If the UI offers both unit and panel targeting for the move, repeat the movement test once for each mode. Record if no such option appears.
- Reserve cost/use once for the whole command and check that the release does not spend it twice. Check independent Unit resistance for each successful damage result.

## Workshop support

When the original recipients are still eligible and on their selected panels at release, unit-follow and panel-lock agree. The shared cast queue can resolve that case: legal units are selected independently in range, costs are reserved once, each damaged unit uses Unit Attack Res, and support effects are applied per selected ally. If a recipient has moved or is no longer eligible, the Workshop shows an explicit cast hold with rewind available instead of guessing a drop, substitution or fizzle. This is an implemented common case, not proof of all charged retargeting behavior.
