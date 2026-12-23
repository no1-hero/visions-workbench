# Visions Workshop in VS Code

Open the active `.sites-checkout` folder, not the entire War of the Visions tree. The launcher is a separate read-only input, not a workspace root. If there are multiple copies, start from the currently assigned checkout and confirm the parent launcher script points to it. Do not infer the right copy from a stale path in an old handoff.

## What the assistant should learn

| Concept | How it changes the work |
| --- | --- |
| Source authority | Owner decides intended behavior; pinned decoded Launcher rows and English localization establish game data; Effects Guide finds witnesses. FFT Patcher is a workflow reference, not WOTV mechanics. |
| Exact identity and ownership | Native table + ID + variant + mode + lane matter; equal labels are not equal records. An inherited/shared link, a TEST fork, and a new custom record have different removal/edit rules. |
| Effect semantics | Separate target geometry from recipient; cast, hit, before resolution, on resolve and expiry are not interchangeable. Barrier grant is not barrier break; status apply, removal and immunity are different. |
| Read versus write | Guide/search visibility is not editor support. Editable control, stored state, materialized links, downstream render, and battle behavior are separate verification gates. |
| UX vocabulary | Player-facing English first, source IDs on demand. Preserve direct editing and live previews; no requirement to know native field codes. Use selectable witnesses without turning examples into an allowlist. |
| Local integration | One writer. Preserve unrelated edits and data. Generated artifacts are verification targets, not the normal editing surface. Local, staged, hosted, and game runtime are separate. |

## Where to work

| Job | Start here |
| --- | --- |
| Workspace rules and approved decisions | [Checkout AGENTS](../AGENTS.md), then parent guide; [master design](master-design/README.md) |
| Workbench authoring | [Client JS](../scripts/wotv-tactician-workbench-client.js), [HTML shell](../scripts/wotv-tactician-workbench.html), [generator](../scripts/build-wotv-tactician-workbench.py). Start symbol tracing at `popupTestEditor`, `materializeFullFork`, or `workbenchAbilityDescription` for effects and preview tasks. |
| Generated local route | [Workbench worker](../worker/wotv-record-workbench-local.js) serves embedded output; `dist/server/index.js` is built output. Launcher for the local server: `../Start Workshop 4200.cmd`; companion `../offline-console-4200.mjs`. Read them before running anything. |
| Find effect terminology/witnesses | [Effects Guide notes](effects-guide-ux.md), [guide worker](../worker/effects-guide.js), [guide data](../worker/effects-guide-data.json); local `/effects-guide`. |
| Verify mechanics and text | Separate Tactician Launcher installation: `offline/extracted/masterparam`, `offline/content/names.json`, and the verified English inputs identified by the master guide/generator. Read only the relevant decoded tables; don't index the full Launcher tree. |
| Verify TEST propagation | [Formation adapter](../worker/formation-workbench-provider.js), [relationship index](../scripts/wotv_record_relationships.py). A visible TEST link must not silently resolve to Original. Do not edit the Calculator under a Workbench assignment. |
| Find existing audits/tests | [Editor regression contract](vscode-workbench-regression.md), [full record parity](workbench-full-record-parity.md), [master control checklist](workbench-master-control-checklist.md), [local tracker](../scripts/workshop-checklist.json). Treat old scores and screenshots as historical. |

## How VS Code gets the context

- [Workspace instructions](../.github/copilot-instructions.md) are the short always-on entry point; the existing AGENTS files still own project policy.
- `.github/instructions/*.instructions.md` carries relevant rules for Workbench or Effects Guide paths. Attach the file explicitly if your client doesn’t show it in references.
- In Copilot Chat, select `/workbench-trace` for a read-only diagnosis or `/workbench-verify` for desktop regression. The prompt files can also be attached as Markdown. Existing project skills stay in `.agents/skills`; do not copy them into a second catalog just for VS Code.
- New chat smoke test: run `/workbench-trace` with “How does Healing Wind distinguish the two stat/damage cleanse timings? Read only.” Expect the Guide and exact native source to be kept separate, the editor/materializer path to be named, and no edit/restart/export. Check the response's References for inclusion, not compliance.
- These files supply context; they do not change model weights, grant access, or prove that every extension or inline completion loads them. Local storage does not mean local-only inference. Use only the needed snippets and never attach private saves, credentials, private URLs, or full archives.

Microsoft docs: [custom instructions](https://code.visualstudio.com/docs/agent-customization/custom-instructions), [prompt files](https://code.visualstudio.com/docs/agent-customization/prompt-files), [customization overview](https://code.visualstudio.com/docs/agent-customization/overview).
