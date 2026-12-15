import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  // './' = chemins relatifs, ça marche sur GitHub Pages quel que soit le nom du dépôt
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // la mise à jour attend l'accord de l'utilisateur
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Petits travaux',
        short_name: 'Travaux',
        description: 'Plans, tâches et photos pour mes petits travaux',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#d97706',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
      },
    }),
  ],
})
