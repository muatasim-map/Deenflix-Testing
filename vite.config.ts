import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  const studioEnabled = process.env.VITE_ENABLE_STUDIO !== 'false';

  return {
    define: {
      'import.meta.env.VITE_ENABLE_STUDIO': JSON.stringify(studioEnabled ? 'true' : 'false'),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'favicon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'robots.txt',
        ],
        manifest: {
          id: '/',
          name: 'Deenflix',
          short_name: 'Deenflix',
          description:
            'Meaningful Islamic entertainment, documentaries, seerah, history, and educational streaming.',
          theme_color: '#080808',
          background_color: '#080808',
          display: 'standalone',
          orientation: 'any',
          scope: '/',
          start_url: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webp,woff2}'],
          globIgnores: ['assets/aistudio/**', '**/assets/aistudio/**'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: studioEnabled ? [/^\/api\//] : [/^\/api\//, /^\/studio/],
          runtimeCaching: [
            {
              // Cache local public catalogue & homepage JSON only (stale-while-revalidate)
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && url.pathname.startsWith('/data/') && url.pathname.endsWith('.json'),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'deenflix-catalogue-v1',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
              },
            },
            {
              // Cache authorized exported local artwork assets only — NEVER YouTube video streams or embeds
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && url.pathname.startsWith('/assets/artwork/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'deenflix-artwork-v1',
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
      }),
      // Copies src/assets into dist/ and strips internal AI Studio workspace docs/screenshots from production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          const distAiStudio = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAiStudio)) {
            fs.rmSync(distAiStudio, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)/,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react/,
              },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
