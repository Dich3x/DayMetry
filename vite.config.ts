import { defineConfig } from 'vitest/config'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/DayMetry/',
  plugins: [react(), tailwind()],
  define: {
    __BUILD_SHA__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'),
  },
  test: { include: ['src/**/*.test.ts'] },
})
