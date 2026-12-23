# Custom-unit update reconciliation: Dec. 12, 2026

**Status: build reported by Orphen, not live verified.** Target window:
Dec. 12 at 3 a.m. Eastern / 2 a.m. Central / 08:00 UTC. Compare the
consolidated final proposal against the first post-update server archive or
official implementation list supplied by the owner. The Dec. 11 archive
remains the live-data baseline in Workshop until newer evidence is verified.
Preserve the design proposal and report the as-built result separately.

| Explicitly reported difference | Trace and scope | Verify before changing runtime data |
|---|---|---|
| Adam · Quadra-Shock Wave Lv. 20: proposed conditional 220% not built | Base J25 board panel 271 → `SK_NIER_P_ADAM_5`. Test base, Reincarnation-only, MA3-only, and both. The available archive has 200% and no conditional +20. Do not create branch IDs or edit `BUFF_LW_EC_MNK_A_01` or `BUFF_LW_EC_MNK_A_01_S` globally: Eve and the Monk variants share them. | Read the shipped branch IDs and modifier with pre-existing Unit Attack Res Down, without it, and when this attack itself applies the reduction. Audit AGI and penetration separately; the omission report does not settle them. |
| Leblanc · Not-So-Mighty Guard Lv. 20: Protect goes to one other ally, not two | Starting board panel 2 → `SK_FFX2_P_LBLN_1`. Archive Protect shares `BUFF_FFX2_LBLN_M_01_1` with Shell and distance reduction; four-turn Regen is in `BUFF_FFX2_LBLN_M_01_2`. Both buffs also feed `SK_FFX2_LBLN_M_01` and `SK_FFX2_LBLN_M_01_MU`. Do not rewrite the shared target scope or make the self riders apply to the ally. | Confirm shipped selection, range, height, and solo-cast behavior. Compare duration, rate, self rider recipients, and cost/uses with the baseline. A single recipient in the build report does not prove any of those other fields. |

Once verified, trace from the recipient’s board through the resolved action
and linked effects first, then reconcile the Unit Browser, Formation, Damage
Calculator, Map Browser, and handoff from those scoped records. Test original
and upgraded branches plus negative controls (Eve, Monk, and both shared
Leblanc source records). Re-run roster coverage if any Map Browser behavior
changes. No changes to gameplay, publication, or tournament eligibility
are authorized by the build report itself.

Only the two named differences are identified. The complete server list is
pending; do not promote the remaining rows (including needs-confirmation,
QA, WBEL, or optional work). The two named rows were labeled «Design
proposal» in the CSV, so neither the row labels nor the summary justify a bulk
status conversion.

## Valtoa · MA3 opening aura

The Dec. 12 implementation notes specify Wind Res +20 for allies inside
Valtoa's opening aura. The Dec. 11 verified archive
(`Verified archives/wotv-data-tables.zip`, SHA-256
`2cf8f068472f0e11317137f0d34c0c1ea601442af1f0f0ee5d52e7fe0cb35df4`)
and the Workshop baseline projection agree on the shared Ice Res route.

| Source record | Evidence |
| --- | --- |
| `tables/Unit.json` and `tables/Skill.json` | Both Valtoa (`UN_LW_P_WLTA`) and Margritte (`UN_LW_P_MGRT`) use `SK_MA_LW_MGRT_3` for MA3. Its self effects include the opening wrapper `BUFF_MA_LW_MGRT_3_S_2`. |
| `tables/Buff.json` and `tables/BuffCustomCondition.json` | The wrapper has `turn=5`, `conds=[25]`, `content_condtions=[1,2,3]`, and two type-526 links. |
| `SK_MA_LW_MGRT_3_B` → `BUFF_MA_LW_MGRT_3_B` | Allied target 10, diamond shape 1, range 4, height 1. The timing-20 payload is type 43, calc 3, with both values at 20. The English skill text and child name identify Ice Res. |
| `SK_MA_LW_MGRT_3_C` → `BUFF_MA_LW_MGRT_3_C` | The same allied footprint. The timing-20 payload has type 531 and calc 40. The localized skill text and child name describe nullifying Barrier Destruction Seal. |
| `SK_LW_GRM_WIND_M_3_HLNA` → `BUFF_LW_GRM_WIND_M_3_HLNA` | The archive's Wind Res wording corroborates type 44 with calc 3 for the resistance lane. |

The checksum-gated overlay routes Valtoa's existing MA3 variant through a
Valtoa-specific copy of the wrapper, resistance skill and resistance effect.
Each new record has a `patchSourceId`. The copied resistance payload changes
type 43 to 44 and keeps +20. The wrapper still references the shared seal
protection skill. The mastery API, MA2-to-MA3 comparison and unit dossier follow
the copied chain and show the opening ally aura outside standing Self stats.

The Dec. 12 report supports the Workshop projection. The deployed post-patch
records remain unavailable. The archive's general condition 25 and content
codes 1, 2 and 3 do not establish the exact list of modes. Workshop carries
the Duel label from its baseline description. Provider self-inclusion, stacking
and live expiry behavior remain unverified. The Map Browser's existing spatial
aura path starts from active casts, and its formation launch does not resolve
Duel separately from Guild War/Arena. The mastery mapping therefore has no
Map Browser simulation entry. The WOTV-CALC lookup yielded no usable
Margritte skill record. Valtoa's separate reported ability rename remains a
held note.
