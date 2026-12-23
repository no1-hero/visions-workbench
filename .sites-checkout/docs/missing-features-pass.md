# Pass for Missing Features (20 checks)

Start with the simulator and the shared calculators. An existing Damage Calculator formula should feed the simulator when the battle already provides the input; don't invent state when it doesn't. Keep input, forecast and confirmation together at the battlefield.

| # | Verification |
| -: | --- |
| 1 | Turn Simulator entry, move preview, direct map target, confirmation and separate undo |
| 2 | CT and one-move/one-action order, casting queue and timing |
| 3 | Damage, range/height, area, resource costs, and hit outcomes |
| 4 | Protect/Shell archive values, delayed application, matching mitigation and expiration |
| 5 | Dark Fina Enfer Wall's verified buffs and explicit omissions |
| 6 | Shared conditional damage adapter against live HP, status and map inputs |
| 7 | Damage, heal and HP forecast presentation and unknown results |
| 8 | Esper legality, gauge consumption and command handling |
| 9 | Supported and unsupported scenario effects |
| 10 | Real archived timed abilities |
| 11 | Map Browser controls, terrain, variants and saved placements |
| 12 | Top-down and angled coordinates across the archived terrain catalog |
| 13 | Independent CT and Agility calculator |
| 14 | Damage Calculator controls and combat math |
| 15 | Shared healing formula and action selection |
| 16 | Removal timing and target effects in the shared calculator |
| 17 | Recent-build snapshots and calculator reload behavior |
| 18 | Formation active-buff scenarios and shared stat calculations |
| 19 | Matchup Lab shared move conditions and saved-team handoff |
| 20 | Vision Card formation context and coverage |

## Remaining differences worth fixing next

1. Extend single-hit Courage/Reraise to verified multi-hit, overlapping and after-hit survival timing; model the rest of the post-KO or revive resets after verification. Dark Fina’s one-use Reraise and HP-gated Area Res are now modeled separately.
2. Resolve each status roll separately, then make Paralysis, Petrify and other effects change turns and actions. Demon’s Kiss needs both rolls, not a substitute accuracy roll.
3. Verify Enfer Wall’s linked Stop condition semantics before modeling it. Courage, Protect, and the recognized stats are tracked.
4. Matchup Lab still needs the same selectable active-buff sources and Stats Details as Formation/Damage, and exact scenario handoff/sharing.
5. The calculator’s remaining special rules require actual simulator state, including critical outcomes, some target-list rules, reactions and follow-ups. Unsupported inputs are labeled, not counted as zero or silently approximated.
