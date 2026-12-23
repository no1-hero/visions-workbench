# Verified support abilities in Map Turn Simulator
The allowlist in `formation-damage-source.js` is a classification, not a balance overlay. It uses December 6 Skill/Buff table records and their localized descriptions for a short list of whole, instant TP commands. The action export rechecks the effect source at runtime and reads max-rank values. Only plain fixed-percentage Max HP restoration is enabled. Delayed casts, percent-stat buffs, linked effects, heals that also remove debuffs, summons, and unverified overwrites stay unavailable. Equipment actions are not introduced by this change.

Support obeys the archived ally range, area and height. Self-only actions cannot choose a different target. Caster-centered area abilities target the caster's tile and affect eligible nearby allies. Manually aim Slime's Hustle Dance at an eligible unit (no empty-panel targeting is asserted). The existing sandbox TP-to-AP baseline is unchanged.

### Turn commands and camera

The command dock stays visible throughout the active unit’s turn. Move and act in either order, or use Wait to finish without taking the remaining step. A charged ability queues immediately and still permits movement in that turn. CT costs are unchanged for move plus action (100), either one (80), or neither (60). Zoom in and Zoom out adjust only the battlefield framing; the eye resets framing and rotation.

The same terrain offers angled and top-down cameras without changing placement or targeting coordinates. With the battlefield focused, plus, right/up, D/W turn clockwise; minus, left/down, A/S turn counter-clockwise. Camera settings carry over from setup into battle. Movement, action, and cast resolution use one confirmation row immediately below the battlefield. The action review replaces the movement review while targeting; cancelling it returns to the uncommitted move. The action report stays in the battlefield frame. Selecting a destination previews actions from that panel; confirming a move and action together records two independently reversible steps. Direct damage archive target type 12 allows either team, while type 11 is enemy-only. Protect and Shell queue with their recorded cast speed and reduce the matching damage type while active.

### Survival and conditional Area Res

Supported single-hit lethal attacks apply pre-hit Courage/Reraise removal before resolving survival. Courage consumes its grant and leaves 1 HP. The modeled Curse of the Serpent Reraise grant revives at 20% Max HP and can trigger once per battle. Its independent three-turn +40 Area Res applies at HP ≥70%; a weaker ordinary buff can still apply below that threshold. Overlapping Courage/Reraise, lethal multi-hit or after-damage removal ordering, and other revival resets remain unverified. The archive-team regression uses a disposable Sakura / Slime / Dark Fina board with an opposing Sakura.

### Targeting and invocations
Target selection stays inside the battlefield. The combatant cards report current HP, TP,
AP and CT and open their stats on demand. The preview shows one aim target and any other
affected units the engine resolves. Cancel drops the action preview without committing a
planned move; Confirm or Begin cast commits the modeled action. This does not add
multi-select or empty-tile targeting to moves whose mechanics are not yet modeled.

The Esper command uses the archived small in-battle portrait, assigned by exact Esper ID
for all 81 records. The catalog retains its larger portrait. Regenerate the battle artwork
with `python scripts/build-esper-battle-art.py <path-to-wotv-art.zip>`.

### Verified status and timed attack-buff additions

Demon’s Kiss uses its archived three-panel diamond range, height 2, and either-side targets
other than the caster. It forecasts Paralysis and Petrify separately with the shared
Faith/resistance formula, without assuming which can land together or what turn logic
follows. For example, at 97+97 Faith and zero resistance it shows 48% and 19%
respectively, not a combined chance. It does not consume TP or apply either status.
Attack status readouts are conditional on connecting and do not imply status execution.

Extreme Nova’s archived three-turn self Slash and Area penetration is reflected before
damage and remains on Hyoh after a connecting attack. It does not double-stack with
another active grant in the same lane. Complete-miss application and unrelated riders such as Extreme Nova’s barrier are
not modeled. Neural Hacking can now deal its Lightning damage without an attack
type and grant a physical barrier after a hit; AP Auto-Restore is not modeled.

Self-only/caster-centered abilities select the caster before confirmation. Ally/Enemy
in targeting is relative to the unit acting. Event Log can copy the current playtest’s
chronological log, including notices about omitted effects. This is not a replay export.

