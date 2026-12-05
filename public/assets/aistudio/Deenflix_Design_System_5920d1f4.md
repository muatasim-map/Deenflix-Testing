# DEENFLIX — V1 design system
**Direction:** familiar streaming UX, cinema-first premium finish. Netflix-inspired colors; Apple TV-inspired restraint. Original brand and approved content artwork only.

## Tokens
| Token | Value |
|---|---|
| `--bg` | #080808 |
| `--surface` | #141414 |
| `--surface-raised` | #262626 |
| `--brand` | #E50914 |
| `--text` | #F5F5F7 |
| `--muted` | #A1A1AA |
| `--border` | #333333 |
| `--focus` | #F5F5F7 |
| Font | Inter, system sans; Arabic fallback Noto Sans Arabic or system Arabic font |
| Type scale | Hero 48–72px desktop / 32–40px mobile; page 32–40px; rail 20–24px; body 14–16px; metadata 12–14px |
| Spacing | 4, 8, 12, 16, 24, 32, 48, 64px |
| Radius | 6–8px cards; 8px buttons; 12px dialogs |
| Motion | 150–250ms ease-out; respect prefers-reduced-motion |
| Page gutters | 48–64px desktop, 24px tablet, 16px mobile |
| Touch target | 44px minimum preferred |

Use white primary Play buttons with near-black text. Red for brand wordmark, selected states, progress bars and a few accents; avoid white small text on bright red when contrast is insufficient. Focus states must remain visible. Never rely on color alone to communicate approval status or errors.

## Composition
- Desktop header: original DEENFLIX wordmark, Home, Series, Movies, TV Shows, Explore, Intellectual Islam; Search and My List on the right. Explore opens remaining categories/genres. Header becomes opaque when scrolling over artwork.
- Hero: full-width artwork, 65–75vh desktop (cap around 720px), left-aligned readable title and short synopsis, bottom/left dark scrim, primary Play, secondary More Info, save button. Mobile hero adapts to vertical cropping without hiding controls. Use static featured artwork, no autoplay.
- Rails: dark background, aligned section titles, landscape 16:9 cards for documentaries, talks and episodes; portrait 2:3 cards for series/films where approved posters exist. Never stretch images; use object-fit cover with safe title regions. Consistent aspect ratios per rail. Desktop 4–6 visible landscape cards, mobile roughly 1.5–2; allow horizontal touch scroll and keyboard/arrow navigation. Avoid page-level horizontal overflow.
- Cards: artwork first, small title and verified metadata below or restrained overlay. Hover elevation/scale max 1.03, no obstructive hover-only controls. Thin red progress bar where applicable. Visible fallback for missing artwork using title text, neutral dark background and subtle grain-free styling.
- Details: full-width backdrop, metadata and synopsis, advisories, actions, episode list and related rail. Distinguish original title, provider, language and unavailable sources. Avoid fake scores or years.
- Watch: uncluttered black player area; native YouTube controls intact. Episode drawer/list outside video, explicit Next Episode, source attribution, error states.
- Browse/Search: same card system, compact filter controls, result count, clear/reset and empty state. No search modal blocking keyboard access.
- My List: local saved and in-progress content. Empty state should explain how to add a title.
- Local editor: practical table/forms, draft status and source-type badges, import preview, validation, export button. Distinct from public-facing UI.

## Homepage ordering
Use real workbook collection mapping, with hero, Continue Watching if relevant, then Ramadan Essentials, Historical Epics, The Seerah Universe, Ramadan TV Classics, Cinematic Quran, Faith Meets Reason, Islamic Anime Universe, Legends of Islam, After Taraweeh — Movie Night, Rise of Islamic Empires, The Deedat Archives, Discover the Ummah, Finding Your Way Back, Beyond the Dunya, Conversations Worth Your Time, Stories That Change You, The Golden Age, Escape the Dunya, Before Iftar — Short Watches, Hidden Gems. Use actual taxonomy labels from JSON even if phrasing differs. Hide empty rows in public mode. Preview can show draft content, clearly labeled.

## Quality gates
- Desktop at 1440px; tablet at 768px; mobile at 390px. Test layout, focus and touch, Arabic title rendering and long titles.
- No fake gradients as substitutes for all imagery, generic dashboard look, unnecessary sidebar, AI chat widget, decorative gold/green Islamic styling, fake trending metrics or copied trademarks.
- Lazy-load artwork below fold, reserve image aspect ratios, avoid loading YouTube iframe until user opens Watch. Provide error/fallback state. PWA caches shell, not YouTube streams.
- Content accuracy and approval are independent of aesthetic quality. Unknown metadata must remain unknown.
