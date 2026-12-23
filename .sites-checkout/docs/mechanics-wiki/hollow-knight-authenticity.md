# Hollow Knight / Silksong — character authenticity audit

Comparison against the [authored Workshop kits](https://visions-workshop.compassionatebush5.chatgpt.site/hollow-knight/implementation), with official context when available and community documentation for detailed original mechanics. Findings are not live WotV tests or approved edits. Scope: these three kits, not the entirety of either game.

## Hornet
- [Silk Skills](https://hollowknight.wiki/w/Silk_Skill) compete with [Bind](https://hollowknight.wiki/w/Bind) for Silk. [Hunter Crest](https://hollowknight.wiki/w/Hunter_Crest) Focus is separate: build through hits, lose it on damage, and reward the Needle, not Thread Storm or Pale Nails. Prototype the shared resource through AP before introducing a meter.
- Replace the automatic Needle-bounce follow-up pattern with a deliberate [downward Needle strike and rebound](https://hollowknight.wiki/w/Needle); ensure the destination is legal. [Faydown Cloak](https://hollowknight.wiki/w/Faydown_Cloak) is a second jump, not inherently an AGI buff.
- Preserve distinguishable shapes: Sharpdart is a pass-through, Silkspear is a forward projectile, [Thread Storm](https://hollowknight.wiki/w/Thread_Storm) surrounds Hornet, [Pale Nails](https://hollowknight.wiki/w/Pale_Nails) converge after a delay, and [Rune Rage](https://hollowknight.wiki/w/Rune_Rage) places delayed runes with diminishing repeat damage. Keep total potency fixed when modeling more contacts.
- A quick parry/riposte is not Bind. [Threefold Melody](https://hollowknight.wiki/w/Threefold_Melody) is a progression song, not originally Courage or a party barrier. Mark those support implementations as WotV inventions if retained.

## Lace
- [Lace](https://hollowknight.wiki/w/Lace) is a spacing and counter fencer. The authored Riposte gives stats after a hit or evade but never hits back. A clear guard window and one retaliation against the triggering source better capture her. Keep evasion as Hornet's special emphasis.
- Keep Gilded Pin and Lunge. The Cradle’s Double Lunge/Balestra is a sequence with a rising slash and descending line. Moulinet marks a circle, then strikes that area. Neither is primarily a two-target picker or single-target Unit Res crush.
- Trade generic Haste, barrier or Reraise power for the signature rather than adding all of it. Keep [Lost Lace](https://hollowknight.wiki/w/Lost_Lace) distinct if adapting Void. Many encounter move names are community descriptions rather than canon names. [Team Cherry confirms a tool-deflect interaction](https://www.teamcherry.com.au/blog/silksong-patch-1), not a blanket immunity.

## The Knight
- [SOUL](https://hollowknight.wiki/w/Soul) is earned by striking living targets and fuels spells or interruptible [Focus](https://hollowknight.wiki/w/Focus). Our draft lacks that decision. [Dream Nail](https://hollowknight.wiki/w/Dream_Nail) is non-damaging and generates SOUL rather than stealing the victim’s AP or inflicting Poison/Sleep.
- [Abyss Shriek](https://hollowknight.wiki/w/Abyss_Shriek) has four damage bursts, not three or target-count scaling; keep total budget fixed. [Descending Dark](https://hollowknight.wiki/w/Descending_Dark) is a dive and two bursts with brief protection. [Shade Soul](https://hollowknight.wiki/w/Shade_Soul) is a piercing projectile, not a general-purpose dispel.
- [Nailmaster’s Glory](https://hollowknight.wiki/w/Nailmaster%27s_Glory) speeds Nail Art charge only. [Fury of the Fallen](https://hollowknight.wiki/w/Fury_of_the_Fallen) rewards Nail damage at exactly one Mask, not free spell power or a single 50% HP trigger. If WotV needs a workable threshold, label it as adaptation. Ally Reraise is a Workshop invention, not what [King’s Brand](https://hollowknight.wiki/w/King%27s_Brand) does.

## Test before tuning
Check that resource gain requires qualifying contact, that spells and healing share a finite cost, that repositions never land on an occupied/illegal tile, and that signature timing does not create an invulnerability or action-economy loop. Test a controlled resource scenario before assigning new damage numbers.
