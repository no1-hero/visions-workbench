// Public, curated notes only. Keep newest dates first. Never build this from raw Git messages.
const workshopReleaseVersion='6.30';
const workshopReleaseArchive=[
  ["2026-12-14",[["Mobile layout and navigation",[["v6.30","The Calculator link to Matchup Lab is easier to tap on small screens. Matchup Lab remembers the mode you chose in the current tab. Map details link to the selected source, and Equipment, Vision Cards and Espers wrap when text is enlarged."]]]]],
  ["2026-12-14",[["Map Browser multi-hit reactions",[["v6.29","Native multi-hit attacks and follow-ups count toward the same two-hit reaction. Chaos Charge grants fresh Spikes after the attack."]]]]],
  ["2026-12-14",[["Map Browser Spikes",[["v6.28","Spikes spend one charge per matching hit and reflect damage from the hits they cover."]]]]],
  ["2026-12-14",[["Map Browser barriers",[["v6.27","Multi-hit attacks spend one ordinary barrier charge per matching hit. Spikes still trigger once per attack."]]]]],
  ["2026-12-14",[["Unit Equipment",[["v6.26","Unit Equipment now lists eligible unit-specific weapons first and Legendary Reliquary weapons next, separately from regular gear."]]]]],
  ["2026-12-14",[["Unit Browser and forecasts",[["v6.25","Unit Browser filters scroll away and can match any selected job group. In the Damage Calculator and Matchup Lab, Magic DR Piercing now applies to matching wider-area and distance-based Magic DR."]]]]],
  ["2026-12-14",[["Stat labels",[["v6.24","Formation explains what its signed changes compare against, dossiers distinguish unknown Basic stats, and Matchup Lab labels its forecast setup. Calculations are unchanged."]]]]],
  ["2026-12-14",[["Catalogs and Matchup Lab",[["v6.23","Browse catalog filters with buttons and keyboard. Formation can pin the current build to Matchup Lab, and exact maps and effect references link directly. Saved formations are not changed by previews."]]]]],
  ["2026-12-14",[["Home and Formation",[["v6.22","Open Formation, Damage Calculator, and Map Browser directly from Home. The Formation cost footer is easier to scan on small screens. Team costs and rules are unchanged."]]]]],
  ["2026-12-14",[["Local review release",[["v6.21","Plan an Esper board without changing your team. Matchup Lab supports an explicit panel distance. Physical DR Piercing now reduces eligible physical Wideguard and proximity defenses. Map Browser improves pre-action status odds and Berserk handling."]]]]],
  ["2026-12-14",[["Map Browser targeting and status odds",[["v6.20","Preview legal targets and status chances before casting. Twelve more abilities can resolve in the simulator, including Break (Vivi), with remaining interactions labeled partial. Petrify has no natural expiry."]]]]],
  ["2026-12-14",[["Workshop update",[["v6.19","Compare damage and turn timing, share reproducible public Calculator scenarios, and pin two forecasts. Formation pickers show equipped owners and improve Vision Card search. Map Browser adds verified ability effects; unresolved cases stay labeled."]]]]],
  ["2026-12-13",[["Formation role filters",[["v6.18","Recommended stats uses one-click role buttons in standard and WBEL Formation. Stat recommendations and league rules are unchanged."]]],["Map Browser battle runtime",[["v6.17","Forel now recovers HP and AP after two damage packets from one attack. Oberon’s linked Auspices resolves after a hit or miss, and verified attacks remove matching typed Spikes. Unverified overlaps stay partial."]]],["Map Browser filters",[["v6.16","Filter by available map data with buttons, search map sizes, and choose starting positions without a dropdown. Battle targeting is unchanged."]]],["Formation nameplates",[["v6.15","Move and Remove stay at the right of the unit nameplate while long names wrap independently. Stats and builds are unchanged."]]],["Matchup combat controls",[["v6.14","Choose combat targets by team and slot buttons. Long attack lists are searchable, with the same selected moves and matchup calculations."]]],["Matchup Lab pickers",[["v6.13","Formation A and B have independent saved-team search and Follow Current controls. Short choices use buttons, and the same teams open in Map Browser. Unit dossiers reuse searchable gear and Vision Card pickers; Organizer unit lookup and Commander sort no longer need dropdowns."]]],["Picker controls",[["v6.12","Formation pickers surface useful filters sooner with buttons for short choices and searchable lists for longer ones. Esper Aim and AGI work alone or together on one affordable board route."]]],["WBEL Formation",[["v6.12","Fresh builds use the same account defaults as normal Formation. Opening a shared WBEL build no longer replaces your draft without a choice."]]],["Formation unit actions",[["v6.11","Move Slot and Remove Unit sit together at the right of each populated unit header. They work as before."]]],["Equipment picker",[["v6.10","Purple Lightning appears in Lasswell’s own-equipment search, including the Assault type. Equipability and effects are unchanged."]]],["Formation pickers",[["v6.09","Unit choices use the game’s rarity icons. The Esper picker adds element buttons and a one-click 22+ Aim / 19+ AGI filter on one affordable board route."]]],["Unit report navigation",[["v6.08","Previous and next controls flank the unit header and show the destination name and portrait without changing filtered roster order."]]],["Unit Browser search",[["v6.07","Ctrl+F finds unit names on their roster cards without duplicate matches from the Transcendence track lookup."]]],["Hollow Knight full art",[["v6.06","Hornet, Lace, and the Knight use their existing full artwork in the Custom Units Browser. No dossier or kit changes."]]],["Unit report navigation",[["v6.05","Previous and next arrows follow the current roster filters and sort order. Returning to the roster keeps those settings."]]],["Hollow Knight portraits",[["v6.04","The Custom Units Browser now shows quieter full-body art for Hornet and Lace and the original full illustration for the Knight. The galleries and kits are unchanged."],["v6.03","Hornet, Lace and the Knight use painted roster busts, with naturally finished collars and cloaks instead of cut edges. Full illustrations and kits are unchanged."],["v6.02","Tighter, cleaner Hollow Knight busts leave out weapons and stray effects. The three nameplates align without adding an unlisted cost."],["v6.01","Hornet, Lace and the Knight use new tapered bust crops of their original full illustrations. Unit Browser portraits now stop above the name and details. Full artwork and TEST kits are unchanged."]]],["Formation Vision Cards",[["v6.00","Formation now applies eligible Type Chain Resistance from Vision Cards and carries it through to Damage Calculator. Type and elemental chain resistance stay separate. Hollow Knight portraits are now framed as tighter busts; full-art galleries are unchanged."]]],["Custom unit artwork",[["v5.99","Hornet, Lace and the Knight have new Workshop portraits and full illustrations. Their TEST kits and league status are unchanged. Relation tags filter directly from inside each card, and the narrow Kit match menu was removed."]]],["Unit filters",[["v5.98","Unit filters spread across the available width. Relation and Kit effect stay directly accessible; existing search links still work."]]],["Visual comparisons",[["v5.95","Compare the share of filtered and full catalog results, see Formation attack mix, and compare baseline and variant numbers visually in Matchup Lab. Exact values stay available."]]],["Catalog filters",[["v5.96","Vision Card effect filters match the named bonus. Slash Attack and Slash Attack Res Piercing Rate are separate; general search stays unchanged."],["v5.94","Rarity and Cost are visible in the Unit Browser and Formation unit pickers. Removed the Portrait filter; unit portraits stay on their cards."],["v5.92","Select a collab tag on a unit tile to filter by Relation. The portrait and name still open the unit dossier. Relation is also upfront in the Formation and WBEL unit pickers."],["v5.91","Relation and build filters are upfront in the Unit Browser. Compare current hits against the full catalog and see more distribution panels on Units, Vision Cards, Equipment and Espers."],["v5.90","Select a result-distribution bar to filter units, Vision Cards, equipment, or Espers without losing your search. Select it again to clear."]]],["Unit Browser",[["v5.97","Unit Info shows Role and Archetype beside the existing jobs and dates. Source credits are consolidated in the footer; WotV Calc mode remains."],["v5.93","The ability reference shows Tifa’s temporary Normal Attack and Omnistrike upgrades and Alaya Rundall’s Wind Eater in structured effect details."],["v5.89","Unit Info shows recorded release and update dates by region where available. Dream Enhancements show the recorded effects instead of a generic note."]]],["WBEL",[["v5.88","Resolved two duplicate league entries: Ildyra is Tier 1 at 110 cost; Rain is Tier 2 at 90 cost."],["v5.87","Updated Dec. 13 league costs, tiers, and bans across the WBEL unit list and team tools."]]],["Battle tools",[["v5.86","Party and Active Buffs and the Calculator’s attacker and target buff panels can preview verified ally stat buffs from outside the selected party."],["v5.85","Damage Calculator labels the attacker subtotal and shows Luck’s contribution in Accuracy points, separate from hit chance."],["v5.84","Damage Calculator shows each unit’s 100-CT turns before the other opens, plus laps and near-laps throughout the timing forecast."]]]]],
  ["2026-12-12",[
    ["Espers",[["v5.83","Choosing an Esper from a board-stat search equips the matching nodes in one click. Compatible existing nodes stay in place."],["v5.81","Esper search and stat filters include reachable board bonuses. Try Aim 22 to see matching boards and their SP cost. Filtering does not equip nodes."]]],
    ["Unit Browser",[["v5.80","Unit dossiers show archive-backed normal attacks, cleanses, resource changes, counters, and linked effects in place of unavailable labels. Combat behavior is unchanged."],["v5.79","Ability Effects uses the same archive-backed display for direct and granted barriers. The list separates damage capacity, hit-limited reduction, timed reduction, and reactions. Combat behavior is unchanged."],["v5.78","Ability Effects shows recorded Spikes reduction, return rate, and charges or duration. Combat behavior is unchanged."],["v5.77","Switch between Units and Custom Units with one control. Hollow Knight dossiers now show attack elements, readable targeting, and both workbook subjob commands. No gameplay or eligibility changes."]]],
    ["Custom unit TEST kits",[["v5.76","Updated the separate Hollow Knight TEST kit views for Hornet, Lace, and The Knight. Workbook baselines, native gameplay, and WBEL eligibility are unchanged."]]],
    ["Formation and loadouts",[
      ["v5.82","Unit action buttons share one compact row when they fit. On narrow cards whole buttons wrap in order without taking the full row."],
      ["v5.75","Use Move slot to move a unit to an empty position or swap it with another unit. Equipment, Esper boards, Vision Cards, and ability choices move with their unit; formation settings and named saves are unchanged."],
      ["v5.74","Formation shows attack-type resistance, damage defenses, and defense piercing in separate groups. Related stats stay paired, estimates are marked, and stat values no longer use arbitrary rating colors. Stat calculations are unchanged."],
      ["v5.73","Recommended Vision Cards show one slot value per tile. The equip dialog lists each destination’s exact value. Formation and Fits my team exclude cards meant for a different wearer; team recommendations rank role-relevant bonuses. Esper board examples are labeled as general 3v3 guidance. Added a swap preview, coverage visuals, an Area Pen reference, an AGI breakpoint strip, and an Esper route comparison."],
      ["v5.72","Recommended Vision Cards use larger unit portraits and matching card tiles. Equip choices say what they replace; wearer recommendations match the actual unit."],
      ["v5.68","Formation’s TMR picker has direct sort buttons. Picker search keeps results visible while updating and reuses recent identical requests."],
      ["v5.65","Stats Details uses the game’s status icons where verified. Formation labels wrap within their paired lanes, and the footer separates cost, party actions, and export."],
      ["Role-based recommendations","Recommendations are grouped by DPS, Healer, and Tank; attack mix is shown separately. Open a stat once to see eligible Vision Cards and their Main and Sub effects, then select a card to equip it to an eligible slot. Coverage updates after equipping."],
      ["Controls and stats","Commander sits immediately left of Mode. Formation pairs Accuracy with Evasion, Critical Hit with Critical Evasion, and Luck with DEX. Main job names use their own game icons, not job-group symbols. Stat labels use original game art where verified and circular penetration icons with distinct target silhouettes. Range and Damage Limit stay in Stats Details. Core stats group resources, offense, defense, hit stats, and movement; Reaction Block sits with defense. Resistances and their matching penetration use more of the unit card width."],
      ["Equipment, drafts, and defaults","Set or change equipment type in the picker. Shared links preserve the current draft, Quest editing and keyboard focus are clearer, and new formations default to level 5 statues and level 60 elemental mastery."]
    ]],
    ["Private-server patch data",[["v5.63","Formation and unit dossiers distinguish patch-note Master Ability effects from unverified in-game quest grants."],["Dec. 12","Workshop reconciled 93 Master Ability slots from the Dec. 12 patch notes and matched proposals, with selected board spells. The archived export is unchanged; disputed or unmodeled changes are labeled in unit records."]]],
    ["Search and catalogs",[
      ["v5.67","Filter units by exact main job or subjob and recorded equipment type permission. Slash Pen uses a split red blade; Slash Res is unchanged."],
      ["Advanced unit search","Unit Browser and the Formation unit picker distinguish innate Poison resistance, kit resistance buffs and breaks, and Poison infliction. Results show the matching source. Search exact English ability names."],
      ["Picker filters","Element and Job filters are upfront where available. Remove active filters individually, and combine recorded-stat comparisons in Equipment, Vision Card, and Esper pickers and catalogs. Luck is under Vision Card Stats & Utility."],
      ["Vision Card effects","Search can still find effects hidden from ordinary browsing, such as Job Points and All Elemental Attack. Quick Effects separate physical and magic damage dealt from damage taken. Named restrictions use inline job icons or unit portraits, including in Veritas (8)."],
      ["Card and Esper data","Restored 88 killer and flat DEF effects across 83 Vision Cards, including missing Physical Man Eater coverage for Love for Hiryu. Dark Anima shows its wearer effect, and selected Esper invocations show missing effects."],
      ["Unit Browser","Restored linked effect descriptions, including King Bradley’s Poise, and 45 missing ability descriptions across Hornet, Lace, and The Knight. The Hollow Knight dossiers open on Active Abilities and separate proposed revisions from current kits. Catalog charts follow filters; Slime is counted once in each eligible job group."],
      ["v5.41","Unit and Formation stats reflect the approved Base Stat Update: 691 raw stat changes across 159 unit records."]
    ]],
    ["Battle tools",[
      ["v5.71","Matchup Lab opens a saved pair in Map Browser again."],
      ["v5.70","The calculator sorts commands into Attack, Limit Burst, and Abilities and shows the unit page’s archive-backed attack and effect tags."],
      ["v5.69","Calculator unit choices show the actual main-job name. Slime uses one All badge instead of listing every job group."],
      ["Turn timing","Compare two builds on turn order, CT and laps with Haste, Stop, Quicken, and direct CT changes."],
      ["Map Browser","More shared status, barrier, resource and triggered effects are playable, including Divine Melody, reachable Hate targeting in supported Auto, stronger-barrier handling and heal-back. The roster audit reports remaining blocked and partial actions; Steal remains excluded."]
    ]]
  ]],
  ["2026-12-11",[
    ["Workshop",[
      ["v5.25","Aerith’s Healing Wind and other support Limit Breaks appear under Active Abilities. Map Browser adds more verified targeting and movement rules, and Auto has per-move controls. The roster audit has 244 blocked and 1,142 partial actions."],
      ["v5.24","Map Browser adds more resistance effects before damage, linked stat effects on hit, and AP or CT recovery on supported single-target critical hits. The roster audit has 254 blocked and 1,136 partial actions."],
      ["Reports","Penetration reports list passive sources separately from ability grants."],
      ["v5.23","Map Browser now resolves timed Max HP grants that heal the amount gained, repeatable low-HP triggers, and charge-limited dispel protection. Grace’s Curaga [Perseverant] now heals and applies all three buffs. The roster audit has 256 blocked and 1,138 partial actions."],
      ["v5.22","Map Browser runs Rune Knight’s Break Runes and ten Devout casts. It also models more KO and Reraise triggers and critical damage resistance. The roster audit lists 261 blocked and 1,145 partial actions; Devout’s Debuff Resistance effect is still partial."],
      ["Equipment","The pickers show restricted staff bonuses and who gets them. Exdeath’s Giltstaff now requires Exdeath."],
      ["Balance evidence","Penetration reports separate standing stats, timed grants, and effects that lower penetration."],
      ["Layout and navigation","Unified the two-tone palette, compact centered headers, filter alignment, and focus treatment across Workshop pages."],
      ["v5.17","WBEL prep tools are hidden from public view. League data is preserved."],
      ["v5.16","The Rework Tracker has one daily current-work box. Removed the Owner column and missing-owner flags."],
      ["v5.15","Map Browser models more barrier, aura, AP cost and triggered effects. The audited roster has 280 blocked and 1,136 partial actions."],
      ["Site navigation","WBEL, Reference and the Effects Guide use more consistent controls. The equipment finder shows job-specific bestowed effects, and five-unit Formation keeps its stats in a compact layout."],
      ["v5.14","The Rework Tracker now groups workstreams, planned effort, actual progress, and the release timeline. Personal planning edits stay in your browser."],
      ["WBEL","Organizer tools add penetration source evidence and mock lineups. The draft room shows legal picks and capacity, and the pool labels banned units without treating them as extra tiers."],
      ["v5.13","WBEL adds a browser-local draft room with legal picks, queues, backups, and a handoff to Formation."],
      ["Reference","Filtered summaries show equipment categories, unit elements, and Vision Card coverage; Guild War usage adds a trend chart for recorded periods."],
      ["Map Browser","Quicken respects the turn queue, Haste and Slow replace each other, and Healing Power Down reduces HP restored by Reraise. The roster audit still lists 308 blocked and 1,144 partial actions."],
      ["v5.12","Formation shows the strongest ordinary Unit and Area Res buff instead of dropping the total. Removed the derived Total Accuracy stat from Formation."],
      ["Ability Effects","Shows timed Bravery and Faith and separates current AP/TP recovery from Max AP/TP."],
      ["Map Browser","Expanded shared Range, Critical and HP-triggered AP/CT effects, including Shout+ for affected allies."]
    ]]
  ]],
  ["2026-12-10",[
    ["Workshop",[
      ["v5.11","Equipment search by main job now shows matching bestowed effects and eligible wearers. Formation and unit pickers show only effects their selected wearer qualifies for."],
      ["v5.10","Equipment lookup filters by main-job equip fit. Formation pickers have one filter reset and one craft-type selector, and unit dossiers open directly in Formation."],
      ["Vision Cards","Quick Effects can match all or any selected bonus. Sub-card previews and totals use the same effect scaling."],
      ["Map Browser","Expanded linked effects, status immunity, movement, cleanses, Boost, and opening stat grants. The coverage tracker lists remaining gaps across the roster."],
      ["v5.09","The Map Browser adds timed barriers, selected linked follow-ups, typed dispels, more landing and unit-locked cast actions, and additional target-count effects."],
      ["v5.08","Supported attack buffs now apply their archived penetration or Healing Power debuffs to enemies hit by a later attack."],
      ["v5.07","Attacks with verified direct self-recovery restore AP or TP after spending their cost. More on-hit penetration and attack-power reductions persist for their archived duration."],
      ["v5.06","More attacks apply their archived CT reduction to each hit target’s current gauge. The action audit now recognizes verified caster CT and damage-window piercing without treating them as persistent buffs."],
      ["v5.05","More damage abilities apply their archive-matched ailments on hit. The simulator checks each supported ailment separately and keeps its recorded duration and potency."],
      ["v5.04","Verified timed stat debuffs now persist in the right hit phase. Doom resolves at turn start, bypasses Courage, and can trigger Reraise."],
      ["v5.03","Ability inspection lists unresolved components by battle phase. Archive-matched attack buffs grant removals before damage or on hit, and direct Courage grants support their archived recipients."],
      ["v5.02","Non-damaging line and area skills can resolve separate status effects on each target. Iris Slumber uses independent Doom and Sleep outcomes."],
      ["v5.01","Supported direct dispels remove their listed buff layers. More archive-matched on-hit seals apply to each enemy the attack hits."],
      ["v5.00","Attack and non-attack cast-time bonuses adjust only matching casts. Toad uses the equipped stat line without temporary stat changes and can use its basic attack or cast Toad."],
      ["v4.99","Sleep cancels an active cast immediately. Dispel and Remove Boost clear separate layers without stripping barriers, Courage or Reraise. A transformed unit can cast Toad."],
      ["v4.98","TP skips attack accuracy while status chance remains separate. Sleep and Toad can land in supported casts. Poison does not wake Sleep; supported critical dispels and granted seals resolve per hit target."],
      ["v4.97","Sequence can aim its own panel, and Annulling Axis finishes even when no ally can receive Time Knot. Positive-TP damage cannot directly KO an enemy."],
      ["v4.96","Transposition follows a locked unit beyond cast range. Supported Sequence steps resolve after the first action even on a complete miss, using their own recipients and footprint."],
      ["v4.95","Quicken moves its recipient to the front, including after an active turn. Transposition swaps with either side in supported cases. Sequence tags identify linked steps without marking them simulated."],
      ["v4.94","Map Browser resolves Steal Time, Shadowcast, and direct-rear Sneak Attack. Steal Heart only applies its Area Res break when its own Charm lands, and Mug restores caster AP on a miss."],
      ["v4.93","Point-Warp now relocates Noctis and grants the TEST-only barrier after landing. The Map Browser adds shared handling for supported status-dependent effects and one-time triggers after KO or low HP. The homepage groups its four main tools together and puts Effects Guide in Reference."],
      ["v4.92","Map Browser distinguishes straight, arcing and piercing shots. Supported actions now track Float, hybrid damage, typed barrier charges, CT reductions, effects before damage, Poison ticks, selected AP damage, knockback height, and selected charged healing more faithfully."],
      ["v4.91","Map Browser supports Max TP drain and start-of-turn AP Auto-Restore from supported actions, including Neural Hacking on a miss."],
      ["v4.90","Map Browser resolves caster-centered attacks that can hit both sides without hitting the caster. Psaro’s ability report now shows the Crimson Cuts targeting grid."],
      ["v4.89","Map Browser resolves Crimson Cuts as a directional T and applies fixed caster CT gains once even on a complete miss."],
      ["v4.88","Map Browser applies supported caster CT gains once after a landed attack, even if the move hits multiple targets."],
      ["v4.87","Map Browser applies supported Healing Power, Accuracy, DEX and Luck reductions after damage. The triggering hit is unchanged."],
      ["v4.86","Map Browser resolves Drain Force from Max HP without Bravery or Faith, and Seize AP from Max AP. Supported ATK and MAG reductions persist after the hit."],
      ["v4.85","Supported draw-in attacks pull targets toward the selected area, including diagonally. Knockback pushes surviving targets back by the archived distance."],
      ["v4.84","Map Browser resolves more through-target attacks, selected targets on supported charged moves, and verified HP costs. HP, AP, TP and uses are paid once per action."],
      ["v4.83","Resolve Slow on supported hits. When it lands, the target gains CT at half speed until Slow expires."],
      ["v4.82","Choose whether Disable lands on supported attacks. Affected units can still move, but cannot use attacks or abilities until it expires."],
      ["v4.81","Map Browser supports additional diagonal, wedge and split-lane targeting. Choose whether supported Immobilize attacks land the status; affected units can act but cannot move."],
      ["v4.80","Supported rush attacks land beside the target before damage. HP absorption uses its archived rate, and Force Barrier supports distance-based damage previews for straight, level single-panel hits."],
      ["v4.79","Map Browser resolves supported piercing lines, wide lanes, square and sideways areas, live auras, CT boosts, and both effects on Sunscreen. HP drain uses capped damage per hit."],
      ["v4.78","Enemy-only attacks such as Mega Slash and Wide Wave center on the caster and preview which nearby enemies they will hit."],
      ["v4.77","Guild War evidence filters exact battle dates, compares Attack and Defense, and shows the scheduled maps. Search now highlights nodes on the Esper board."],
      ["v4.76","Turn Simulator can use supported abilities from equipped gear, including Healing Staff’s Cura and Ramza’s Outfit’s Entrust."],
      ["v4.75","Turn Simulator shows normal and critical damage separately for supported single hits. Choose a critical outcome to apply it to the battle."],
      ["v4.74","WBEL has its own roster view and three-unit Formation mode. Check draft and battle tiers, league costs, and used flex units without rebuilding your loadouts."],
      ["v4.73","Workshop tracks who receives a barrier. Bartz’s party buff shields only Bartz, while Agrias’s Royal Guard’s Protection shields allies in range."],
      ["v4.72","Select separate targets for instant attacks such as Dual Steel and Adamantine Pillar Transmutation. The simulator only hits the units you choose and pays the action cost once."],
      ["v4.71","Attacks such as Neural Hacking and Holy Night’s Judgment can grant the caster’s hit-limited barrier after dealing damage."],
      ["v4.70","Formation updates again when switching between Quest and three-unit modes; Quest slots stay saved when switching back."],
      ["v4.69","The Turn Simulator can use attacks with no attack type, such as 9S’s Neural Hacking and Ninja’s Katon. Elemental chains still work."],
      ["v4.68","Five-unit Quest formations use wider cards and keep full stat breakdowns one click away."],
      ["v4.68","The Effects Guide distinguishes CT, recovery, AP Auto-Restore, and revive values from damage grades."],
      ["v4.68","Search a unit’s displayed skills and effects inside its dossier, and expand only the matches."],
      ["v4.68","Combine two Esper filters with AND or OR in browse and build views."],
      ["v4.68","The Turn Simulator resolves fixed self barriers from the archive, including Veil of Loathing and Magic Barrier."],
      ["v4.67","Equipment choices are easier to scan and show each item’s highest available upgrade. Gear types remain selectable."],
      ["v4.67","Information tables keep related values close together; item details no longer repeat recorded effects or show empty passive descriptions."],
      ["v4.66","Turn Simulator can resolve archive-backed one-use Reraise casts, including Yuna’s Reraise."],
      ["v4.66","The new homepage steps stack on phones, with clearer contrast on the Formation button."],
      ["v4.65","Guild War usage loads on demand, with Top 10/50/500 cohorts, unit filters, side-by-side trends, and filtered CSVs."],
      ["v4.65","The homepage guides first-time players from Formation to Damage Calculator and the Effects Guide, while keeping quick access to saved formations."],
      ["v4.64","Rework Tracker uses historical Global Guild War appearances as balance evidence, with Top 50 first and attack and defense separate."],
      ["v4.63","Damage Calculator shows normal and critical damage separately under the same target defenses and per-hit limit."],
      ["v4.63","Turn Simulator resolves archive-based status removal, including Esuna and healing moves that also cleanse."],
      ["v4.62","Stats Details lists Critical Damage, the sources that count, and the total after the assumed +100 cap."],
      ["v4.61","Damage Calculator shows how much damage the per-hit limit removed. Pure healing previews no longer show a stray buff note."],
      ["v4.60","Turn Simulator reads recovery and buff effects from the ability records, including commands that restore HP and AP together."],
      ["v4.60","Player reports name effects and explain what they do; raw references remain available in developer data."],
      ["v4.60","Proposal CSVs separate field changes from checklist and report prose."],
      ["v4.59","Turn Simulator resolves more archived heals, including Cure and Healing Wind, with their supported secondary effects."],
      ["v4.58","Follow the current Formation in Damage Calculator or Matchup Lab without replacing saved builds."],
      ["v4.58","Matchup Lab finds legal catalog swaps with slot locks, shows AGI breakpoints, checks combined goals, and compares one swap across saved matchups."],
      ["v4.58","Save named opening benchmarks with separate HP overrides. Practice lines show buff windows and resource use, with optional limited Practice Auto."],
      ["v4.58","Stats Details names the equipment rolls and competing effects behind each modeled total."],
      ["v4.57","Turn Simulator previews selected casts in Action Order, marks possible attacks separately from queued casts, and can export resumable scenarios or replay recorded opponent commands."],
      ["v4.57","Formation checks explain invalid gear and custom cost limits; Matchup Lab compares saved swaps against hit, survival and KO goals."],
      ["v4.57","Stats Details explains resistance sources and their stacking. Sea Deity’s Sword recognizes Paladin variants, and max-awakened Alexandrite Ring shows +5 All Elemental Res."],
      ["v4.56","The Rework Tracker shows the current design focus and groups TEST variants with the Ignis and Gladiolus custom kits."],
      ["v4.55","Rework Tracker puts the ordered roadmap first, followed by exact TEST comparisons and FFXV custom reworks. Duplicate dossier and New Units lists are gone."],
      ["v4.54","The balance handoff adds per-change descriptions, implementation checks, and a direct HTML checklist download."],
      ["v4.52","A public short-form balance handoff pairs before-and-after values with archive references and a plain-text view."],
      ["v4.51","The Rework Tracker links to exact ability records and distinguishes Original and TEST BSU targets."],
      ["v4.50","Download CSVs for kit and weapon changes, the penetration budget, and Hollow Knight proposals."],
      ["v4.49","The Rework Tracker offers a direct BSU rollback CSV alongside the forward edits."],
      ["v4.46","BSU raw data is downloadable. The simulator fixes same-layer breaks, piercing, Range Up, and empty-tile and self targeting. Damage Calculator uses base-stat Faith fallbacks."],
      ["v4.44","The Rework Tracker records the Highwind damage proposal, weapon +5/+6 differences, and Violet’s Rapier +6 tradeoff. Formation Stats now includes permanent self-targeted supports stored in the archive’s target list."],
      ["v4.43","The balance tracker preserves full passive penetration grants for Prompto and Violet and distinguishes explicitly chosen equipment effects from automatic splits."],
      ["v4.42","Signed-in players can submit suggestions, balance ideas, and bug reports."],
      ["v4.40","Turn Simulator supports Scorch’s straight line, Emergency Meditation, charged Zing revival, and Triple Reaper’s HP drain and KO CT."],
      ["v4.39","Party Buffs beside Party Abilities lets you review and toggle main-job and Limit Break buffs for the entire formation at once."],
      ["v4.36","Loading or importing a Formation puts every resolved slot in Recently Loaded Builds. Clear the history without changing current selections or saved formations."],
      ["v4.35","The Turn Simulator uses a shared archive-driven resolver for direct heals, including Queen’s Mediarahan and standard Cura."],
      ["v4.34","The Turn Simulator adds independent target selection for verified attacks, and the Rework Tracker records the latest Aileen, Aranea and Violet decisions."],
      ["v4.33","The Turn Simulator resolves Flower Blessing and hostile TP stat actions like Starshell. BSU lists the seven verified Original/TEST pairs and their separate stat changes."],
      ["v4.32","Find signature craftables in Equipment and Show own equipment. The Rework Tracker adds developer MA3 comparisons and the revised balance proposals."],
      ["v4.31","Matchup Lab leads with both teams’ key threats and shows the damage, Accuracy and protection gaps for a focused target."],
      ["v4.30","The standalone CT and Agility Calculator is hidden while it’s being revised. The Turn Simulator and Damage Calculator are unchanged."],
      ["v4.29","The Rework Tracker records the selected Christmas Triple Strike tuning, named equipment changes, and intended unit tiers."],
      ["v4.28","Rework Tracker documents the WBEL-only scope, updated Aileen and Tier 2 rules, and the Select-2 Christmas Triple Strike playtest."],
      ["v4.27","Rework Tracker collects the current balance proposals and open decisions, separate from archived TEST kits and the proposed Christmas Triple Strike event rule."],
      ["v4.26","See queued casts on the map, compare bookmarked battle lines and legal single-slot loadout swaps, trace piercing sources, and open Zack’s practice drills from his dossier. The calculator now shows hit outcomes and Accuracy goals."],
      ["v4.25","Turn Simulator puts Confirm Move, Confirm Action, and cast confirmations in the same row below the battlefield."],
      ["v4.24","Workshop search groups matching jobs, abilities, and effects once, with a distinct-unit count and a link to every matching unit."],
      ["v4.23","Workshop search finds units by exact job or subjob. Sandbox battles can be exported and replayed locally as JSON."],
      ["v4.22","Added per-target status chances, preserved verified timed piercing on connecting attacks, fixed self-targeting and the battle command dock, and added a copyable battle log."],
      ["v4.21","Search and filters update immediately. The Turn Simulator adds in-battle targeting panels, and Esper commands use the original battle portraits."],
      ["v4.19","Turn Simulator models verified single-hit Courage and Reraise, including Dark Fina’s HP-gated Area Res and pre-hit Courage removal."],
      ["v4.18","Hardened request limits and share links, separated internal edits from the public release feed, and reduced Worker startup work."],
      ["v4.17","Added keyboard rotation and top-down terrain, in-map targeting, move-then-act previews, friendly fire, Protect/Shell, and shared conditional forecasts in the simulator and Matchup Lab."],
      ["v4.16","Turn Simulator keeps commands on screen from turn start, lets units move or act in either order, and adds a dedicated Zoom in button."],
      ["v4.15","Rework Tracker documents the TEST and rework penetration budget, tier caps, and the proposed transfer of selected passives to equipment."],
      ["v4.14","Healing is selectable alongside attacks in Damage Calculator. CT and Agility has its own navigation label, and the Rework Tracker separates TEST variants, custom builds, and originals. The B.S.U. report keeps its totals and filters without the overlapping boxes."],
      ["v4.14","The equipped Esper’s command icon shows evocation charge."],
      ["v4.13","Simulator Settings offers supported archive and custom map effects. Unit status below the battlefield shows automatic facing and team health, and forecasts flag possible KOs."],
      ["v4.12","Turn Simulator adds unit stat inspection, camera reset, and zoom."],
      ["v4.09","The Turn Simulator uses the same rotating terrain as Map Browser. The Action Order rail shows live tick and AGI information, and unit status is split by team."],
      ["v4.08","Damage Calculator shows critical chance and houses the rest of the combat checks. Battle Calculators now opens on Agility & CT, with a turn timeline and AGI thresholds for consecutive turns."],
      ["v4.07","Place units by dragging portraits from either team’s tray onto rotating terrain, then launch Turn Simulator."],
      ["v4.04","Map Browser is English-only and the list scrolls independently with more filters. Larger portraits, stronger terrain contrast, a terrain preview, and team-colored starting borders make the battlefield easier to read."],
      ["v4.00","Supported timed buffs now change battle stats, damage, hit forecasts, and turn timing where applicable."],
      ["v4.00","The Map Simulator has clearer battle commands, ability inspection, and a target forecast. Click the selected destination again to move, or drag to preview. Facing is optional and Esper gauge settings are in the header."],
      ["v3.99","Supported charged abilities enter the Turn Simulator action order and resolve using the battle state at impact."],
      ["v3.99","Unit Browser dossiers show the unit’s Trust Master Reward ability and archived equipment benefits restricted to that unit or its main job."],
      ["v3.98","The Turn Simulator has a wider portrait grid, a phase-aware Undo button, a rewinding battle history, and a grouped battle command menu."]
    ]]
  ]],
  ["2026-12-09",[
    ["Workshop",[
      ["v3.97","Damage Calculator keeps the current team and up to ten recent full builds, without replacing a selected loadout on a Formation swap."],
      ["v3.97","Map Browser supports drag-and-drop at setup and route preview by dragging the current unit onto a reachable panel."],
      ["v3.97","Matchup Lab leads with predicted damage, hit chance and expected damage, with detailed pairings expandable."],
      ["v3.96","Damage Calculator shares Formation Stats Details and Active Buffs, and highlights key attacker effects as chips."],
      ["v3.94","Damage Calculator shows a Yes, No, or Mixed attacker-buff switch beside the damage result."],
      ["v3.94","Formation’s unit picker uses one icon filter for elements and job groups, with All or Any matching."],
      ["v3.93","Save and import named Truststone sets in Formation and unit dossiers."],
      ["v3.92","Stats Details can apply Limit Break buffs, including Extreme Nova’s pre-hit Area and Slash penetration. Hyoh’s Master Ability report shows the heal trigger and its limit."],
      ["v3.91","Conditional effects show hit-list changes to Sleep chance, resistances, healing power, and CT, with optional estimates for height-based attacks."],
      ["v3.90","Damage Calculator now applies verified target-count skill power for moves like Sky Hammer and Abyssal Blade."],
      ["v3.89","Gave Mont a more astonished expression and added a vintage grain to the splash illustration."],
      ["v3.87","Refined Mont and Sterne from their original WotV artwork and gave the mobile interface a warmer, higher-contrast palette."],
      ["v3.86","Mont and Sterne headline the home page, all main tools are one click away, and Battle Calculators are organized by question."],
      ["v3.85","Refreshed the Workshop splash screen with a clear Formation shortcut and direct access to the Unit Browser, Damage Calculator, Matchup Lab, and maps."],
      ["v3.84","Formation forecasts now carry loaded DEF and SPR, and Matchup Lab uses permanent physical and magic damage reduction."],
      ["v3.83","Faster catalog and builder pickers, portable unit presets and comparison links, Matchup Lab hit-chance ranking, and map turn undo with chains."],
      ["v3.82","Damage Calculator adds move-specific conditional inputs, exact-formation active buffs, and warnings for unknown target defenses."],
      ["v3.81","Damage Calculator and Matchup Lab label estimates and explain which hit-split, Faith, loadout or conditional assumptions went into the forecast."],
      ["v3.80","Unified Vision Card mechanics across the catalog and pickers, and fixed the Map Browser layout on phones."],
      ["v3.79","Workshop search stays closed after Escape or tapping away, even if results are still loading."],
      ["v3.78","Rework Tracker proposal comparisons show counts and jump links for changed stats and abilities."],
      ["v3.77","Matchup Lab keeps chains and removed defenses separate for each target and can reset one target at a time."],
      ["v3.76","Formation equipment and Vision Card pickers reveal additional effect matches without changing the equipped item."],
      ["v3.75","Map Turn Simulator supports verified instant heals, showing the restoration amount and eligible allies before the action."],
      ["v3.74","Horizontal Unit Browser scrolls sideways over portraits and remembers each roster view separately."],
      ["v3.73","Equipment search expands extra matching effects without opening the item."],
      ["v3.72","Made Map Turn Simulator setup visible with starting-position progress, and hid empty Damage Calculator breakdowns."],
      ["v3.71","Added manual Map Turn Simulator preview, drag-to-place portraits, full map scrolling, and catalog and turn-order usability fixes."],
      ["v3.69","Restored Matchup Lab navigation, linked equipped picks to their reference pages, unified modal dismissal, and compacted Vision Card layouts."],
      ["v3.67","Added Map Browser with 707 Friend PvP entries, exact variants and rules, and a saved-formation handoff from Matchup Lab."],
      ["v3.66","Added the verified collaboration B.S.U. proposal and made unit proposal cards open directly."],
      ["v3.65","Added System Changes to Rework Tracker, starting with the searchable B.S.U (all) proposal."],
      ["v3.64","Rework Tracker labels Before and After, shows stat changes, and separates added or removed effects."],
      ["v3.63","Polished all calculators for mobile, added scenario links and saved inputs, and corrected Blind, healing rounding and CT ties."],
      ["v3.62","Unified Agility and CT; added focused Healing, Crit, Hit Rate, Status, Pen and Chaining calculators."],
      ["v3.61","Added Agility Tracker and CT Calculator pages for Haste, Slow and turn-order comparisons."]
    ]]
  ]],
  ["2026-12-08",[
    ["Workshop",[
      ["v3.47","Added Area Res and Element Res filters to Vision Cards and display fractional card bonuses rounded up."],
      ["v3.45","Esper pickers now show ATK and MAG and share the Esper catalog’s stat, element, board, and evocation filters."],
      ["v3.45","Added roster filters to Formation’s unit picker and catalog filters to dossier Vision Card pickers."],
      ["v3.44","Added targeting to TMR and weapon abilities, Esper evocations, and manually used moves in the Effects Guide."],
      ["v3.43","Vision Cards recognizes the loaded Formation, including existing drafts saved with unit names."],
      ["v3.43","Equipment and TMR search find named effects without knowing the item or ability name."],
      ["v3.42","Restored missing Master Ability triggers across unit reports, including HP thresholds, linked upgrades, KO, and Reraise."],
      ["v3.41","Alaya the Alabaster’s Master Ability now explains what triggers her once-per-battle HP Absorption."],
      ["v3.40","Queen (TEST): Master Ability adds Magic Res Piercing +20 and upgrades Warrior’s Spirit to Phantom Thieves’ Spirit."],
      ["v3.39","Added one-click Vision Card filters for AGI, Unit Res, attack resistances, ATK, MAG, and the three damage-reduction families."],
      ["v3.38","Simplified Vision Card filters, added team fit and broad-use browsing, and put effects on the result tiles."],
      ["v3.35","Added centered targeting displays to Vision Card active abilities, with selectable targets shown separately."],
      ["v3.10","Redesigned the home page with a clearer route into your formation, tools, and reference library."],
      ["v2.93","Added a bottom-left version badge that opens the changelog."]
    ]],
    ["Matchup Lab & Formation",[
      ["v3.59","Truststone pickers list UR sets once and group DEX with Accuracy, Evasion & Critical."],
      ["v3.58","Unit Stats Details supports two selectable passives and shows their modeled stat contributions."],
      ["v3.58","Ability reports use archive text with timing highlights and a separate list of verified effect values."],
      ["v3.57","Builders default to Guild War / Arena. Mode-independent Master Ability stats apply without removing Quest restrictions."],
      ["v3.56","Master Ability descriptions fold in Arena and Guild War effects while keeping Quest restrictions."],
      ["v3.55","Damage Calculator gets a quick kit switch with Off, Mixed, and On states; individual switches remain available."],
      ["v3.54","Inspect equipped passives by holding their tiles or pressing Shift+F10."],
      ["v3.54","Active Buffs shows combined totals for overlapping buffs that affect different sets of stats."],
      ["v3.54","Attacker kit switches apply supported buffs and carried-over debuffs to the Damage Calculator forecast."],
      ["v3.51","Formation pickers remember compatible filters and sorting across slots and refreshes."],
      ["v3.51","Vision Card pickers show every party buff as a chip and stack recipient portraits under the card art."],
      ["v3.50","Switching a unit unequips gear the replacement cannot use, without clearing compatible items or Truststones."],
      ["v3.49","Active Buffs shows buffs from allies and adds enabled attack-only bonuses to battle totals."],
      ["v3.49","Damage Calculator shows attack-specific piercing, including Stag Impact’s +40 Strike Res Piercing."],
      ["v3.48","Damage Calculator shows hit chance next to predicted damage, with Accuracy vs Evasion inputs in Stats Details."],
      ["v3.48","Eligible equipped Vision Card attacks appear in the Damage Calculator ability picker."],
      ["v3.47","Fixed the named-formation save dialog and moved Manage saved into a separate dialog so the header stays put."],
      ["v3.46","The equipped Esper and TMR panels now offer explicit shortcuts to Ability Board and Truststones."],
      ["v3.45","Active Buffs shows only the selected unit’s main-job buffs and merges duplicate entries."],
      ["v3.45","Stag Impact and similar pre-damage buffs are labeled This attack only, and do not boost standing stats."],
      ["v3.43","Main and Sub Card pickers show party abilities and who gets them, with team fit, broad use, and quick effect filters."],
      ["v3.43","Granted Abilities finds Vision Cards that give the selected unit a usable move."],
      ["v3.34","Sort Formation Vision Cards by limited party abilities or filter to cards covering the whole party."],
      ["v3.31","Grouped Active Buffs by job, showing the unit’s main job first and party buffs before personal buffs."],
      ["v3.30","Apply selected Active Buffs to projected Formation stats without changing saved builds."],
      ["v3.30","Show self-, ally-, and enemy-KO Master Ability effects and their trigger limits in unit reports."],
      ["v3.29","Fixed permanent element-restricted Vision Card bonuses in Formation and displayed their max-rank values separately from job bonuses."],
      ["v3.29","Matched the Formation Vision Card picker filters to the catalogue, including multi-select elements and job groups."],
      ["v3.29","Restored Halloween Rairyuu’s enemy-wide MA3 self-KO effects in the unit report."],
      ["v3.27","Grouped Vision Card party effects by eligible jobs and moved mode restrictions into their own column."],
      ["v3.26","Formation Stats Details can filter Active Buffs to the selected unit’s own buffs."],
      ["v3.26","Made Queen’s bruiser stat playtest available in Formation under Queen (TEST)."],
      ["v3.25","Replaced inline buff labels with a searchable Active Buffs picker in Formation Stats Details."],
      ["v3.24","Show max-rank effects and duration beneath Party Buff and Self Buff names in Formation."],
      ["v3.23","Added an Esper subtotal and a total with Espers to the Formation cost report."],
      ["v3.22","Open Unit builds directly from the unit name in Formation."],
      ["v3.21","Added Party ability to the equipped Vision Card panel in Formation, with restrictions and a Sub Card scaling note."],
      ["v3.20","Unit dossiers have a full-art viewer."],
      ["v3.19","Added Vertical and Horizontal views to both unit rosters and saved layout, search, sort, and filters in your browser."],
      ["v3.18","Separated bestowed effects from limited effects and their recipients in the equipped item panel."],
      ["v3.16","See the currently equipped item’s stats beside the Formation gear picker."],
      ["v3.15","Simplified the Truststone editor and fixed overlapping bestowed gear and stone bonuses."],
      ["v3.14","Kept Truststones and perks when swapping or temporarily removing a TMR."],
      ["v3.14","Cleared wrong-slot TMR gear from older formation links and drafts on load."],
      ["v3.13","Simplified party import and enforced the TMR slot for Trust Master Rewards."],
      ["v3.07","Fixed live Formation bar fills, added stat icons, and standardized Physical Dmg Reduction."],
      ["v2.94","Load a saved unit build as the defender in Matchup Lab."],
      ["v2.92","Added Matchup Lab with two forecasts against the same target and a shareable comparison."],
      ["v2.92","Added named single-unit builds. Load one into a slot without replacing the party."],
      ["v2.88","Linked Formation and the Damage Calculator in both directions."]
    ]],
    ["Damage Calculator",[
      ["v3.09","Show attack kit effects and switch target defenses on or off in the Damage Calculator."],
      ["v3.09","Added a hit-chance estimate and an in-game percentage override."],
      ["v3.08","Simplified distance reduction entry, allowed both situational reductions, and added dispel protection."],
      ["v3.03","Added AND/OR unit filters and attack filters for element, type, and major effects."],
      ["v2.96","Fixed Magic Barrier Break against universal barriers in the Damage Calculator and Matchup Lab."],
      ["v2.90","Moved Crush to the defense-debuff step before piercing."],
      ["v2.89","Added controls for high-impact on-hit seals, removals, and reductions."],
      ["v2.88","Set Bravery and Faith defaults for units and monsters; loaded or entered values still override them."],
      ["v2.87","Applied move-granted piercing before damage."]
    ]],
    ["Balance & roster",[
      ["v2.85","Updated the Workshop’s Mont, Guardian of Ardra and custom Sterne entries to reflect the approved balance changes."],
      ["v2.85","Separated new Leonis units from reworks and kept Ignis and Gladiolus visible with the FFXV pass."]
    ]]
  ]],
  ["2026-12-07",[
    ["Damage Calculator",[
      ["","Improved attacker and target selection, manual inputs, and the damage and status forecast."]
    ]],
    ["Custom units",[
      ["","Added Workshop entries for Hornet, Lace, and the Knight."]
    ]]
  ]],
  ["2026-12-06",[
    ["Formation",[
      ["","Made party editing and loadout pickers easier to scan."],
      ["","Added more detail to permanent stats, Vision Mastery, and equipment reports."]
    ]],
    ["Reference library",[
      ["","Improved equipment and Vision Card browsing, roster dossiers, and the Effects Guide."]
    ]]
  ]],
  ["2026-12-04",[
    ["Custom units",[
      ["","Clarified Limit Break labels, named job commands, and support abilities."]
    ]]
  ]],
  ["2026-12-03",[
    ["Workshop",[
      ["","Added item catalogs and the unit builder."]
    ]],
    ["Custom units",[
      ["","Grouped Sterne’s abilities by role and subjob, and expanded his stats and equipment reports."]
    ]]
  ]],
  ["2026-12-02",[
    ["Launch archive",[
      ["","Earliest surviving Workshop site snapshot."]
    ]]
  ]]
];
const workshopReleaseDate = date=>new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
function workshopReleaseBadge(mobile=false,active=''){
  return '<a class="workshop-version-badge '+(mobile?'workshop-version-phone':'workshop-version-desktop')+'" href="/changelog"'+
    (active==='/changelog'?' aria-current="page"':'')+'><span>v'+e(workshopReleaseVersion)+'</span> <span>Changelog</span></a>';
}
const workshopReleaseDays=workshopReleaseArchive.map(([day,groups])=>[day,groups.map(([category,entries])=>
  [category,entries.map(([label,note])=>[label,label==='v4.28'?'Updated the Rework Tracker and playtest notes.':note])])]);
