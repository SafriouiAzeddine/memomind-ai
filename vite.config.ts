import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react(), tailwindcss()],
})
import { VitePWA } from 'vite-plugin-pwa';
plugins: [react(), tailwindcss(), VitePWA({
  registerType: 'autoUpdate',
  manifest: { name: 'MemoMind AI', short_name: 'MemoMind', theme_color: '#ffffff',
    display: 'standalone', start_url: '/',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] }
})]
