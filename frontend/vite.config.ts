import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    // نسخة الدسكتوب ما بتحتاج PWA (كل شي على الجهاز)، وبناؤه بياخد ذاكرة كثير
    ...(process.env.HASAD_DESKTOP_BUILD ? [] : [VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'حصاد - إدارة ملفات أسر الشهداء',
        short_name: 'حصاد',
        description: 'نظام إدارة ملفات أسر الشهداء والأيتام والأرامل والاستفادات',
        lang: 'ar',
        dir: 'rtl',
        theme_color: '#0f3d3e',
        background_color: '#f7f3ec',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff,woff2,png}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/api/v1/documents/') && url.pathname.endsWith('/file'),
            handler: 'CacheFirst',
            options: { cacheName: 'documents', expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
      devOptions: { enabled: false },
    })]),
  ],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
  preview: {
    port: 4173,
    proxy: { '/api': 'http://localhost:3000' },
  },
  build: {
    chunkSizeWarningLimit: 2500,
  },
})
