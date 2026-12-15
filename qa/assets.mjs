import sharp from 'sharp'
import path from 'node:path'
const out = (n) => path.resolve('public', n + '.webp')
for (let i = 0; i < 5; i++) {
  const img = sharp('qa/' + Number(i > 0) + '.png')
  if (i) img.extract({ left: ((i - 1) % 2) * 768, top: i > 2 ? 512 : 0, width: 768, height: 512 })
  await img
    .clone()
    .webp({ quality: 90 })
    .toFile(out(i === 4 ? 'workshop' : 'room' + i))
  if (!i) await img.clone().resize(768).webp().toFile(out('small'))
}
for (const [i, [left, top, width]] of [
  [175, 194, 830],
  [850, 42, 470],
  [1176, 430, 360],
  [49, 87, 418],
  [189, 134, 378],
  [538, 34, 230],
  [116, 180, 332],
  [285, 182, 330],
  [561, 120, 207],
  [170, 86, 425],
  [543, 301, 210],
  [334, 22, 165],
].entries()) {
  await sharp(out('room' + Math.floor(i / 3)))
    .extract({ left, top, width, height: Math.min(width, (i < 3 ? 1024 : 512) - top) })
    .resize(380, 380)
    .webp()
    .toFile(out('p' + i))
}

for (const n of [4, 5]) {
  const root = sharp('qa/' + n + '.png')
  await root
    .clone()
    .webp({ quality: 88 })
    .toFile(out('room' + n))
  await root
    .clone()
    .resize(768)
    .webp({ quality: 82 })
    .toFile(out('small' + n))
}
for (const [i, [left, top, width]] of [
  [341, 194, 850],
  [1024, 45, 512],
  [81, 541, 340],
  [305, 323, 715],
  [887, 442, 579],
  [448, 0, 540],
].entries()) {
  await sharp('qa/' + (i < 3 ? 4 : 5) + '.png')
    .extract({ left, top, width, height: Math.min(width, 1024 - top) })
    .resize(480, 480)
    .webp({ quality: 90 })
    .toFile(out('p' + (i + 12)))
}
