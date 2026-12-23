# Archive recovery, timed morale and Formation View

Current AP/TP recovery uses the archive operation, not just the pool's type.
Flat recovery and percentage-of-maximum recovery are displayed separately from
Max AP/TP stats in ability details. The archive audit covers all direct morale
and recovery fields and resource payloads linked from threshold listeners, not
just Ramza.

Shout+ grants its area buffs to affected allies, including the caster when in
the area. It grants Bravery +20 for four turns. Each recipient gets its own
one-use listener for four turns. When damage leaves that recipient below 60% HP,
the payload restores 20 AP to their current pool and adds 30% CT. Neither value
goes into Formation's standing build totals. The linked command acts on the
listener's owner, not the original caster. Archive values and the exact
localized HP comparator are both retained.

Dancing Flower Blessing from Alaya the Alabaster grants affected allies,
including Alaya, +30 Area Attack Res. Ordinary Unit/Area Res buffs now use the
same strongest-per-direction rule in Formation as on the map. A +20 source
doesn't stack with her +30; it no longer causes the subtotal to disappear.
Other unexplained stacking combinations remain disclosed, not guessed.

Checked the 3,345-action roster and focused fixtures for a recipient taking
damage, reaching exactly 60%, paying HP instead, and taking another hit after
the grant was consumed. No game records changed.
