import { type Item, type State } from './domain.ts'

export function actual(raw: string) {
  const value = raw.trim().replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) % 16))
  if (!value) return null
  return /^\d+$/.test(value) && Number(value) <= 999 ? Number(value) : NaN
}
export type Count = { id: number; stock: number; rev: number; qty: number; identity: string }
export const identity = (v: Item) => JSON.stringify([v.s, v.p, v.w, v.d, v.h, v.model, v.name])
export const countLine = (v: Item, qty: number): Count => ({
  id: v.id,
  stock: v.stock,
  rev: v.stockRevision ?? 0,
  qty,
  identity: identity(v),
})
export function matches(v: Item | undefined, seller: number, c: Count) {
  return (
    !!v &&
    v.id === c.id &&
    v.s === seller &&
    v.stock === c.stock &&
    (v.stockRevision ?? 0) === c.rev &&
    identity(v) === c.identity
  )
}
export function applyCounts(s: State, seller: number, lines: Count[]) {
  if (!s.stores[seller] || !lines.length || new Set(lines.map((c) => c.id)).size !== lines.length)
    return false
  if (
    lines.some(
      (c) =>
        !matches(s.db[c.id], seller, c) ||
        !Number.isInteger(c.qty) ||
        c.qty < 0 ||
        c.qty > 999 ||
        c.stock === c.qty,
    )
  )
    return false
  for (const c of lines) {
    const v = s.db[c.id]
    v.stock = c.qty
    v.stockRevision = c.rev + 1
  }
  return true
}
