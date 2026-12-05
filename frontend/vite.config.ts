/// <reference types="vitest" />
import path from "node:path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"
import tailwindcss from "@tailwindcss/vite"
import { VitePWA } from "vite-plugin-pwa"

export default defineConfig({
  plugins: [
    react(), 
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'JewelOS ERP',
        short_name: 'JewelOS',
        description: 'Comprehensive Jewellery ERP System',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    host: true,
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (err, req, res) => {
            if (!res.headersSent && typeof (res as any).writeHead === 'function') {
              ;(res as any).writeHead(503, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({
                code: 'BACKEND_UNAVAILABLE',
                message: 'Cannot connect to JewelOS server. Please check your network or ensure the backend server is running on port 3000.',
                status: 503,
              }))
            }
          })
        },
      },
      '/health': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (_err, _req, res) => {
            if (!res.headersSent && typeof (res as any).writeHead === 'function') {
              ;(res as any).writeHead(503, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({
                code: 'BACKEND_UNAVAILABLE',
                message: 'Cannot connect to JewelOS server. Please check your network or ensure the backend server is running on port 3000.',
                status: 503,
              }))
            }
          })
        },
      },
      '/uploads': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/tests/setup.ts',
    testTimeout: 15000,
  },
})
