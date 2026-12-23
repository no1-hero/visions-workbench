# Map Browser action library

The action library is split into payment, targeting, casting, before-damage,
impact, after-hit, after-action, and linked-sequence phases. Entries are keyed
by exact resolved ability, with distinct runtime variants retained rather than
merged by English name. The grouped entry drives the existing runtime handlers
for pre-damage effects, support steps, on-hit ailments, and linked after-hit
effects. No game records or numerical formulas are altered by grouping.

Start with missing effects. Slaughter installs the archived All Element Res
reduction before damage. When the action applies its own Curse, it links AGI
Down and explicit CT Up prevention to that status. The link falls away when
Curse clears or expires; it does not stop the natural CT clock. The same
compiler handles matching linked archive definitions, not just Sephiroth's
move. The linked-attack compiler preserves otherwise supported siblings when an
unknown rider remains; unsupported action legality still blocks payment.

The full-roster machine-readable library is `map-compiled-action-library.json.gz`.
Rebuild it from the actual Formation → Map inputs with:
```sh
npm run build
node scripts/audit-map-action-coverage.mjs --components --action-library docs/map-compiled-action-library.json.gz /tmp/workshop-actions.json
node scripts/check-map-compiled-action-library.mjs
```
Missing effects are grouped by phase and appear before completed actions.
A known phase or passing scenario is not proof for missing riders. Actor and
target stats, currently equipped actions, status stacks, and turn context
remain dynamic inputs; do not replace them with a roster fixture export.

The hit phase applies linked retryable ailment outcomes with the archive's
target debuff-count curve, then separately retains the affected Type or Element
Chain when the archive says it survives a target turn. The retention marker
expires on the target's clock and never prevents a mismatched new attack from
breaking a chain. Before-damage direct Physical/Magic Damage Boost is granted
to the caster using the same timer and combat stat as other direct boosts.

To regenerate `worker/map-debuff-count-links.json`, select type 78, formula 40,
destination 8 strength exceptions from Skill, then map each exception ID to
its one SkillExc targetBuff child. Do not map a sibling effect by its order in
the parent ability. Compressed Magic Burst still lacks the distinct pre-hit
Magic Damage Taken Up for Wider Attack Area rider and is not complete.

