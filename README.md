# Deenflix V1

Deenflix is a frontend-only Islamic entertainment and educational streaming web application designed for calm, purposeful viewing. It pairs a dark cinema-first interface with your real 160-title catalogue, official YouTube IFrame playback, browser-local personalization, PWA support, and a build-separated local editorial workspace (**Deenflix Studio**).

## Architecture Overview

- **Frontend-only static web app**: React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, React Router.
- **Zero backend, zero accounts, zero secrets**: Personal watchlists and watch history stay in browser `LocalStorage` (`deenflix_personal_v1`); local Studio drafts and uploaded custom artwork blobs stay in browser `IndexedDB` (`deenflix_studio_db`).
- **Official YouTube Playback**: Uses the official YouTube IFrame Player API lazily initialized only after user action on the Watch page. Native YouTube controls, branding, captions, and ads remain completely unobstructed.
- **Publication Gate**: The default public library starts empty (0 approved titles) and displays an honest Coming-Soon showcase until titles and individual videos are explicitly reviewed and approved in Deenflix Studio and exported.
- **Studio Build Separation**: Controlled by `VITE_ENABLE_STUDIO`. Running `npm run build:public` sets `VITE_ENABLE_STUDIO=false`, tree-shaking Deenflix Studio, SheetJS, JSZip, and the unreviewed `masterCatalogue.json` out of the production public bundle.

## Commands

```bash
# Install dependencies
npm install

# Run local development server (includes Local Studio at /studio)
npm run dev

# Type-check with TypeScript
npm run lint

# Run unit & integration tests (Vitest)
npm test

# Build development/editor bundle (includes Studio)
npm run build

# Build PUBLIC production bundle (excludes Studio & unapproved draft data)
npm run build:public

# Preview built production bundle locally
npm run preview
```

## Catalogue Schema & Source Preservation

- **Unmodified source**: `src/data/masterCatalogue.json` preserves all **160 titles**, **162 source records**, **282 genre mappings**, **343 collection mappings**, and **44 taxonomy entries** (8 browse categories, 16 genres, 20 curated collections).
- **Public runtime files**:
  - `public/data/catalogue.public.json` — strictly filtered approved titles & verified playable videos only.
  - `public/data/homepage.json` — static hero configuration, ordered 20 core collections, and optional Ramadan collections (30-Day Watchlist, Last Ten Nights, Eid).
- **Editorial statuses**: `HD-001` (*Omar*) starts `On hold`; all other 159 titles start `Review required`. Unknown metadata and religious advisories remain `Unknown` / `Unverified`.

## How to Review, Approve & Publish Content

1. Start the local app (`npm run dev`) and open **Deenflix Studio** (`/studio`).
2. Select any title and click **Edit**:
   - Review factual metadata, display/original titles, languages, and **Religious Content Advisories**.
   - Set Title-level **Editorial Status** to `Approved` only after review.
   - Open the **Sources & Episodes** tab and independently verify each playable YouTube video (`Per-Video Approval: Approved`, `Embedding Status: Verified`, `Rights Status: Verified`). Approving a title never auto-approves its sources or episodes.
   - Optionally upload custom artwork (`16:9` Thumbnail, `2:3` Poster, `16:9` Backdrop, or Episode Thumbnail — JPG/PNG/WebP up to 5 MB) in the **Artwork** tab.
3. Click **Save Draft** (saved locally in your browser's IndexedDB — this does **not** publish live).
4. Click **Launch Draft Preview** to inspect your changes in the streaming UI.
5. Open **Import, Backup & ZIP Export** → click **Export Deployment ZIP** (`deenflix-deploy-YYYYMMDD.zip`).
6. Extract the ZIP into your repository root so it updates:
   - `public/data/catalogue.public.json`
   - `public/data/homepage.json`
   - `public/data/manifest.json`
   - `public/sitemap.xml`
   - `public/assets/artwork/*`
7. Run `npm run build:public`, test with `npm run preview`, and deploy `dist/` to your static host.

## Deploying to Vercel

Deenflix is pre-configured for zero-config Vercel deployment via `vercel.json` and `.vercelignore` (no backend or API keys required):

1. Push this repository to GitHub (or run `npx vercel` from the project root).
2. Import the repository in [Vercel](https://vercel.com/new) — Vercel automatically detects **Vite**, runs `npm run build`, and serves `dist/` with SPA deep-link rewrites, PWA service worker rules, security headers, and immutable asset caching.
3. Optional Environment Variable:
   - Default (`VITE_ENABLE_STUDIO=true`): Serves the full Netflix-style catalogue immediately playable with `/studio` available.
   - Strict public-only mode (`VITE_ENABLE_STUDIO=false`): Tree-shakes Studio and draft data out of the bundle and serves only approved exports in `public/data/catalogue.public.json`.

Deep links such as `/title/prophet-yusuf--hd-002` are automatically routed to `/index.html` on **Vercel** (`vercel.json`) and **Netlify / Cloudflare Pages** (`public/_redirects`).

## PWA & Offline Behavior

- Manifest, service worker (`vite-plugin-pwa`), `192×192`, `512×512`, maskable `512×512`, and `180×180` Apple touch icons are included.
- The service worker caches only the app shell, local public JSON, and exported `/assets/artwork/*` images. YouTube streams and embeds are never cached; offline users see a clear banner explaining that playback requires an internet connection.

## Known V1 Limitations

- **Social Link Previews**: As a static client-side SPA, per-title `document.title` and meta tags update in-browser, while social crawlers receive the shared Deenflix OpenGraph preview from `index.html`.
- **Manual Playlist Expansion**: Because Deenflix V1 has no backend or private YouTube Data API key, playlists are stored as source references and expanded via manual episode entry or editor-supplied CSV/JSON lists rather than automated scraping.
- **Browser-Local Data**: Watchlists, Continue Watching, and local Studio drafts are stored per browser and are not synced across devices. Use **Export Full Backup ZIP** in Studio to move drafts between browsers.
