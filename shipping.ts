import type { State } from './domain'
import { estimate, type Schedule } from './stages.ts'
import { deliveries } from './receipts.ts'
export type Destination = 'now' | 'later'
export function shipmentOptions(s: State, d: Schedule, maker: number, to: Destination) {
  const before = estimate(s, d)
  const group = d.ids
    .map((_, i) => i)
    .filter((i) => s.db[d.ids[i]].s === maker && d.steps[i] !== 'owned' && !d.links?.[i])
  const source = group.filter((i) => d.steps[i] !== to)
  const fixed = source.filter((i) => d.fixed?.[i])
  const pending = deliveries(s, -1).filter((u) => u.status === 'transit')
  const transit = group.filter((i) => pending.some((u) => u.v.id === d.ids[i]))
  const moving =
    source.length === group.length ? [] : source.filter((i) => !fixed.includes(i) && !transit.includes(i))
  const next = { ...d, steps: d.steps.map((step, i) => (moving.includes(i) ? to : step)) }
  const after = estimate(s, next)
  const saving = before.now.shipping + before.later.shipping - after.now.shipping - after.later.shipping
  const deferred = after.later.total - before.later.total
  const shortage = group.filter((i) => after[to].unavailable.includes(d.ids[i]))
  const split = source.length > 0 && source.length < group.length
  const reason = !split
    ? 'single'
    : transit.length
      ? 'transit'
      : fixed.length
        ? 'fixed'
        : shortage.length
          ? 'stock'
          : saving <= 0
            ? 'none'
            : (after.balance ?? 0) < 0
              ? 'budget'
              : null
  return {
    before,
    after,
    next,
    group,
    moving,
    fixed,
    transit,
    saving,
    deferred,
    shortage,
    reason,
    to,
    maker,
  } as const
}
export function recommended(s: State, d: Schedule, maker: number): Destination {
  const now = shipmentOptions(s, d, maker, 'now')
  return !now.reason || shipmentOptions(s, d, maker, 'later').reason ? 'now' : 'later'
}
export function marketKey(s: State, d: Schedule) {
  return JSON.stringify([
    d,
    d.ids.map((i) => s.db[i]),
    s.hidden,
    s.reviews,
    s.stores,
    s.orders,
    s.designs,
    s.cart,
  ])
}
export function confirmShipment(s: State, d: Schedule, maker: number, to: Destination, key: string) {
  if (marketKey(s, d) !== key) return null
  const q = shipmentOptions(s, d, maker, to)
  return q.reason ? null : q.next
}
