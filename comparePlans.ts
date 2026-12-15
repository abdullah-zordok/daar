import { boardQuote, published, type Plan, type State } from './domain.ts'

function locations(plan: Plan, id: number) {
  const counts = new Map<string, number>()
  for (const p of plan.items) {
    if (p.id !== id) continue
    const key = [p.x, p.z, ((p.a % 360) + 360) % 360].join(':')
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

export function comparePlans(s: State, a: Plan, b: Plan) {
  const plans = [a, b]
  const quotes = plans.map((p) =>
    boardQuote(
      s,
      p.items.map((t) => t.id),
    ),
  )
  const variants = [...new Set(plans.flatMap((p) => p.items.map((t) => t.id)))]
    .sort((m, n) => m - n)
    .map((id) => {
      const v = s.db[id]
      const counts = plans.map((p) => p.items.filter((t) => t.id === id).length)
      const delta = counts[1] - counts[0]
      const first = locations(a, id),
        second = locations(b, id)
      let stationary = 0
      for (const [key, qty] of first) stationary += Math.min(qty, second.get(key) ?? 0)
      const kept = Math.min(...counts)
      const available = published(s, v) ? v.stock : 0
      const short = counts.map((n) => Math.max(0, n - available))
      return { v, counts, delta, kept, moved: kept - stationary, short, cost: delta * v.price }
    })
  const makers = s.stores.flatMap((_, id) => {
    const sides = quotes.map((q) => q.parts.find((p) => p.s === id))
    if (!sides.some(Boolean)) return []
    const goods = sides.map((p) => (p ? p.total - p.shipping : 0))
    const shipping = sides.map((p) => p?.shipping ?? 0)
    const goodsDelta = goods[1] - goods[0],
      shippingDelta = shipping[1] - shipping[0]
    return [{ id, goods, shipping, goodsDelta, shippingDelta, totalDelta: goodsDelta + shippingDelta }]
  })
  const openings = (p: Plan) =>
    (p.openings ?? [])
      .map((o) => [o.wall, o.kind, o.width, o.offset, o.reverse].join(':'))
      .sort()
      .join('|')
  const sameLayout =
    a.w === b.w && a.d === b.d && openings(a) === openings(b) && variants.every((r) => !r.moved && !r.delta)
  return {
    quotes,
    variants,
    makers,
    sameLayout,
    width: Math.max(a.w, b.w),
    depth: Math.max(a.d, b.d),
    total: quotes[1].total - quotes[0].total,
  }
}
