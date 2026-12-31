import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Personal starter data is used only by the local dev server. Builds never contain it.
const starter = (command: string) =>
  command === 'serve' && existsSync('private-starter.json') ? readFileSync('private-starter.json', 'utf8') : 'null'

// `--mode app` makes the files for the desktop and Android downloads: no Firebase settings and no service worker.
export default defineConfig(({ command, mode }) => ({
  ...(mode === 'app' ? { envDir: false as const, build: { outDir: 'dist-app' } } : {}),
  define: { __STARTER__: starter(command) },
  plugins: [react(), mode !== 'app' && VitePWA({
    registerType: 'autoUpdate',
    manifestFilename: 'app.webmanifest',
    includeAssets: ['icon.svg'],
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallbackDenylist: [/^\/__/] },
    manifest: {
      name: 'Baani: Habit Tracker', short_name: 'Baani', display: 'standalone', id: '/', start_url: '/',
      background_color: '#000000', theme_color: '#000000',
      icons: [
        { src: 'icon-ring-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-ring-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-ring-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
  })],
}))
