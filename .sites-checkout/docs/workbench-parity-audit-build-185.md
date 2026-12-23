# Workbench partial-parity follow-up audit - local build 185

Scope: the 11 rows in Hero's Dec. 19 11:23 p.m. Central screenshot. The pinned source is Tactician Launcher 202603/558d5384_pro_346_enaabbb3ba, revision bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17. Browser checks use disposable contexts. Browser authoring, a locally checked ZIP, maintainer acceptance and a game check are separate.

| Row | Verdict | Evidence |
|---|---|---|
| WF-02 | Pass in scope | Aerith's Clothing tier 4 -> Flowers' Protection -> Target effect -> reverse use -> exact tier on keyboard Back. Same Skill ID at all five item ranks does not confuse focus. |
| WF-04 | Pass in scope | Holy Prayer Review shows 34 to 35 TP and 210 to 211 percent MAG modifier; exact raw fields still available. Reload and narrow layout passed. |
| WF-07 | Pass in scope | Previous/Next and Arrow/Home/End respect filtered record set, boundaries, focus and unsaved-edit guard. Global mutation remains excluded. |
| P0-01 | Pass in scope | 17,473 Skills and 23,931 Buffs match exact native records in 27,810 groups. Exact variants, derived wording, ID-only rows, wrong table and no-match checked. Ledger contains all 21,740 records missing direct English names; it does not claim new translations. |
| P0-02 | Partial, improved | Ray EX power raw 85 to 90 becomes 190 percent in the preview; exact raw integer in ZIP. Immobilize 25 percent for 3 turns changed to 30 percent for 4, with native sibling and original preserved. Retested geometry/cost/uses, reaction and Limit Burst. Not an exhaustive proof for every ability class or condition field. |
| P1-01 | Pass in scope | Action/reaction/support each target one compatible board slot, donor and siblings unchanged. Undo and replay after reload passed with exact type/slot. |
| P1-02 | Pass for supported TEST editing | Queen's HP, ATK, MAG, AGI, DEX and Luck use the unchanged native TEST ID without a copy. Exact six edits in one JSON. Aerith original rejected in Existing TEST; her separate TEST draft unchanged. Job/Board/Dream/etc. remain read-only here. |
| P1-03 | Pass in scope | Visible IDs distinguish the two Doom Twilight items and native stats. Heaven's Cloud +1 is 2B-eligible, not Tifa-eligible; named save, reload, and clear preserve draft. Emberwrit demonstrates elemental effect eligibility separately from equip eligibility. |
| P1-04 | Pass for defined native lanes | Unit/Job/Board surface direct links and Back. All 87,429 resolved edges cross-checked forward and reverse; 2,144 ambiguous or unresolved lanes deliberately not promoted. |
| P1-05 | Pass in scope | Another tab's update disables old validation and download. Reload and revalidate yields exact latest SPR; positive legacy/current and negative ZIP gates retained. |
| P2-01 | Partial, improved | All 2,511 IDs classified: 11 new TEST, 7 existing TEST, 350 named reference only, 2,143 excluded from authoring. All 11 current new TEST units saved/reloaded with unchanged originals. Aerith and 2B also reopened ZIPs. Broader named-roster editing not enabled. |

Source check: 23 input hashes verified, 1,129 scoped raw rows across 16 tables match with zero differences; all 21,317 direct Skill-to-Buff placements agree. One Exia extension points to an absent native Skill and remains held. No patch to Launcher data was made.

Out of scope or held: owner drafts, production/public publishing, account/game data, shop edits, global bulk repoint, equipment ZIP scope outside the local allowlist, arbitrary modifier or effect shapes, broader roster writes, and maintainer/in-game approval. Audited output is not a release or game-side proof.
