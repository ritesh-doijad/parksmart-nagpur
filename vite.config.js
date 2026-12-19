import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectRegister: false,
      manifestFilename: 'manifest.webmanifest',
      manifest: {
        id: '/',
        name: 'ParkSmart Nagpur',
        short_name: 'ParkSmart',
        description: 'Find verified, legal side-lane parking in Nagpur — works online and offline.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        theme_color: '#123C35',
        background_color: '#F6F8F7',
        lang: 'en',
        categories: ['navigation', 'utilities', 'travel'],
        icons: [
          { src: '/icons/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Parking Map', short_name: 'Map', url: '/map', icons: [{ src: '/icons/pwa-192x192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Scan QR Sticker', short_name: 'Scan QR', url: '/scan', icons: [{ src: '/icons/pwa-192x192.png', sizes: '192x192', type: 'image/png' }] },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: 4173,
  },
  build: {
    // Never ship source maps with production builds (A02 - no debug information).
    sourcemap: mode !== 'production',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // leaflet.heat needs window.L at evaluation time, so it must stay in its own lazily loaded chunk.
          if (id.includes('leaflet.heat')) return 'heatmap';
          if (id.includes('leaflet')) return 'map';
          if (id.includes('recharts') || id.includes('d3-')) return 'charts';
          if (id.includes('@supabase')) return 'supabase';
          if (id.includes('html5-qrcode') || id.includes('qrcode')) return 'qr';
          if (id.includes('i18next')) return 'i18n';
          return 'vendor';
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    include: ['tests/unit/**/*.test.{js,jsx}', 'tests/integration/**/*.test.{js,jsx}'],
    css: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
}));
