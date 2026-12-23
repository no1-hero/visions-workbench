# WBEL team tools

The site reuses the existing unit catalogue and Formation Builder through the WBEL routes. The league mode fixes the battle size at three and does not apply imported Commander abilities. It uses the same archive-backed loadouts, party buffs, equipment, Esper and VC pickers, named formations and standard JSON. League-specific draft picks, flex history, and optional cost cap remain in local browser storage, outside shared links and exports. Normal formation drafts stay separate. The owner’s checker is private and advisory, not a submission tool. The isolated organizer report does not expose the draft or check lineup eligibility.

The tier and cost index is generated from the supplied WBEL Units List (2) workbook (December 9, 2026) and the restrictions from the rulebook summary Hero supplied. Work from exact archive record plus element, with explicit reviewed name translations. The duplicate Rain and Ildyra rows disagree and remain unconfirmed. The source entry named “Ignis (FFVII)” does not match the archived FFXV variant; no inference was made. Never apply an original’s league cost or restriction to a separate TEST record solely from its display name.

No match-cost cap was stated in the supplied summary. A player can enter a cap for a specific event. Live draft availability, standings, usage penalties, playoff swaps and any new organizer amendments are not adjudicated or synced by the site. Flex usage is local; reset it for playoffs.

Rebuild the index with `python scripts/build-wbel-ruleset.py "/absolute/path/to/approved/WBEL_Units_List.xlsx" > worker/wbel-roster.json`. Review all unmatched and conflicting lines before shipping. Run `npm run build && node scripts/check-wbel.mjs`.

## Draft room
`/wbel/draft` is a single-browser organizer/practice board, not a synchronized league. It validates active-seat picks against the WBEL sheet and core restrictions, points to the next seat, tracks each roster and recent picks, validates imported events before replacing anything, and transfers a complete seat core to the existing WBEL Formation with explicit in-page confirmation. The draft uses assigned seat order, with an optional snake practice format. Queues are local; only a deliberately confirmed pick advances the board. The organizer remains authoritative for contested picks, draft eligibility amendments, and liberated-unit redrafting.
