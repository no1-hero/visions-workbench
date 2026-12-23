# Hollow Knight balance handoff

Use the revised implementation page at `/hollow-knight/implementation` and the JSON export at `/hollow-knight/implementation?format=json`. The JSON is a versioned handoff record, not a drop-in server schema. The current dossier and equipment pages link there and retain the immutable workbook baseline separately.

The revised spec locks max-level budgets, target shapes, damage types, hit splits, duration and proc rules. Existing donor job references are reused; no source archive or original workbook data is overwritten. Ship staged Lv.20 battle records only after server-side acceptance checks. Do not infer levels/boards, weapon item curves, or server encodings from website prose.

Run `npm run build && node scripts/check-hollow-knight-dossiers.mjs && node scripts/check-hollow-knight-balance.mjs`. The checks cover both representations and links; they do not emulate the server battle engine.

## Mechanics-only power budget

Read `/hollow-knight/power-budget` for the itemized comparison and full price list. This relative design rubric targets 1,800 normalized points (2,160 raw) including signature riders. It scores original v1 gameplay values and the revised v2 values with the same rates and includes separate totals without signature riders. It is not a battle simulation or a claim about observed win rates. Dossiers remain the workbook baseline, separate from the revised gameplay proposals.

## TEST kit revision 3 (December 12, 2026 Central)

The Revised kit tab and proposal exports now show the owner-approved Workshop
TEST specifications. This does not add server/Formation records or approve
WBEL entry. The workbook and the prior power-budget figures are historical
comparators, not current TEST values. No WBEL legality or underlying archive
changes are included.

Acceptance: Lace's single Phase 2 Balestra shares the original use pool and
yields 200/200/215/230/245% at panels 1–5; The Knight's +200 Dream / +440 Glory
gives 1 / 2 / 1 modeled charge ticks; Hornet keeps only Missile Pen on Pale
Nails, only Master Ability Area Pen on Thread Storm, and only shares the
physical barrier from Threefold Melody. Existing native Fury behavior is not
verified by the workbook; no new Fury dispatch was encoded in the test
specification.
