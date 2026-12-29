import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Base path for GitHub Pages: https://<user>.github.io/salle/
const base = process.env.SALLE_BASE ?? '/salle/';

export default defineConfig({
  base,
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      // Pas d'`includeAssets` : les icônes sont déjà prises par globPatterns,
      // et les déclarer deux fois les précacherait en double.
      manifest: {
        name: 'Salle',
        short_name: 'Salle',
        description: 'Forme du jour, séance proposée, repas et progrès, dans ton téléphone.',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0B0B0C',
        theme_color: '#0B0B0C',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Exercise illustrations are cached on use, never precached in bulk.
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,json}'],
        globIgnores: ['ex/**'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            // Le lecteur de codes-barres : tiré au premier scan, gardé ensuite.
            urlPattern: ({ url }) => url.pathname.endsWith('.wasm'),
            handler: 'CacheFirst',
            options: { cacheName: 'codes-barres', expiration: { maxEntries: 2 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/ex/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'exercise-frames',
              expiration: { maxEntries: 1200, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: { target: 'es2022' },
});