### Local JSON replays
Event Log → Export replay JSON captures recorded sandbox steps, positions and vitals,
not the original formation import or any account identifiers. Open replay in Map Browser
to rotate the same terrain or scrub through steps; the file stays in that browser. A replay
records the outcome selected in that playtest and is not a claim of full game parity or
a recipe for resolving additional actions. Unknown effects remain identified by the log.

Global Workshop search recognizes exact archive job names and explicit subjob queries
such as `subjob: Dragoon`; an explicit ability-name query still finds ability entries.

### Battle studies and queued casts
In **Battle study**, bookmark the current position or a point in Battle History. Try a line,
save a name and optional note, and retry to compare another line from the same state.
Comparisons show tick, HP/AP/TP/CT, positions, effect changes and logs. Saved lines can be
resumed without altering their recorded result. Studies retain one bookmark and up to
four lines in the same browser tab for the same map, placements, and loaded builds.
The explicitly display-only sandbox replay JSON does not execute imported state.
The dashed queued-cast footprint uses the current geometry and unit positions, so it
may change before the cast resolves. It is not an AI or threat-range prediction.

### Slime’s equipped move set
- Narrow archive line attacks such as **Scorch +1** use the chosen cardinal direction from the caster, the full range, and the recorded height cap. Units off-axis or behind the caster are not hit. Enemy and allied targets follow the recorded targeting rule.
- **Emergency Meditation** arms 40% Max HP recovery for one surviving damaging hit that leaves Slime below 50%. It does not revive a KO.
- **Zing** reserves 34 TP and a use when it queues, then allows a player-chosen success or failure at the four-tick release. The estimate uses the archived 50 base rate and the two known Faith values; success restores 30% Max HP. Corpse expiry and exact CT/status at revival are not yet modeled; the sandbox starts the revived unit at 0 CT without active buffs.
- **Triple Reaper** resolves damage, barrier and Reraise removal before damage, temporary +40 SPR penetration, 50% drain, and +20 CT per enemy KO (up to two). The sandbox caps the drain basis at HP actually removed and does not claim exact overkill or rounding. Zap still forecasts but does not apply persistent Paralysis.


### Independently selected attacks (4.72)
For instant attacks whose archive count agrees with the targeting text, choose up
to the limit using portraits or the map. Each selected unit uses its own forecast;
unselected units are not splashed, and confirming spends one use and one AP cost.
The equipped records for Edward’s **Adamantine Pillar Transmutation**, Paine’s
**Dual Steel**, and Kadaj’s **Dual Calamity** use the same targeting rule as
**Christmas Triple Strike**. Charged selection, knockback, and line variants still
require separate verification; unmodeled secondary effects remain flagged.

The roster audit (default subjob fixtures, not live-game playtests) moved from
1,015 to 939 always-blocked actions, with 1,290 partially modeled. It passed 3,492
existing execution-style cases and 82 separate multi-selection cases. The integration
test selects distinct targets in the served Workshop UI and checks AP and range.


### Party barrier recipients (4.73)
For archive-backed fixed-hit support barriers, apply the barrier to the recorded
recipient rather than copying it to everyone receiving the buff. **Boko’s
Protection** gives its Area Attack Res buff to the affected group and its 70%
physical barrier to Bartz alone. **Royal Guard’s Protection** gives affected allies
a 35% magical barrier for three hits. **Invincible Shield II** shields its selected
ally. An unknown active-barrier replacement rejects the action without spending TP.
Do not infer Aerith’s Protective Familiar area shape or unverified AP recovery.

Rerunning the same coverage script on both releases: 939 → 937 blocked, 1,608 →
1,602 partial, and 9 → 17 executable support commands with fixed barriers. The
revised audit now counts incomplete support plans in the partial total, so compare
against the recounted baseline. All 3,494 execution cases and 82 multi-target tests
passed. These are Workshop checks, not live-game verification.

### Manual critical outcomes (4.75)
The in-map forecast shows normal and critical damage separately for supported
single-hit attacks. Critical Hit can be declared per target, including at the release
of a queued cast; Guaranteed Hit defaults to a normal hit unless selected otherwise.
The same standing, capped Critical Damage total and damage function feed the
Damage Calculator and Map Browser, without adding the base critical bonus twice.

The +100 total cap remains a Workshop assumption. This is a manual outcome, not a
critical-rate simulator. Per-hit critical mixes on multihit actions, forced critical
behavior, crit-triggered riders, temporarily changed Critical Damage, and AP bonuses
from a critical hit are not modeled. Ordinary hits remain available as before.
