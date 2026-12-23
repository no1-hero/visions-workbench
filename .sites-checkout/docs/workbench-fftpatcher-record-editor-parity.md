# FFTPatcher-style Record editor parity pass

Reference: installed FFTPatcher v0.497.0 and its Jobs and Skill Sets screenshots (left record list, persistent fields/slots on the right, linked usage). The [17-tab capability matrix](workbench-fftpatcher-capability-matrix.md) and [master control checklist](workbench-master-control-checklist.md) retain all original audit scope and exclusions. This pass does not copy FFT mechanics or open game files for editing.

| Control/workflow | Result | Acceptance |
| --- | --- | --- |
| Named index + detail, Abilities | Browser pass | On Aerith, select Healing Wind; stage a disposable uses change inline; reload/reselect and verify the value. Original is unchanged. |
| Effects distinct from Abilities | Browser pass, scoped | Follow a Healing Wind effect from Abilities; see the effect's own fields; follow Used by back to Healing Wind. Scope is the selected unit, not all Launcher consumers. |
| Items and linked grant | Browser pass, scoped | Select Aerith's TMR; inspect Flowers' Protection and access inline TEST item fields. Larger shared Item Attributes editing remains unverified. |
| Pending edit guard | Browser pass | Change a field, try switching table, see save/cancel warning and no saved mutation. |
| Jobs and Skill Sets | Navigation pass | Entry links open the existing editors; keep the preferred Skill Sets layout. No shared Jobs or donors edited. |
| Layout | Browser pass | No document overflow at 1440, 860 and 390 CSS px. |
| Export beyond established contract | Held | Do not package unsupported equipment rows, TEST trust relinks, or ability list growth. |
| Remaining 17-tab parity | Not complete | Use master control checklist; unsupported WOTV analogues, full reverse usage, animations/encounters, and prohibited economy remain distinct. |

Regression: `scripts/test-wotv-record-desk.cjs`. Disposable drafts only; not in-game evidence.

## Direct effect usage

From an Effect record or full-catalog result, Used by lists every direct Self/Target ability reference from the pinned Launcher Skill table. Self and Target on the same ability are one result labeled both. Pager totals are independent of the current unit; in-scope records can open in the editor and out-of-scope records remain read-only. This does not claim transitive usage through jobs, boards, equipment, passives, or encounters. The native comparison fixture covers direct counts of 0, 1, 7 (including dual-lane links), and 34 (two pages), stale revision, unknown effect, rejected writes, navigation and unchanged draft state. Regression: scripts/test-wotv-native-effect-usage.cjs.

## Copy, customize, and assign an ability

From Record editor > Abilities, a compatible ability already in the unit kit can be copied, customized, and assigned to one original-backed TEST board slot. Existing IDs are never changed; copying does not reroute the template slot. Numeric controls use native observed bounds. The proof fixture customizes uses on Aerith, changes exactly one existing board slot, reloads, and checks the validated ZIP contains one edit-pack JSON. This is not cross-kit ability import, native slot growth, equipment export, conversion of older full drafts, or maintainer/server verification. Regression: scripts/test-wotv-copy-assign-ability.cjs.

## Cross-kit ability import

Record editor > Abilities > Import from another kit searches eligible board templates outside the current unit among the eleven loaded FFVII/NieR profiles. The copied ability is named from the receiving slot and restricted to the selected board panel; only observed numeric fields may change. Keep linked effect data read-only, refuse unresolved dependencies and upgrade chains, and do not change donor rows or base slots. Disposable proof: Cloud Cross-Slash → an Aerith TEST slot; change Uses, reload, verify one selected panel and one-JSON ZIP with unchanged donor and original. No game runtime, animation compatibility, full Launcher import coverage or maintainer approval is claimed. Regression: scripts/test-wotv-cross-kit-ability.cjs.

## Paired-condition ZIP

When a chosen condition yields an exact native conditioned effect twin, export can copy that verified Buff and its matching BuffCustomCondition into the same receiving TEST ID. The prior prototype tried the original unconditioned row as copy_of and could not represent the extra field. This path does not change native field shape rules or allow invented pairs. Disposable proof: 2B Master Ability -> BUFF_MA_NIER_N2TB_S -> recorded BUFF_MA_LW_VNLA_3_S_2 pairing, save/reload and locally validate/read the one-JSON ZIP. No evidence for active Flowers’ Protection proximity condition alternatives or equipment ZIP support. Regression: scripts/test-wotv-paired-effect-zip.cjs.

## One-for-one inherited effect replacement

From the actual unit ability card, open Manage TEST effects > Replace inherited effect. The original effect slot and the donor are distinct; the new copy uses the slot effect’s naming stem. Candidate providers must have a recorded match on native lane, target and ability type; incompatible alternatives stay out. The test uses Healing Wind replacing one target effect with a TMR resistance effect template, without copying the equipment row. It checks Cancel, keeps the second effect, validates and reads the one-JSON ZIP, and rejects an incompatible enemy-target donor. An early reload regression assigned the donor’s naming stem and was corrected by validating and restoring the receiver-bound metadata; the reload test now detects that regression. Does not authorize/remedy slot growth, inherited removal, equipment ZIP export, or in-game application. Regression: scripts/test-wotv-replace-inherited-effect.cjs.

## Goal-first cross-kit picker

The picker starts with goals rather than an alphabetized list. Goal matches use explicit Launcher-localized effect/recipient text, and Stop follow-ups uses direct native removal/seal condition codes, never grant or seal protection. All templates remains the unfiltered eligible catalog, paginated without dropping unique IDs. Aerith controls: Purification matches Cleanse, Resistance Field and Shield Deployment match Ally protection, Saintly Wall does not, and Steal Time matches Turn control. No eligible direct follow-up remover or seal is represented for Aerith in this scope. Regression: scripts/test-wotv-cross-kit-template-goals.cjs, 1440 and 390 px. No balance ranking, unit changes, or broader eligibility claims.
