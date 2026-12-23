# WBEL organizer and usability pass

## P0: let players complete the next action

- Start the local practice board in snake order by default; linear remains available. Follow the active seat or inspect any roster without changing pick order. Add team labels. Filter legal choices, reload a draft and restore queues/team names along with the ledger. Scope this to one browser.
- Keep eligible, banned and unconfirmed units in the main browse results. Preserve incoming legacy banned/review links; avoid presenting them as extra tiers. Banned artwork has a visible label, but selection and legality are unchanged.

## P1: make organizer decisions see the evidence

- Organizer chat asked for penetration and anti-penetration evidence without counting a Master Ability skill upgrade as another source. The first report exposes only kit-backed, nonzero standing or recognized opening lanes. It shows standing separately from the amount attached to each action, uses the Formation icons, and exports a selected unit's evidence without a made-up maximum. A conditional resistance/piercing effect is not an unconditional mitigation value.
- Organizer chat asked for mock teams. Provide two comparable three-unit starting lineups, changing one slot, and keep Formation legality checks. The supplied WDL Season 4 transcript illustrates why fit and role matter; its 220-point cap and league rules must not be imported to WBEL. Neither mock is an organizer tier decision.
- A draft capacity warning checks the pool against seat count and minimum tier supply, not the guarantee that every remaining pick order is feasible.

## P2: hold until scope is clear

- Shared authoritative multiplayer state, timed auto-picks, confirmed division/swap rules and standings penalties need an organizer-approved rule source and storage/authority design. Do not claim they are present.
- Explicit anti-penetration and conditional panels need semantic mapping and evidence. Do not repurpose ordinary resistance as anti-penetration.
- Tests: run the 100-case Worker/navigation, catalog, draft, legality, backup, report, and accessibility-structure grid with `node scripts/check-wbel-100.mjs /tmp/wbel-100-check-results.json`. Automated structure checks are not a manual handset walkthrough.
