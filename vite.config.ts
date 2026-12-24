import { defineConfig } from 'vite'
import { coverSizes, roomSources, welcomeSizes } from './roomImages'
import { hero } from './welcomeCopy'
import { detailSet, detailSizes } from './productImage'

export default defineConfig({
  plugins: [
    {
      name: 'room-preload',
      transformIndexHtml(html) {
        // Serialize only the candidate lists, using exactly the widths React renders.
        const sources = {
          sizes: coverSizes,
          welcomeSizes,
          sets: Array.from({ length: 6 }, (_, n) => roomSources(n).srcSet),
          pieceSizes: detailSizes,
          pieces: Array.from({ length: 18 }, (_, n) => detailSet(n)),
        }
        return html
          .replace('/* room preload */ null', JSON.stringify(sources))
          .replace('/* welcome copy */ null', JSON.stringify(hero))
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
