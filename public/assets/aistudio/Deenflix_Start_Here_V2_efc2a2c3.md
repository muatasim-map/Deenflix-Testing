# Deenflix — Google AI Studio starter pack V2

1. Open Google AI Studio Build mode and create a React web app.
2. Attach `Deenflix_Catalogue.json`, `Deenflix_Design_System_V2.md`, and `Deenflix_Acceptance_Checklist.md` where supported. If file attachment is unavailable, add the files through the project file editor or use a compatible local development workflow. Keep the complete JSON, not a sample.
3. Paste `Deenflix_Master_Prompt_V2.md` into Build mode. Use the reference guide to capture optional UI screenshots; use for inspiration only, not product assets.
4. Generate and test the app in local Studio preview. Do not approve draft titles merely to populate the homepage. The public catalogue starts empty until approvals exist.
5. Export the project, run the tests/build and use Studio to enrich real video links and custom artwork. Export the public dataset and actual artwork files, build and deploy to a static host with SPA fallback.

## Included
- Master prompt V2: all 16 approved requirement areas.
- Design system V2: component-level specifications, artwork management and mobile layouts.
- Acceptance checklist: 30 test cases plus release blockers.
- Original Excel master and JSON catalogue (unchanged).
- Original reference screenshot guide (links, not actual screenshot files).

The architecture remains React + JSON + official YouTube embeds + LocalStorage, with IndexedDB for editor drafts/uploads. No backend, cloud database, public login or runtime AI. Automated playlist expansion and online administration remain deferred. The local editor is not an online secure admin dashboard. Publication requires verified/approved content, exported assets and redeployment. No application implementation or live video verification is performed by this pack.
