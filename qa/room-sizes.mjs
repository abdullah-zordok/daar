// Rebuild responsive variants from the checked-in originals, without the private source PNGs.
import sharp from 'sharp'
import { join } from 'node:path'

for (let n = 0; n < 6; n++) {
  const src = sharp(join('public', 'room' + n + '.webp'))
  const { width } = await src.metadata()
  for (const size of [480, 1152]) {
    if (size >= width) continue
    await src
      .clone()
      .resize(size)
      .webp({ quality: 82, effort: 5 })
      .toFile(join('public', 'scene-' + n + '-' + size + '.webp'))
  }
}
