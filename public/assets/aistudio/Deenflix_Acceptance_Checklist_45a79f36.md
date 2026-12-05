# Deenflix V1 — Acceptance checklist (V2)

Implementation verification, not a statement that the application has already been built. Record PASS / FAIL / NOT RUN with evidence for each item. Use authorized test media or isolated fixtures; never publish fixtures or approve unreviewed catalogue content simply to pass a test.

| ID | Area | Acceptance test |
|---|---|---|
| A01 | Catalogue | Import the supplied JSON; reconcile 160 titles, 162 sources, 282 genre and 343 collection mappings, 44 taxonomy entries. Preserve IDs, source details and original review status. |
| A02 | Catalogue | Validate unique stable IDs and relationships; distinguish legitimate shared video IDs and language variants from accidental duplicates. |
| A03 | Publication | Initial public build displays honest empty/coming-soon library because there are no approved titles. Draft preview in local Studio shows imported records with clear status. |
| A04 | Publication | Only explicitly approved title/video pairs with required verification enter public dataset; unapproved episodes and on-hold Omar cannot be played. Editor and full draft data are excluded from production public bundle. |
| A05 | MP-01 | Real approved video loads through official iframe only after user action; no iframe on home, branding/ads/controls unobstructed. |
| A06 | MP-01 | Previous/next, season/episode selection, fullscreen and cinema mode work; route changes destroy old player; no endless autoplay. |
| A07 | MP-01/05 | Invalid, private, deleted or embedding-disabled video has a helpful error and appropriate official source link; no fake successful player. |
| A08 | MP-02 | Known YouTube video gets permitted original thumbnail; unknown ID gets branded fallback; failing image triggers next valid fallback without looping. |
| A09 | MP-02 | Upload, preview, replace, crop/focal positioning and reset independent poster/backdrop/thumbnail/episode artwork; validate size/type; landscape does not stretch into portrait. |
| A10 | MP-02/12 | Save artwork in IndexedDB, reload editor, export actual files and relative URLs; fresh extracted bundle contains valid paths and artwork works in static build. |
| A11 | MP-03 | Valid video and playlist URLs parse correctly; channel/search references remain source-only; malformed URLs rejected; duplicate warning. |
| A12 | MP-03 | Manual playlist episode entry/import, season labels, episode order and original reference survive export. No simulated automatic metadata extraction. |
| A13 | MP-04 | Reorder/disable collections, select featured title and change rail layout; preview and exported homepage config reflect changes; empty public rails omitted. |
| A14 | MP-05 | Unknown duration, missing art, malformed import, unavailable routes, corrupted storage and offline errors recover without crash. |
| A15 | MP-06 | Search known titles, explicitly recorded aliases, provider, genre and language; category/genre/language/duration filters combine correctly; unknown durations not zero. |
| A16 | MP-06 | No-results reset works; related titles exclude self, duplicates and unpublished titles. |
| A17 | MP-07 | At 320/390/768/1440px, no page-level horizontal overflow; swipable rails, safe-area navigation, responsive player, touch actions and long mixed-script titles. |
| A18 | MP-08 | Existing Ramadan rows use approved catalogue; optional daily/last-ten-nights collections configurable without guessed dates, prayer-time API or gamification. |
| A19 | MP-11 | Watchlist add/remove persists across reload; progress saves against correct video ID and resumes within valid duration; clear/restart/complete work. |
| A20 | MP-11 | Changing language version does not resume incorrect video; unavailable or invalid playback state does not produce fabricated history. |
| A21 | MP-12 | Import supplied Excel and JSON with preview and validation; invalid row/duplicate reported; cancel leaves current data unchanged; no lost source records. |
| A22 | MP-12 | Edit/archive, review status and existing religious advisories persist; unknown advisory remains unverified; title approval does not autoapprove episodes. |
| A23 | MP-12 | Full backup/export, restore in clean browser, asset path checks, public export, build and redeploy instructions verified; local save not presented as live publish. |
| A24 | MP-13 | Arabic/Urdu/Hindi render correctly; audio/subtitles distinct; switch a verified variant changes actual video; no invented subtitle language. |
| A25 | MP-14 | Original wordmark/favicon/icons and V2 palette applied; no copied Netflix/Apple branding or reference screenshot assets. |
| A26 | MP-15 | Production manifest, icons and service worker valid; install tested where supported; offline shell works, playback unavailable notice shown; YouTube streams not cached. |
| A27 | MP-16 | Public share links open on reload using host fallback; title metadata from approved records; copy/share works; generic social preview limitation documented; editor excluded from sitemap/public build. |
| A28 | MP-17 | Keyboard focus visible, landmarks/labels, reduced motion, contrast and touch targets; dialog focus managed; player and rails accessible; statuses not color-only. |
| A29 | MP-18 | Type check and production build succeed; URL parser, validation, publication gate, fallback, search, storage and import/export regression tests executed. |
| A30 | MP-18 | README includes run/build/editor/export/hosting instructions; no backend or secrets; report actual test evidence and any untested limitations. |

## Basic performance checks (retained original safeguards)
- No YouTube iframes until watch action; lazy-load below-fold artwork; image dimensions reserved; no runtime AI calls.
- Measure production performance on a representative device/network if tooling is available. Targets: LCP <2.5s, CLS <0.1, INP <200ms. Record actual measurements and conditions, or NOT RUN. Do not claim scores without measurement.

## Release blockers
- Any unapproved content appears playable or publicly exposed; invented IDs or metadata; private API keys in browser; player obscured; artwork export broken; inability to restore backup; critical navigation/playback error.
- Rights, religious review and actual playback availability of catalogue videos are external editorial work, not solved by a passing frontend test. The current library is provisional.
- No claim of a launch-ready catalogue until a meaningful set of real sources is verified and approved by the editor.
