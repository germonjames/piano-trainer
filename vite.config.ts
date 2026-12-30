/// <reference types="vitest/config" />
import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages sirve la app en /<repo>/. Para Netlify o un dominio propio: BASE=/ npm run build
const base = process.env.BASE ?? '/piano-trainer/'

// la versión que se ve en Ajustes: cuándo se armó
const version = new Date().toISOString().slice(0, 16).replace('T', ' ')

export default defineConfig({
  base,
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png', 'audio/*.mp3'],
      manifest: {
        name: 'Piano Trainer',
        short_name: 'Piano',
        description: 'Aprendé piano en 56 días con sesiones cortas.',
        lang: 'es',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#FFF7EC',
        theme_color: '#5B3DF5',
        icons: [
          { src: 'icons/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3,json}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        importScripts: ['recordatorio-sw.js'],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
