import { boardQuote, quote, sum, published, key, type Plan, type State, type Cart } from './domain.ts'
import { deliveries, type Link } from './receipts.ts'
export type Phase = 'owned' | 'now' | 'later'
export type Schedule = {
  layout: string
  market: string
  ids: number[]
  steps: Phase[]
  budget: number | null
  links?: (Link | null)[]
  fixed?: boolean[]
}
export function prepare(
  s: State,
  plan: Plan,
  old?: Schedule,
  index = s.designs.findIndex((x) => x.schedule === old),
) {
  const ids = plan.items.map((t) => t.id)
  const layout = JSON.stringify(plan)
  const market = JSON.stringify(
    [...new Set(ids)]
      .sort((a, b) => a - b)
      .map((i) => {
        const v = s.db[i]
        return [i, v.price, v.stock, published(s, v), s.stores[v.s].shipping]
      }),
  )
  const valid =
    old &&
    Array.isArray(old.ids) &&
    Array.isArray(old.steps) &&
    old.steps.length === old.ids.length &&
    old.steps.every((t) => ['owned', 'now', 'later'].includes(t))
  const changed = !!old && (!valid || old.layout !== layout)
  const steps: Phase[] = ids.map(() => (old ? 'later' : 'now'))
  const links: (Link | null)[] = ids.map(() => null)
  const fixed = ids.map(() => false)
  const invalid: number[] = []
  let removed = 0
  if (valid) {
    const units = old.links ? deliveries(s, index) : []
    const claimed = new Set<string>()
    const free = new Set(ids.map((_, i) => i))
    let previous: Plan['items'] = []
    try {
      previous = JSON.parse(old.layout).items ?? []
    } catch {}
    // Match owned copies first, then preserve exact placements within each group.
    const order = old.ids.map((_, i) => i)
    for (const owned of [true, false]) {
      const pending = new Set(order.filter((i) => (old.steps[i] === 'owned') === owned))
      for (const exact of [true, false])
        for (const i of pending) {
          const t = previous[i]
          const j = [...free].find(
            (k) =>
              ids[k] === old.ids[i] && (!exact || (t && t.x === plan.items[k].x && t.z === plan.items[k].z)),
          )
          if (j === undefined) continue
          free.delete(j)
          pending.delete(i)
          steps[j] = old.steps[i]
          fixed[j] = old.fixed?.[i] === true
          const link = old.links?.[i]
          if (link) {
            const u = units.find((u) => u.key === link.key)
            if (u?.eligible && u.v.id === ids[j] && !claimed.has(link.key) && owned) {
              links[j] = link
              claimed.add(link.key)
            } else {
              steps[j] = 'later'
              invalid.push(j + 1)
            }
          }
        }
      removed += [...pending].filter((i) => old.links?.[i]).length
    }
  }
  const budget = valid ? old.budget : plan.budget
  const value: Schedule = {
    ids,
    steps,
    ...(old?.links ? { links } : {}),
    ...(fixed.some(Boolean) ? { fixed } : {}),
    layout,
    market,
    budget: typeof budget === 'number' && Number.isSafeInteger(budget) && budget >= 0 ? budget : null,
  }
  return { value, changed, invalid, removed, repriced: !!old && old.market !== market }
}
export function estimate(s: State, d: Schedule) {
  const ids = (phase: Phase) => d.ids.filter((_, i) => d.steps[i] === phase)
  const now = boardQuote(s, ids('now')),
    later = boardQuote(s, ids('later')),
    once = boardQuote(s, [...ids('now'), ...ids('later')])
  const makers = once.parts.map((p) => {
    const fee = (q: typeof once) => q.parts.find((t) => t.s === p.s)?.shipping ?? 0
    return {
      id: p.s,
      now: fee(now),
      later: fee(later),
      once: p.shipping,
      extra: fee(now) + fee(later) - p.shipping,
    }
  })
  return {
    now,
    later,
    once,
    makers,
    extra: now.shipping + later.shipping - once.shipping,
    balance: d.budget === null ? null : d.budget - now.total,
  }
}
function bagComparison(s: State, cart: Cart, coupon: boolean) {
  const current = quote(s.cart, s.db, s.stores, coupon)
  const after = quote(cart, s.db, s.stores, coupon)
  const makers = after.map((p) => {
    const prev = current.find((old) => old.s === p.s)
    const shipping = p.shipping - (prev?.shipping ?? 0)
    const discount = p.cut - (prev?.cut ?? 0)
    const increase = p.total - (prev?.total ?? 0)
    return {
      maker: p.s,
      increase,
      shipping,
      discount,
      goods: increase + discount - shipping,
      shared: !!prev && p.lines.some((v) => v.qty > (s.cart[key(v)] ?? 0)),
    }
  })
  const before = sum(current),
    total = sum(after)
  const blocked = after.flatMap((p) =>
    p.lines.filter((v) => !published(s, v) || !Number.isSafeInteger(v.qty) || v.qty <= 0 || v.stock < v.qty),
  )
  return { coupon, before, total, increase: total - before, makers, blocked, after }
}
export function reviewPhase(s: State, d: Schedule, phase: 'now' | 'later') {
  const ids = d.ids.filter((_, i) => d.steps[i] === phase)
  const q = boardQuote(s, ids)
  const rows = q.parts.flatMap((p) =>
    p.lines.map((v) => {
      const bag = s.cart[key(v)] || 0
      return {
        v,
        bag,
        missing: Math.max(0, v.qty - bag),
        blocked: !published(s, v) || v.stock < Math.max(bag, v.qty),
      }
    }),
  )
  const count = rows.reduce((n, r) => n + r.missing, 0)
  const next = { ...s.cart }
  for (const { v, missing } of rows) if (missing) next[key(v)] = (next[key(v)] || 0) + missing
  const actual = bagComparison(s, next, s.coupon),
    alternative = bagComparison(s, next, !s.coupon)
  const token = JSON.stringify([phase, d, s.cart, actual, alternative, s.stores, s.orders, s.designs])
  return { rows, count, token, ids, next, actual, alternative, allowed: count > 0 && !actual.blocked.length }
}
export function addPhase(s: State, d: Schedule, phase: 'now' | 'later', token: string) {
  const r = reviewPhase(s, d, phase)
  if (!r.allowed || r.token !== token) return false
  s.cart = r.next
  return true
}
