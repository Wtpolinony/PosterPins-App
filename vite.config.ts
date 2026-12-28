import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifestFilename: 'manifest.json',
      manifest: {
        name: 'PosterPins',
        short_name: 'PosterPins',
        description: 'Личная кинодоска',
        lang: 'ru',
        background_color: '#181819',
        theme_color: '#181819',
        display: 'standalone',
        start_url: './',
        icons: [192, 512].map((size) => ({
          src: 'icon-' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png',
        })),
      },
      workbox: { globPatterns: ['**/*.{html,js,css,woff2,svg,png,json}'], cleanupOutdatedCaches: true },
    }),
  ],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
})
