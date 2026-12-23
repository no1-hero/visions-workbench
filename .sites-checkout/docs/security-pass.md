# Workshop security pass

This is an application-level review using local builds and benign fixtures, not a penetration test. The Workshop is a public read-only archive and browser-local builder, with owner-only edits and backup exports.

| Checklist item | Evidence and result |
| --- | --- |
| Anonymous writes | Worker tests check visitor/owner permission decisions. The public party import renders a temporary build; it does not save to D1. The hosted identity-header boundary was not independently verified. |
| Privileged access | Owner edit/delete requests require owner identity and same-origin form submission. Owner-only MCP functions gate both discovery and invocation. D1 bindings are server-side. |
| Cross-account data | Formation saves are browser-local. Owner overlays stay behind owner-only export; public revisions, release notes and unit metadata no longer reveal internal edit activity. |
| Browser credentials | No common provider-key formats found in the reviewed source/build scan. This is a pattern scan, not proof that every credential format is absent. |
| Metered calls | No paid model or payment API found in the reviewed application. API, MCP and form body caps are now enforced before parsing; platform request-rate protection was not measured. |
| Payment webhooks | Not applicable; the Workshop has no checkout. |
| Billing entitlement | Not applicable; no paid access or refunds. |
| Signup/checkout tests | Not applicable; no application signup/checkout. Check visitor/owner and import boundaries instead. |
| Error monitoring | Generic failure responses and redacted route-family logging were checked in source. Hosted alert delivery was not verified. |
| Release gate | Run `npm run check:security` after building. A per-release local gate is not a platform-enforced deployment policy. |
| Dependencies | No npm runtime dependencies in the package manifest (`npm ls --omit=dev --all`). Platform/runtime advisories are separate. |
| Backup/restore | Owner export exists; a hosted restore was not exercised. |

Share URLs now keep supported build state only; unknown query parameters do not carry into copied links. Public HTML explicitly limits outgoing referrers, plug-in objects, camera/microphone/geolocation permissions, and framing.
