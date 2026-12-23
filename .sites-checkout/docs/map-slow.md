# Slow from a map attack

Square Enix describes Slow as reducing the target's rate of CT gain ([official status descriptions](https://players.wotvffbe.com/6425/)). At max rank the supported archive rows have on-hit timing, a single unconditional Slow grant and a maximum potency field of 50. This matches the existing Workshop Slow model (half CT gain), rather than subtracting CT immediately or changing AGI. Lower-rank scaling is not modeled here.

The Map Browser shares the existing hit/status outcome picker and applies a timer to the living target, only if Slow lands. A miss, immunity or a declared resist never adds the status. It does not apply on a KO or survival proc in this lane. The countdown expires through the same own-turn status handling as other ails. Applying to a charging target, applying over Haste, or refreshing existing Slow remains gated. Critical-only, multi-hit, compound and other distinctly timed cases are not enabled by this change.

`node scripts/check-map-slow.mjs` verifies Paine's Delay Attack through the formation endpoint, attack resolver and battle clock. This is a Workshop check, not a private-server playtest.
