# Draft League reference for WBEL

**Source:** [Draft League public landing and draft demo](https://draftleague.net/), Firecrawl live extraction on December 11, 2026 (HTTP 200; branding, rendered HTML, links, images and screenshot requested). The public page verifies the workflow described below, not the site's private implementation. A screenshot link was returned, but the image download timed out; visual evidence below is extracted branding and rendered structure, not a pixel comparison.

## Extracted design system

| Role | Extracted source value |
| --- | --- |
| Page background | #121723 |
| Supporting panel / secondary control | #242D43 |
| Primary action, accent and links | #5DD6B7 |
| Main text / primary-button text | #FFFFFF / #020305 |
| Secondary-button border | #38776D |
| Type | Space Grotesk headings, Roboto body; sampled 54.4 px hero / 20 px section heading / 14 px body |
| Rhythm / controls | 4 px base unit and 4 px button corners; primary uses subtle Material elevation; secondary is bordered |
| Client evidence | Rendered markup uses Material UI names. Private services, schemas, storage and sync technology were not inspected. |

The public demo starts with current round, next participant and timer, then shows team rows of numbered committed and future slots. The season story separates draft, match preparation, results/standings and playoffs; configuration separates source tier list, pick order and commissioner approval from the board. The reference has its own team logos and Pokémon sprites; they are not used in WBEL. [Reference social preview](https://draftleague.net/og-image.png).

## Adaptation and implementation

- Versioned WBEL pool comes from the existing supplied league sheet and canonical unit records. Keep tournament cost separate from game cost; don't infer a cap, an eligibility decision, or official pick order. The organizer determines seating.
- Use a pick ledger and derive the current seat, round, rosters, availability and recent history from it. The same validator gates direct picks, manual queued picks and backup replay; illegality has an explicit reason. Undo rewinds one event instead of editing derived state.
- Reuse the Workshop Formation Builder for confirmed cores. Backups and queues stay local; transfers require explicit UI action. No Discord, Pokémon assets, remote auto-pick, multi-user persistence, or claims about current official results.
- Keep Workshop colors and type; borrow the mint active-turn cue, operational layout, obvious queue and compact count bars. Narrow screens move the team panel before the pool.
- If a synchronized implementation is ever approved, make the hosted controller authoritative for shared picks: revision-checked writes with participant/commissioner authorization, idempotency keys, an append-only event history and reconnect/replay. Configure timers and redraft eligibility from confirmed rules then. These features are not implemented by the local board.

## Workshop data views

Use the operational pattern, not the source domain or its data: show useful counts at the point of a choice, event history in order, and separate unknown from ineligible. The first views summarize filtered Character entries by primary element, Equipment by category or bestowed-effect matches, Vision Cards by matching rarity or actual team recipients, and WBEL by team tier counts and recent pick history. Scope and exact counts stay visible. Catalog distributions are archive counts, not pick rates or power scores.

The existing historical Guild War Evidence trend also displays appearances per 100 teams with missing periods left as gaps, retaining its exact table and cohort filters.
