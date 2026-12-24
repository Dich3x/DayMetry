import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/DayMetry/',
  plugins: [react(), tailwind(), VitePWA({
    registerType:'autoUpdate',
    manifest:{name:'DayMetry',short_name:'DayMetry',theme_color:'#6051ea',background_color:'#f8f9fc',display:'standalone',icons:[{src:'mark.svg',sizes:'any',type:'image/svg+xml'}]},
    workbox:{globPatterns:['**/*.{js,css,html,svg,woff2}'],navigateFallback:'/DayMetry/index.html'}
  })],
  define: {
    __BUILD_SHA__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'),
  },
  test: { include: ['src/**/*.test.ts'] },
})