function workshopChangelog(){
  const group=(title,rows)=>'<section class="workshop-release-group"><h3>'+e(title)+'</h3><ul>'+rows.map(([version,note])=>
    '<li>'+(version?'<span class="workshop-release-chip">'+e(version)+'</span>':'')+'<span>'+e(note)+'</span></li>').join('')+'</ul></section>';
  return layout('Changelog','<div class="canvas client-frame workshop-release-page"><header class="client-titlebar"><h1>Changelog</h1></header>'+
    '<div class="workshop-release-overview"><p>What changed in Visions Workshop, newest first.</p><a href="#v1-0">Jump to v1.0</a></div>'+
    workshopReleaseDays.map(([day,groups],index)=>'<details class="workshop-release-day"'+(index===0?' open':'')+'><summary><time datetime="'+e(day)+'">'+
    e(workshopReleaseDate(day))+'</time>'+(index===0?'<span class="workshop-release-chip">Latest</span>':'')+'</summary>'+
    (day==='2026-12-10'?'<p class="workshop-page-lead workshop-maker-note"><strong>Maker’s note:</strong> You should be thinking about high ground, not where the setup button went. The battlefield comes first now, with your team setup and launch right below it.</p>':'')+groups.map(([title,rows])=>group(title,rows)).join('')+'</details>').join('')+
    '<section class="workshop-release-day workshop-release-lore" id="v1-0" aria-labelledby="v1-0-title"><h2 id="v1-0-title">Version 1.0 <span class="workshop-release-chip">Workshop lore · fictional</span></h2>'+
    group('Founding days',[
      ['v1.0','Opened the Workshop with one folding table, a stack of blank Vision Cards, and a borrowed chocobo.'],
      ['v1.0','The chocobo ate the first patch notes. This is why we make backups now.']
    ])+'</section></div>','/changelog',200,true);
}