Ordinary Regen is a timed HP effect, not part of the cast's immediate heal.
Chakra's archival type 81 / calc 11 row and the
[Veritas of the Earth skill page](https://wotv-calc.com/units/veritas-of-the-earth)
identify 10% Max HP and three End turns. The recipient's turn-end step clamps
the gain to missing HP and observes Curse. Reapplication uses one Regen
status. The same handler does not promote condition-gated Regen, aura grants
or unknown companion effects to complete. Added tests use Chakra, Fina's
charged Regen, and Healing Ward as input to the Map Browser resolver.

Private-server confirmation: a newly applied Regen replaces Poison, and a
successfully applied Poison replaces Regen. There is no concurrent tick. A
missed or resisted Poison does not touch Regen. The shared status mutation
runs when the effect applies, including charged and grouped actions.

The direct survival compiler uses the archive's affected-target or caster
recipient and preserves timed versus untimed grants. Focused battle
examples: Hidden Art: Shishi grants its four-turn Courage only to another
ally; We Have to Survive! gives only Joker (TEST) his three-turn Reraise.
Neither example is marked complete while another rider is still missing.
Rhythmic Fake uses its archived −30 SPR for its own hit only and does not
leave a lasting target stat change on a hit or a miss.

Direct Guaranteed Hit nullification now expires on the recipient's own
turns and restores the normal attack accuracy roll. It does not change the
TP action or channeling accuracy rules. An eligible ordinary Dispel before
damage removes the timed protection before the accuracy check. For the
one-use after-hit heal, the linked archive value and the source threshold
must agree; exact-threshold behavior follows the source's inclusive or
strict wording. Soul Regram exercises both mechanics and keeps Courage on
the selected ally. The staged coverage audit is 309 blocked / 1,148 partial
with 4,651 successful smoke executions; this is not an in-game parity claim.

### Lancer: through-target AP damage

Manastrike is the archived 20 AP straight, level Pierce ray with a 12% max-rank
modifier, caster element, and 40/20/20 weighted physical formula. It uses the
existing AP-impact lane: independently hit-test each eligible recipient, reduce
AP using the attack's own mitigation profile, spend no HP or barrier charge,
and do not extend chains or return AP to the caster. The cast pays its cost and
one use once, even if every target misses. Occupied panels do not stop the ray;
an obstructed or off-height intervening panel does. The archive's cross aim
shape is not silently widened to a diagonal. This applies to all loadouts with
the matching record.

Aileen (TEST)'s Limit Gather indicates an AP destination despite its normal
HP-damage description and lacks the straight-line flag. Subsidence combines
pierce with a separate effect area. Neither is inferred to be Manastrike.

### Timed AP Consumption Down

Archive type 316 / calc 1 with a positive rate is a cost reduction, not
AP recovery: the regular timed status reduces the cost displayed, checked
for affordability, and paid. A delayed action pays when queued, so a buff
expiring before release cannot change the receipt. AP damage and absorption
also use the actual post-payment AP balance. This does not alter starting
AP, maximum AP, TP costs, or acquired AP.

The [live-player Oborozuki comparison](https://tousekimonto.hatenablog.com/entry/2021/08/20/144144)
observes 20 AP spent with 20% reduction for the archived 24-AP move. The
observed 24 → 20 matches flooring the discount, not the final 19.2 cost.
The tested scope is positive-duration standalone reductions and explicit
post-action caster grants. Permanent and conditional stacking, negative
(raised-cost) rows, and critical-triggered riders are not inferred from it.

### Status-gated AP Consumption Down

The existing SkillExc index identifies the required status and its child
effect records. For the positive type-316 AP reduction, the compiler follows
the parent action's caster/self reference, then applies the linked effect
after that action grants its own status. A separate Courage grant does not
activate an old or missing discount. The shared status lifecycle removes
the linked row when the status is consumed, cleared, or expires. The
existing ordinary AP payment rule reads the status at selection and payment.

The current pass includes only exact indexed single-status gates and leaves
negative AP rates, unspecified or compound gates, and unsupported siblings
such as Reaction Block visibly incomplete. On attack commands, caster
links use the post-action plan; target links still use the affected-unit
hit path.

A landing action can declare `impact.sharedCtRoll` alongside its ordinary CT
grant. Aetherial Manipulation validates and relocates to the selected empty
panel, then builds the ally footprint around that panel. One explicit
outcome governs the whole footprint. A landed roll dispatches the existing
CT Up effect to its recipients, each with their own CT Up prevention check.
The no-proc branch still moves the caster and pays once. Practice scripts
retain and validate the single area outcome; per-target outcome inputs do not
replace it. An entirely protected footprint needs no roll choice.

A gated caster-and-other-ally Sequence can compile a restricted timed
`grant-hp-absorb` child. Drain Decoration grants 30% Absorb HP through the
recipient’s next end turn, alongside the penetration stats. A primary
HP-damaging move uses the greater of its own absorption and the current
bestowed rate. Recovery still uses the existing post-Dmg-Limit damage basis,
checks Curse, and is capped at missing HP. A separate follow-up does not
inherit this grant from the primary command.

## December 18: local archive and Auto pass

Wind Tifa on Ancient Ruins X (Friend Match) is the verified priority case.
With Heart-Shaped Hairpin and Unparalleled Strength both eligible, the
confirmed party-before-self rule selects Wake-Up Impact when it improves an
ally. Disabling it for Auto leaves Unparalleled Strength. Practice Auto stays
on its current tile, keeps the existing guaranteed-attack policy, and uses
the verified buff choice as a fallback. The native AI graph is not a claim
about movement, mixed attack/support ranking, or same-priority tie breakers.

The native Type 503 self-buff points to Normal Attack and Omnistrike
replacements. The paired records differ only in damage power: the temporary
changes are +61 and +40 modifier points, respectively, for three turns.
The compiler requires identical targeting, costs, hooks and normalized effect
references. Alaya’s Princess’s Resolve is a negative control: the Paralyzing
Strike replacement also changes its linked ailment packet, so it stays partial.

Blade Knight’s Protection now applies its independently verified 50% caster
HP Absorption for four turns without giving absorption to the allies receiving
the party defense buff. Recovery, Curse prevention, and the active-absorption
overlap hold were exercised; overlap is still partial.

Run the served regression against local :4200 with:
node scripts/check-map-tifa-auto-priority.cjs
No game data, live release, or recurring schedule was changed.
