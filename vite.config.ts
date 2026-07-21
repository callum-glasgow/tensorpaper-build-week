import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return

          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
            return 'vendor-react'
          }

          if (id.includes('/@tanstack/')) {
            return 'vendor-router'
          }

          if (id.includes('/pdfjs-dist/')) {
            return 'vendor-pdfjs'
          }

          if (
            id.includes('/@radix-ui/') ||
            id.includes('/lucide-react/') ||
            id.includes('/class-variance-authority/') ||
            id.includes('/clsx/') ||
            id.includes('/tailwind-merge/')
          ) {
            return 'vendor-ui'
          }

          if (id.includes('/dexie/')) {
            return 'vendor-storage'
          }

          if (id.includes('/react-markdown/') || id.includes('/remark-gfm/')) {
            return 'vendor-markdown'
          }

          return undefined
        },
      },
    },
  },
})
