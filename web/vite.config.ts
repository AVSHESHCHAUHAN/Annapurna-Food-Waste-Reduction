import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: {
    // Fonts stay separate files: the CSP allows fonts from our own site only
    // (font-src 'self'), never as data: URIs, and Workbox caches them for offline.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // 'prompt', not 'autoUpdate': an automatic reload could wipe a
      // half-filled listing form. The app shows an "Update" banner instead.
      registerType: 'prompt',
      // Registered from src/components/UpdatePrompt.tsx via the React hook.
      injectRegister: false,
      // The big install icons are fetched by the phone when it installs the
      // app; caching them on every first visit would cost data for nothing.
      includeManifestIcons: false,
      manifest: {
        name: 'Annapurna',
        short_name: 'Annapurna',
        description: 'Extra food, shared before it goes to waste.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#F8FAF8',
        theme_color: '#F8FAF8',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The manifest is added by the plugin itself.
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        globIgnores: ['pwa-*.png', 'apple-touch-icon.png', 'favicon-64.png'],
        // Every in-app URL opens offline too (deep links, home-screen launch).
        navigateFallback: '/index.html',
        // Push alerts (public/push-sw.js): show them, open the listing on tap.
        importScripts: ['push-sw.js'],
        // Photos are not precached (that would cost every first visit about
        // 200 KB). Once seen, they are kept, so the home page has them offline.
        runtimeCaching: [
          {
            urlPattern: /\/assets\/[^/]+\.webp$/,
            handler: 'CacheFirst',
            options: { cacheName: 'photos', expiration: { maxEntries: 20 } },
          },
        ],
      },
    }),
  ],
  preview: { port: 8900, strictPort: true },
});
