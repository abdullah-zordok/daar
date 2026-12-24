// Turns the CC0 Poly Haven sources into small neutral maps that take their colour from the product.
// Usage: node qa/textures.mjs <folder with the 1k jpg sources>
import sharp from 'sharp'
import path from 'node:path'
const source = process.argv[2]
if (!source) throw Error('Pass the folder that holds walnut_veneer.jpg, brushed_concrete.jpg, wood_floor.jpg')
for (const [file, name, contrast] of [
  ['walnut_veneer', 'walnut', 3.4],
  ['brushed_concrete', 'concrete', 0.55],
  ['wood_floor', 'planks', 0.9],
]) {
  const { data, info } = await sharp(path.join(source, file + '.jpg'))
    .resize(512, 512)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const mean = data.reduce((a, b) => a + b, 0) / data.length
  // Centre every map on the same light grey so the tint stays close to the catalogue colour.
  const out = Buffer.from(data.map((v) => Math.max(0, Math.min(255, 222 * (1 + (v / mean - 1) * contrast)))))
  await sharp(out, { raw: info })
    .webp({ quality: 62 })
    .toFile('public/room3d/' + name + '.webp')
}
