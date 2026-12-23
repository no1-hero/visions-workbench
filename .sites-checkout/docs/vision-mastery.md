# Vision Mastery in formations

Vision Mastery is an opt-in account assumption, not an effect granted by
equipping the card. Select its checkbox to assume all matching Holo masteries
are unlocked. Quest (28 cards), Arena (32), and Guild War (33) are evaluated
separately. The combined Arena / Guild War mode compares the two reports;
it never combines their effects.

The data is derived from the Dec 6 archive's VisionCard → VisionCardMastery
→ VisionCardLimitedCondition and Buff records, reading the max-level mastery
effect and exact mode. One entry per mastery effect is included even if the
card is not equipped. Untagged flat stats and resistance points enter the
known subtotal. Percentage, tag-specific, and combat effects are shown
separately rather than converted to an unverified client total. The mode
and checkbox are retained in copied links, saved formations, and exports.

Square Enix distinguishes mastery from equipped-card party abilities:
https://players.wotvffbe.com/4602/

Regression: `npm run build && node scripts/check-vision-mastery.mjs`.

## Party-wide Elder Awoken setting

Both party views place Elder Awoken beside Vision Mastery. It defaults on and
uses the card's Elder awakening item marker, excluding cards with a Holo
Mastery ID. Sub-card party and bestowed effects use the archive's Elder ratios
where mapped. Main-card Elder flat-stat increases are still unverified and
aren't inferred from those sub-card ratios.

Shared links use `elder-awoken=1` or `elder-awoken=0` for an explicit party-wide
choice; party JSON v1 carries the optional boolean `elderAwoken`. Older links
and files that only store per-slot `sub-rank` choices remain readable until the
global setting is changed.
