import { defineConfig } from 'vite'
import { coverSizes, roomSources } from './roomImages'

export default defineConfig({
  plugins: [
    {
      name: 'room-preload',
      transformIndexHtml(html) {
        // Serialize only the candidate lists, using exactly the widths React renders.
        const sources = {
          sizes: coverSizes,
          sets: Array.from({ length: 6 }, (_, n) => roomSources(n).srcSet),
        }
        return html.replace('/* room preload */ null', JSON.stringify(sources))
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        // Cache Three's core and WebGL renderer separately from the app's scene.
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core'
          if (id.endsWith('/three/build/three.module.js')) return 'three-webgl'
        },
      },
    },
  },
})
