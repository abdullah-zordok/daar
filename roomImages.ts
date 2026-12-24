// Gallery cards never need the full 1536px original. Reuse the same 768px
// file as the cover when a phone opens a room it has already shown.
export const coverSizes =
  '(max-width: 900px) 92vw, (max-width: 1120px) calc(94vw - 369px), min(57.34vw, 928px)'
export const cardSizes = '(max-width: 600px) 92vw, (max-width: 1120px) 31vw, min(30vw, 464px)'

export function roomSources(n: number, card = false) {
  const original = '/room' + n + '.webp'
  const large = n === 0 || n >= 4
  const medium = large ? '/small' + (n || '') : '/room' + n
  const sizes = ['/scene-' + n + '-480.avif 480w', medium + '.avif 768w']
  if (large && !card) sizes.push('/scene-' + n + '-1152.avif 1152w', '/room' + n + '.avif 1536w')
  return { src: original, srcSet: sizes.join(', '), sizes: card ? cardSizes : coverSizes }
}
// The front page first shows the room through a doorway, then fills the screen with it.
export const welcomeSizes = '(max-width: 900px) 384px, 760px'
export const walkSizes = 'max(100vw, 150vh)'
