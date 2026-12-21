import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import ratesHandler from './api/rates.js';
import verifyPaymentHandler from './api/verify-payment.js';

const DEV_API_ROUTES = {
  '/api/rates': ratesHandler,
  '/api/verify-payment': verifyPaymentHandler,
};

function apiDevPlugin() {
  return {
    name: 'pirocontrol-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = req.url ? String(req.url).split('?')[0] : '';
        const handler = DEV_API_ROUTES[pathname];
        if (handler) {
          try {
            res.status = (code) => {
              res.statusCode = code;
              return res;
            };
            res.json = (data) => {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(data));
              return res;
            };
            await handler(req, res);
            if (res.writableEnded) return;
          } catch (err) {
            if (!res.headersSent) {
              res.statusCode = 502;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: String(err?.message || err) }));
            }
            return;
          }
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    apiDevPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        name: 'Bodeguita Rosita',
        short_name: 'Rosita POS',
        description: 'Sistema administrativo movil de ventas e inventario para Bodeguita Rosita',
        start_url: '/',
        scope: '/',
        orientation: 'portrait-primary',
        theme_color: '#141418',
        background_color: '#F5F4EF',
        display: 'standalone',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,ico,png,svg,jpeg,jpg,woff2,webmanifest}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            urlPattern: /\/api\/rates/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'rosita-rates-cache',
              expiration: {
                maxEntries: 4,
                maxAgeSeconds: 86400,
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = String(id || '').replace(/\\/g, '/');
          if (!normalized.includes('/node_modules/')) return undefined;
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (
            normalized.includes('/node_modules/pocketbase/') ||
            normalized.includes('/node_modules/lucide-react/')
          ) {
            return 'vendor-core';
          }
          return undefined;
        },
      },
    },
  },
});
