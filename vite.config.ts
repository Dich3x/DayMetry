import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const dependencies = Object.fromEntries(
  Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }).map((name) => [
    name,
    JSON.parse(readFileSync('node_modules/' + name + '/package.json', 'utf8')).version,
  ]),
)
export default defineConfig({
  base: '/DayMetry/',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        lang: 'ru',
        name: 'DayMetry',
        short_name: 'DayMetry',
        theme_color: '#6051ea',
        background_color: '#f8f9fc',
        display: 'standalone',
        icons: [
          { src: 'mark-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'mark-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'mark.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        importScripts: ['day-reminders.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/DayMetry/index.html',
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'storage', test: /node_modules\/(dexie|zod)/ },
            { name: 'react', test: /node_modules\/(react|scheduler)/ },
          ],
        },
      },
    },
  },
  define: {
    __MANIFEST__: JSON.stringify({
      application: 'DayMetry',
      applicationVersion: manifest.version,
      dependencies,
    }),
    __BUILD_SHA__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'),
  },
  test: { include: ['src/**/*.test.ts'] },
})
