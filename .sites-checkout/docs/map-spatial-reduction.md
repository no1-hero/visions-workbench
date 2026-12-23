# Map Browser: distance-based and wider-area damage reduction

## Implemented subset

An active self-buff can grant separate Physical / Magic distance-based reductions from archive effects 364/365. The linked archive range must agree with the ability's English start/full-strength wording, and all sibling effects must also compile. For instance, Squall's Force Barrier provides two distance lanes with an archived 2–5 panel range and rate 10 at max skill level. It applies its other modeled resistances in the same action.

The damage forecast, critical forecast, and action execution use the same Calculator's `panelDamageReduction` and normal per-stage integer rounding. The current Calculator interpretation yields zero at 1 panel, then 10/20/30/40% at 2/3/4/5 panels, capped at 40% beyond 5. This is a Workshop forecast checked against archive bounds and shared Calculator math, not an independent live-game validation of the slope or rounding.

Map Browser only auto-infers distance for immediate single-panel, same-height, same-row/column hits, where movement and aim create no ambiguity. A kill, expiry, movement or undo uses the ordinary battle state; the effect is not frozen into a formation stat. Multi-target, splash/line, charged, elevation and diagonal impact origins are not extrapolated in this pass. Hits that would remove this layer and overlapping active effects of the same reduction lane remain unverified.

## Wider-area reduction held

A2's Barrier Deployment archive defines a separate 3-turn Physical/Magic wider-area effect (max-rank value 35 on actions 532/533), plus its physical barrier. Official Square Enix notes for the same wider-area effect family describe mitigation increasing as the **attack area** gets larger: https://players.wotvffbe.com/6079/. Neither that wording nor the archive fields establish the activation ramp, which panels count, optional center rules, target-count interaction, or rounding. A2 therefore remains blocked rather than applying an unconditional 35%, using distance from the caster, estimating the number of units hit, or running the barrier while silently dropping the secondary effect. The Calculator's manually entered wider-area number is a separate what-if input and not evidence for the live curve.
