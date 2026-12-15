import type { Shipment, Item } from './domain'

export const reasons = [
  ['المقاس غير مناسب', 'Wrong size'],
  ['تلف أثناء الشحن', 'Damaged in transit'],
  ['القطعة مختلفة عن الوصف', 'Different from description'],
  ['تغيّرت خطتي', 'Changed my mind'],
  ['طلب سابق لكامل الشحنة', 'Legacy shipment return'],
] as const
export type Claim = {
  id: number
  qty: number
  reason: number
  status: 'pending' | 'approved' | 'declined' | 'received'
  note?: string
  good?: number
  units?: number[]
}
export const pendingReview = (p: Shipment) => p.step === 4 || !!p.returns?.some((r) => r.status === 'pending')

// Round cumulative boundaries, so splitting a return cannot lose or create a halala.
function share(p: Shipment, id: number, qty: number) {
  const i = p.lines.findIndex((v) => v.id === id),
    line = p.lines[i]
  const before = p.lines.slice(0, i).reduce((n, v) => n + v.qty * v.price, 0)
  const gross = p.total - p.shipping + p.cut
  const slice = (amount: number) => {
    if (!gross) return 0
    const at = (x: number) => Number((2n * BigInt(x) * BigInt(amount) + BigInt(gross)) / (2n * BigInt(gross)))
    return at(before + line.price * qty) - at(before)
  }
  const goods = slice(gross - p.cut)
  return { goods, net: slice(gross - p.cut - p.fee) }
}
export function balance(p: Shipment, id: number) {
  const line = p.lines.find((v) => v.id === id)
  const history = p.returns?.filter((r) => r.id === id) ?? []
  const done = history.reduce((n, r) => n + (r.status === 'received' ? r.qty : 0), 0)
  const locked = history.some((r) => r.status === 'pending' || r.status === 'approved')
  return { done, available: line && p.step === 3 && !locked ? line.qty - done : 0, ...share(p, id, done) }
}
export function estimate(p: Shipment, id: number, qty: number) {
  if (!p.lines.some((v) => v.id === id)) return null
  const b = balance(p, id)
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > b.available) return null
  return share(p, id, b.done + qty).goods - b.goods
}
export function claimValue(p: Shipment, r: Claim) {
  const done = (p.returns ?? [])
    .slice(0, p.returns?.indexOf(r))
    .reduce((n, q) => n + (q.id === r.id && q.status === 'received' ? q.qty : 0), 0)
  return share(p, r.id, done + r.qty).goods - share(p, r.id, done).goods
}
export function retained(p: Shipment) {
  if (p.step === 5) return { net: 0, goods: 0 }
  let goods = p.total - p.shipping,
    net = goods - p.fee
  for (const v of p.lines) {
    const b = balance(p, v.id)
    goods -= b.goods
    net -= b.net
  }
  return { goods, net }
}
// Legacy quantity-only claims used the last remaining copies, in order of filing.
export function unitStates(p: Shipment, id: number) {
  const qty = p.lines.find((v) => v.id === id)?.qty ?? 0
  const available = Array.from({ length: qty }, (_, i) => i + 1)
  const held = new Set<number>(),
    returned = new Set<number>()
  for (const r of p.returns ?? []) {
    if (r.id !== id || r.status === 'declined') continue
    const numbers = r.units ?? available.slice(-r.qty)
    for (const n of numbers) {
      const at = available.indexOf(n)
      if (at >= 0) available.splice(at, 1)
      if (r.status === 'received') returned.add(n)
      else held.add(n)
    }
  }
  return { available, held, returned }
}
export function requestReturn(p: Shipment, id: number, qty: number, reason: number, units?: number[]) {
  if (!Number.isInteger(reason) || !reasons[reason] || reason === 4 || estimate(p, id, qty) === null)
    return false
  const free = unitStates(p, id).available
  if (
    units !== undefined &&
    (!Array.isArray(units) ||
      units.length !== qty ||
      new Set(units).size !== qty ||
      units.some((n) => !free.includes(n)))
  )
    return false
  ;(p.returns ??= []).push({
    id,
    qty,
    reason,
    status: 'pending',
    ...(units ? { units: [...units].sort((a, b) => a - b) } : {}),
  })
  return true
}
export function decide(p: Shipment, r: Claim, approve: boolean, note: string) {
  if (p.step !== 3 || !p.returns?.includes(r) || r.status !== 'pending' || !note.trim() || note.length > 160)
    return false
  r.note = note.trim()
  r.status = approve ? 'approved' : 'declined'
  return true
}
export function receive(p: Shipment, r: Claim, good: number, db: Item[], seller: number) {
  const item = db[r.id]
  if (
    p.step !== 3 ||
    !p.returns?.includes(r) ||
    r.status !== 'approved' ||
    seller !== p.s ||
    item?.s !== seller ||
    !Number.isSafeInteger(good) ||
    good < 0 ||
    good > r.qty ||
    !Number.isSafeInteger(item.stock + good)
  )
    return false
  item.stock += good
  if (good) item.stockRevision = (item.stockRevision ?? 0) + 1
  r.good = good
  r.status = 'received'
  return true
}
export function validReturns(p: Shipment) {
  if (p.returns === undefined) return true
  if (!Array.isArray(p.returns) || p.step !== 3) return false
  const copy: Shipment = { ...p, returns: [] }
  return p.returns.every((r) => {
    if (!requestReturn(copy, r.id, r.qty, r.reason === 4 ? 0 : r.reason, r.units)) return false
    const next = copy.returns!.at(-1)!
    if (r.status === 'pending') return r.note === undefined && r.good === undefined
    if (typeof r.note !== 'string' || !decide(copy, next, r.status !== 'declined', r.note)) return false
    if (r.status === 'received' && Number.isSafeInteger(r.good) && r.good! >= 0 && r.good! <= r.qty) {
      next.status = 'received'
      return true
    }
    return next.status === r.status && r.good === undefined
  })
}

// A pending pre-upgrade request covered every line. Closed historical decisions stay untouched.
export function reviewLegacy(p: Shipment, approve: boolean, note: string) {
  if (p.step !== 4 || !note.trim() || note.length > 160) return false
  p.step = 3
  p.returns = p.lines.map(({ id, qty }) => ({
    id,
    qty,
    status: approve ? 'approved' : 'declined',
    reason: 4,
    note: note.trim(),
  }))
  return true
}
