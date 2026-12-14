import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': 'http://127.0.0.1:8770', '/login': 'http://127.0.0.1:8770' } },
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
})
