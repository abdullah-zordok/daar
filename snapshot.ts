import { initial, catalog, type State, type Item } from './domain.ts'

// Only marketplace data. Never copy local uploads, notes, messages or user labels.
export function snapshot(s: State) {
  const product = (v: Item) => ({ ...v, name: catalog[v.id]?.name ?? ['قطعة ' + v.p, 'Piece ' + v.p] })
  return {
    ...initial(),
    en: s.en,
    points: s.points,
    covers: s.covers,
    db: s.db.map(product),
    stores: s.stores,
    reviews: Object.fromEntries(
      Object.entries(s.reviews).map(([k, v]) => [k, { status: v.status, reason: '' }]),
    ),
    cart: s.cart,
    coupon: s.coupon,
    saved: s.saved,
    follow: s.follow,
    compare: s.compare,
    liked: s.liked,
    hidden: s.hidden,
    plan: s.plan,
    designs: s.designs.map(({ plan, schedule }, i) => ({ name: 'Room ' + (i + 1), plan, schedule })),
    boards: s.boards.map((b, i) => ({ ...b, name: 'Board ' + (i + 1) })),
    collections: s.collections.map(({ ids }, i) => ({ name: 'Collection ' + (i + 1), ids })),
    orders: s.orders.map((o) => ({
      ...o,
      parts: o.parts.map((p) => ({
        ...p,
        lines: p.lines.map((v) => ({ ...product(v), qty: v.qty })),
        returns: p.returns?.map((r) => ({ ...r, note: r.note ? 'Reviewed' : undefined })),
      })),
    })),
  }
}
