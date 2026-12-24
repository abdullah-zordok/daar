// Rebuild the light AVIF copies from the checked-in WebP files. WebP stays as the fallback.
import sharp from 'sharp'
import fs from 'node:fs'
import { join } from 'node:path'
const save = (img, name, quality = 55) =>
  img.avif({ quality, effort: 8, chromaSubsampling: '4:4:4' }).toFile(join('public', name + '.avif'))

for (const file of fs.readdirSync('public')) {
  if (!/^(p\d+|room\d|small\d?|scene-\d-\d+|workshop)\.webp$/.test(file)) continue
  await save(sharp(join('public', file)), file.slice(0, -5))
}
// Sharper product photos, only where the room photograph really holds the extra pixels.
for (const [p, [left, top, width]] of Object.entries({
  0: [175, 194, 830],
  12: [341, 194, 850],
  13: [1024, 45, 512],
  15: [305, 323, 715],
  16: [887, 442, 579],
  17: [448, 0, 540],
})) {
  const side = Math.min(width, 800)
  await save(
    sharp(join('public', 'room' + Math.floor(p / 3) + '.webp'))
      .extract({ left, top, width, height: Math.min(width, 1024 - top) })
      .resize(side, side),
    'p' + p + '-large',
  )
}
