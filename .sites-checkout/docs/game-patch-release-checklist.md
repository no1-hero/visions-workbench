# Game-data release check

The public site version and game-data revision are independent. A UI release can
ship without changing the game-data fingerprint, and does not imply game-patch
parity. Workshop overlays and proposals are not the authoritative game export.

1. Obtain the owner-verified, post-patch ZIP and record its server/region, patch
   identifier, export date, and SHA-256. Reject an older or unexplained ZIP even
   if it was uploaded recently. Collect the raw character-quest grant table or
   an owner-verified unlock diff where the patch changes unlocks.
2. Diff IDs and records against the last accepted archive. Verify changed unit
   mastery pointers, board nodes, localized skill names, self/target effects,
   linked effects, and Reincarnation replacements. Keep regular and TEST
   variants separate. Do not use a proposal or a build note as if it were
   installed source data.
3. Regenerate in an isolated checkout. Run the standard snapshot check,
   `scripts/check-patch-sync.py <approved.zip>`, the affected dossier and
   Formation checks, and regressions for changed abilities and held donors.
   Review any old linked-record findings individually before excluding them
   with `--baseline-findings`. A recorded baseline is not approval to ignore a
   regression. Quest-table presence is not proof of correct grants.
4. Before accepting this specific patch, test Doluza and his donor Pharm
   together: Doluza's Fire aura and Katon should appear at the intended rank,
   while Pharm's Water source and spell stay unchanged. Verify all 31 named
   quest recipients, the actual full patch scope, and Edea's J25/reincarnation
   IDs against Lezard's working control. Do not waive the missing live export.
5. After a data release, rerun the checker with `--live` and recheck the
   visible dossier and Formation. Record the archive digest and unresolved
   rows. Don't publish a refreshed date if the underlying source is unchanged.

## Temporary note-backed view approved by the owner

The Dec. 12 overlay is pinned to the Dec. 6 archive fingerprint. Its new
`SK_WORKSHOP_DEC12_` and `BUFF_WORKSHOP_DEC12_` IDs are Workshop aliases,
not server identifiers. Source skill IDs are preserved alongside reconstructed
records; unchanged donors are not edited. Reported quest levels are metadata,
not a claim to have the quest scripts. Disputed Edea J25, engine approximations
and unverified linked rows are documented but not promoted to modeled behavior.
The overlay is dormant on any newer archive fingerprint: reconcile and test
against the new authority before removing the old view.
