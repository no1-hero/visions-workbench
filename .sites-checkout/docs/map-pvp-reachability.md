# PvP reachability gate for parity questions

Before posting an interaction question, test whether its exact premise is reachable in the intended PvP ruleset.

1. Name the input mode, eligible unit/build, exact commands or source records, recipients, and timing. Test that the actions can coexist in one loadout (especially subjob slots, replacements, mode gates, or target restrictions).
2. Prove the state separately from the grants: check duration, expiry, overwrite or exclusivity, damage-type match, and relevant party or target rules. An archive showing both grants does not prove both can be active. No witness in a narrow search is not a proof of impossibility.
3. Classify the interaction: reachable with a witness, ruled out by a confirmed rule, or still unverified. Do not build or ask about a ruled-out premise. Rewrite a useful residual question around the actual reachable event, and only ask it after research. Track standard PvP separately from tournament-specific legality.
4. Retain evidence and a minimal reproducible witness. Do not infer a conditional trigger from a hand-edited status overlay.

## First regression: Spikes and barriers

Run `node scripts/audit-map-pvp-reachability.mjs`. Its conservative scope is playable archive records and two direct self-grants available in the same main-job/limit-break build, with overlapping damage scope. It finds Arngrim, Garrousa, Hyoh, Lunacestus Kitone and Veritas of the Light. Arngrim's exact main-job witness is Don't You Go Down Easy (physical Spikes, four charges) and No Need to Hold Back, Right!? (physical barrier, four turns). For example, equipping no optional secondary job proves the casts are not a subjob conflict. This audit does not use custom league eligibility, equipment, allied buffs, or after-revival grants to infer a witness.

Hero's latest private-server ruling: Spikes and ordinary barriers can coexist. Both grant orders are valid. The archive alone doesn't establish shared same-hit order, the return basis under overlapping mitigation, or dual charge consumption. The action simulator holds the same-hit overlap without charging either layer. If only one source matches the hit, the nonmatching typed barrier is left untouched.
