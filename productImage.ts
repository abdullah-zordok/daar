import { model, type State, type Item } from './domain'
const urls = new WeakMap<Blob, string>()
export function productImage(s: State, v: Item) {
  const file = s.reviews[v.p]?.image
  if (!file) return '/p' + model(v) + '.webp'
  if (!urls.has(file)) urls.set(file, URL.createObjectURL(file))
  return urls.get(file)!
}
/** AVIF first at half the size. Photo drops the srcset and shows the WebP if it cannot be decoded. */
export const light = (src: string) => ({
  src,
  srcSet: src.startsWith('/') && src.endsWith('.webp') ? src.slice(0, -4) + 'avif' : undefined,
})
// These pieces have more detail in their room photograph than the small card crop.
const large: Record<number, number> = { 0: 800, 12: 800, 13: 512, 15: 715, 16: 579, 17: 540 }
export const detailSizes = '(max-width: 700px) min(92vw, 40svh), 50vw'
export const detailSet = (m: number) =>
  large[m] ? `/p${m}.avif ${m < 12 ? 380 : 480}w, /p${m}-large.avif ${large[m]}w` : `/p${m}.avif`
export function productPhoto(s: State, v: Item, detail = false) {
  const photo = light(s.photos[v.id] || productImage(s, v))
  if (!detail || photo.src !== '/p' + model(v) + '.webp') return photo
  return { src: photo.src, srcSet: detailSet(model(v)), sizes: detailSizes }
}
