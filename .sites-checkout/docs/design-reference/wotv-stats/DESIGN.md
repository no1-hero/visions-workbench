# WotV Stats — Design reference

Independent Firecrawl extraction, 2026-12-10. The public `/DESIGN.md` path returns the site's HTML app, not a published Markdown document. This is a reference for adapting useful patterns to Visions Workshop, not an original file from WotV Stats.

## What WotV Stats does well

- **Meta explorer:** Keep dates, guild-rank limits, unit-rank limits and element filters near the results. Lead with Attack and Defense trends, then show daily unit tables. Count and percent are readable together with the portrait and unit name.
- **Time series:** Label colorful trajectories with unit portraits and use map thumbnails along the date axis. Thin dashed grid lines support comparisons without overpowering the data. Keep an accessible text table for touch and assistive technology.
- **Unit detail:** Progress from attack and defense history to rank distribution, then to common three-unit compositions. The composition section includes ordered frequencies, portrait trios, match counts and opponent-element mix. The original site also shows battle logs; that is outside Workshop scope.
- **Responsive layout:** On desktop Meta, charts occupy full-width rows, with daily tables paired below. The dashboard uses more compact paired charts. On mobile the panels stack and controls wrap. Preserve visible filter labels rather than copying the original site's icon-only mobile navigation.
- **Visual system:** The inspected desktop (1440 × 1000) and mobile (390 × 844) views use a dark navy/slate canvas, flat graphite cards, thin muted borders, high-contrast text, blue control accents, and a warmer defense accent. Spacing appears to use increments around 4 px, corners around 6 px, and labels around 14 px; these are visual estimates, not official tokens. Keep Workshop’s existing palette and archive art. Put names next to portraits and do not rely on color alone for side or selection.

## Gaps against Visions Workshop v4.65

| Priority | Player question | What Workshop still needs |
| --- | --- | --- |
| 1 | Who actually ran with this unit? | Pick any official unit and see recurring starter pairs, exact trios and the rotating third by rank, date and side. The current Scourgebreaker–Shurecca example uses 11 sampled Top 50 dates, not an archive-wide composition index. Keep starter rates separate from unit counts that can include reserves. |
| 2 | When did that team rise, and on what map? | Add exact battle-day snapshots and ranges, plus date-to-map context. Current month buckets hide within-month changes. Do not turn missing dates into zero; the original FAQ also excludes Limited and Supremacy. |
| 3 | Was the unit strong on attack, defense, or both? | Compare both sides on the same time window, with their own denominators and a chart plus table. Workshop currently switches one side at a time and compares two units in a monthly table. |
| 4 | Was usage concentrated at the top? | Add actual guild-rank bands (such as 1–10 vs. 11–50) and validated date-specific rank distributions. The existing 1–10, 1–50, and 1–500 cohorts overlap. Only derive nonoverlapping bands from aligned, additive counts. Top 50 stays the baseline. |
| 5 | Can I inspect a unit without re-entering it? | Make clickable portrait/name rows preserve the current rank, side and dates when opening unit history. Provide separate links to the Workshop dossier or Formation. Never map a Global unit to a TEST variant by name. |
| 6 | Does the same pattern show up in JP? | The source can switch regions. Workshop currently has Global only. Add JP only after validating a separate archive and denominator, and do not blend it with Global, WBEL or TEST results. |

Retain Workshop's name, element, job group, rarity and cost filters, instant sorting, and filtered CSV. Keep raw player logs, guild leaderboards, competitive rankings and matchmaking out of this integration. Usage is empirical power evidence for its cohort and era; no damage or balance number is inferred mechanically from pick rate.

**Implement first:** a dated, anonymous composition explorer with exact pairs and interchangeable third slots. Add readable side-by-side trends next. Preserve visible denominators and coverage on both.

## Evidence

- [WotV Stats dashboard](https://www.wotv-stats.com/)
- [WotV Stats Meta explorer](https://www.wotv-stats.com/#/meta)
- [WotV Stats Scourgebreaker detail](https://www.wotv-stats.com/#/unit/257)
- [WotV Stats FAQ](https://www.wotv-stats.com/#/faq)
- [Workshop v4.65 Guild War example](https://visions-workshop.compassionatebush5.chatgpt.site/rework-tracker?rank=10&side=attack&month=2024-09#guild-war-evidence)
