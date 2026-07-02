import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        name: 'Refugio Arocha',
        short_name: 'Arocha',
        description: 'Sistema de control logístico de refugios',
        theme_color: '#090c10',
        background_color: '#090c10',
        display: 'standalone',
        icons: [],
      },
      workbox: {
        // Precache SOLO de assets con hash (inmutables). El index.html NO se
        // precachea: se sirve NetworkFirst para que una version nueva llegue
        // siempre que haya conexion (evita que el SW clave un bundle viejo).
        globPatterns: ['**/*.{js,css,ico,png,svg,woff,woff2,webmanifest}'],
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // Navegaciones (el HTML de la app): red primero, cache de respaldo offline.
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'arocha-html',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 4 },
            },
          },
          {
            // JS/CSS: si por algo no estan precacheados, red con refresco en segundo plano.
            urlPattern: ({ request }) => request.destination === 'script' || request.destination === 'style',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'arocha-assets' },
          },
        ],
      },
    }),
  ],
});
