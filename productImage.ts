import { model, type State, type Item } from './domain'
const urls = new WeakMap<Blob, string>()
export function productImage(s: State, v: Item) {
  const file = s.reviews[v.p]?.image
  if (!file) return '/p' + model(v) + '.webp'
  if (!urls.has(file)) urls.set(file, URL.createObjectURL(file))
  return urls.get(file)!
}
