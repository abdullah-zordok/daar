import { z } from 'zod'
import {
  catalog,
  initial,
  pins,
  shops,
  rooms,
  firstShipping,
  key,
  quote,
  sum,
  fit,
  validBoards,
  validOpenings,
  type State,
  type Shipment,
} from '../domain.ts'
import { validReturns, claimValue, retained } from '../returns.ts'
import { snapshot } from '../snapshot.ts'
import { validArrival } from '../arrival.ts'

const nat = z.int().nonnegative(),
  pos = z.int().positive(),
  qty = pos.max(999),
  label = z.string().max(100)
const item = z.object({
  id: nat,
  p: nat,
  s: nat.max(3),
  name: z.array(label).length(2),
  w: pos.max(500),
  h: pos.max(500),
  d: pos.max(500),
  price: pos.max(10000000),
  stock: nat.max(999),
  stockRevision: nat.optional(),
  m: nat.max(4),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  days: pos.max(365),
  model: nat.max(pins.length - 1).optional(),
  rug: z.boolean().optional(),
})
const plan = z.object({
  w: pos.min(100).max(900),
  d: pos.min(100).max(900),
  floor: item.shape.color,
  budget: nat.optional(),
  items: z.array(z.object({ id: nat, x: nat, z: nat, a: z.int().multipleOf(90) })),
  openings: z
    .array(
      z.object({
        kind: z.enum(['window', 'door']),
        wall: z.enum(['left', 'right', 'top', 'bottom']),
        offset: nat,
        width: pos,
        reverse: z.boolean(),
      }),
    )
    .optional(),
})
const claim = z.object({
  id: nat,
  qty,
  reason: nat.max(4),
  status: z.enum(['pending', 'approved', 'received', 'declined']),
  note: z.string().max(160).optional(),
  good: nat.optional(),
  units: z.array(qty).optional(),
})
const shipment = z.object({
  s: nat.max(3),
  lines: z.array(item.extend({ qty })).min(1),
  shipping: nat,
  fee: nat,
  cut: nat,
  total: nat,
  step: nat.max(6),
  review: nat.max(5),
  available: z.literal(true),
  returns: z.array(claim).max(200).optional(),
})
const ids = z.array(nat),
  flag = z.boolean()
const schedule = z.object({
  layout: z.string(),
  market: z.string(),
  ids,
  steps: z.array(z.enum(['owned', 'now', 'later'])),
  budget: nat.nullable(),
  fixed: z.array(flag).optional(),
  links: z
    .array(z.object({ key: z.string().max(100), previous: z.enum(['now', 'later']) }).nullable())
    .optional(),
})
const schema = z.object({
  version: z.literal(3),
  db: z.array(item).min(catalog.length),
  en: flag,
  coupon: flag,
  stores: z
    .array(z.object({ shipping: nat, rate: nat.max(100), discount: nat.max(80), visible: flag }))
    .length(4),
  points: z
    .array(z.object({ variantId: nat, u: z.number().min(0).max(1), v: z.number().min(0).max(1) }))
    .length(pins.length),
  cart: z.record(z.string().regex(/^\d+-\d+$/), qty),
  orders: z.array(z.object({
    id: pos,
    date: nat,
    parts: z.array(shipment).min(1).max(4),
    arrival: z.object({ city: nat, day: nat, slot: nat }).optional(),
  })),
  reviews: z.record(
    z.string().regex(/^\d+$/),
    z.object({ status: z.enum(['approved', 'pending', 'rejected']), reason: z.string() }),
  ),
  saved: ids,
  follow: ids,
  liked: ids,
  compare: ids,
  hidden: ids,
  covers: ids,
  plan,
  collections: z.array(z.object({ name: label, ids })),
  boards: z.array(
    z.object({
      id: pos,
      name: label,
      tone: z.enum(['paper', 'mist', 'ink']),
      ids,
      prices: z.array(nat),
      shipping: nat,
    }),
  ),
  designs: z.array(z.object({ name: label, plan, schedule: schedule.optional() })),
})
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg)
}
function unique(a: number[], max = Infinity) {
  check(new Set(a).size === a.length && a.every((i) => i < max), 'Duplicate or unknown ID')
}
function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b)
}
function historic(p: Shipment) {
  return [p.s, p.lines, p.shipping, p.total, p.fee, p.cut]
}
function rate(base: number, value: number, max: number) {
  for (let i = 0; i <= max; i++) if (Math.round((base * i) / 100) === value) return true
  return false
}
function parse(input: unknown): State {
  const raw = JSON.stringify(input)
  check(raw && new TextEncoder().encode(raw).length <= 524288, 'Snapshot too large')
  const s = { ...initial(), ...schema.parse(input) }
  return JSON.parse(JSON.stringify(snapshot(s)))
}
export function project(
  input: unknown,
  previous: unknown | null,
): { state: unknown; tables: Record<string, unknown[]> } {
  const s = parse(input),
    prev = previous === null ? null : parse(previous)
  const base = initial(),
    db = s.db
  check(db.length % 2 === 0 && db.length >= (prev?.db.length ?? 0), 'Invalid catalog')
  db.forEach((v, i) => {
    const original = catalog[i]
    check(v.id === i && v.p === Math.floor(i / 2) && v.s === db[v.p * 2].s, 'Invalid product identity')
    if (original)
      check(
        v.s === original.s &&
          v.model === undefined &&
          v.w === original.w &&
          v.d === original.d &&
          v.h === original.h,
        'Invalid built-in variant',
      )
    else check(v.model !== undefined && s.reviews[v.p], 'Missing listing')
  })
  // Copies saved before the delivery rates changed remain valid.
  const shippingOk = (fee: number, i: number) => fee === base.stores[i].shipping || fee === firstShipping[i]
  s.stores.forEach((t, i) => check(shippingOk(t.shipping, i), 'Shipping mismatch'))
  check(
    s.points.every((p, i) => p.variantId === pins[i].variantId) &&
      s.covers.length === rooms.length &&
      validBoards(s),
    'Invalid room data',
  )
  unique(s.covers, rooms.length)
  unique(s.hidden, db.length / 2)
  unique(s.follow, 4)
  unique(s.liked, rooms.length)
  for (const list of [s.saved, s.compare, ...s.collections.map((c) => c.ids)]) unique(list, db.length)
  for (const d of [s.plan, ...s.designs.map((d) => d.plan)]) {
    check(validOpenings(d) && d.items.every((t) => db[t.id] && same(fit(t, d, db), t)), 'Invalid floor plan')
  }
  const carts = Object.entries(s.cart).map(([k, qty]) => {
    const v = db[Number(k.split('-')[1])]
    check(v && key(v) === k, 'Invalid cart line')
    return { product: v.id, seller: v.s, qty, short: Math.max(0, qty - v.stock), subtotal: qty * v.price }
  })
  const orders: unknown[] = [],
    order_items: unknown[] = [],
    returns: unknown[] = []
  const moves = db.map(() => ({ sold: 0, restocked: 0, count: 0 }))
  const history = new Map(prev?.orders.map((o) => [o.id, o]))
  unique(s.orders.map((o) => o.id))
  check(s.orders.length >= history.size, 'Missing order')
  for (const [i, o] of s.orders.entries()) {
    check(o.id === 1000 + s.orders.length - i, 'Invalid order sequence')
    const old = history.get(o.id)
    check(validArrival(o.arrival), 'Invalid delivery')
    if (old)
      check(
        old.date === o.date && old.parts.length === o.parts.length && same(old.arrival, o.arrival),
        'Changed order',
      )
    unique(o.parts.map((p) => p.s))
    for (const p of o.parts) {
      const prior = old?.parts.find((t) => t.s === p.s)
      if (old)
        check(
          prior &&
            same(historic(prior), historic(p)) &&
            (p.step >= prior.step || (prior.step === 4 && p.step === 3)),
          'Changed shipment',
        )
      unique(p.lines.map((v) => v.id))
      let gross = 0
      for (const v of p.lines) {
        check(db[v.id]?.s === p.s && v.s === p.s && v.p === db[v.id].p && v.qty <= v.stock, 'Invalid sale')
        gross += v.price * v.qty
        if (!old) {
          moves[v.id].sold += v.qty
          moves[v.id].count++
        }
        order_items.push({
          order: o.id,
          seller: p.s,
          product: v.id,
          qty: v.qty,
          price: v.price,
          subtotal: v.qty * v.price,
        })
      }
      check(
        shippingOk(p.shipping, p.s) &&
          rate(gross, p.cut, 80) &&
          rate(gross - p.cut, p.fee, 100) &&
          p.total === gross - p.cut + p.shipping,
        'Invalid order totals',
      )
      check(validReturns(p) && (p.returns?.length ?? 0) >= (prior?.returns?.length ?? 0), 'Invalid returns')
      for (const [j, r] of (p.returns ?? []).entries()) {
        const was = prior?.returns?.[j]
        if (was) {
          const fixed = (a: typeof r) => [a.id, a.qty, a.reason, a.units]
          check(
            same(fixed(was), fixed(r)) &&
              (was.status === 'pending' ||
                (was.status === 'approved' && ['approved', 'received'].includes(r.status)) ||
                same(was, r)),
            'Changed return',
          )
        }
        if (r.good && was?.status !== 'received') {
          moves[r.id].restocked += r.good
          moves[r.id].count++
        }
        returns.push({ order: o.id, seller: p.s, ordinal: j, ...r, value: claimValue(p, r) })
      }
    }
    orders.push({
      id: o.id,
      date: o.date,
      total: sum(o.parts),
      shipments: o.parts.map((p) => ({
        seller: p.s,
        total: p.total,
        shipping: p.shipping,
        cut: p.cut,
        fee: p.fee,
        step: p.step,
        retained: retained(p),
      })),
    })
  }
  const inventory = db.map((v, i) => {
    const start = prev?.db[i] ?? catalog[i]
    const m = moves[i],
      revisions = (v.stockRevision ?? 0) - (start?.stockRevision ?? 0)
    const expected = (start?.stock ?? v.stock) - m.sold + m.restocked
    const adjustment = v.stock - expected
    if (start) {
      check(revisions >= m.count, 'Missing stock revision')
      check(!adjustment || revisions > m.count, 'Stock does not reconcile')
    }
    return { product: i, seller: v.s, onHand: v.stock, revision: v.stockRevision ?? 0, ...m, adjustment }
  })
  const tables = {
    products: db.map(({ stock, stockRevision, ...v }) => v),
    designers: s.stores.map((v, id) => ({ id, name: shops[id], ...v })),
    inventory,
    carts,
    favorites: [
      ...s.saved.map((id) => ({ kind: 'product', id })),
      ...s.follow.map((id) => ({ kind: 'designer', id })),
      ...s.liked.map((id) => ({ kind: 'room', id })),
      ...s.collections.map((c) => ({ kind: 'collection', ...c })),
    ],
    orders,
    order_items,
    returns,
    rooms: [
      { kind: 'working', plan: s.plan },
      ...s.designs.map((d) => ({ kind: 'design', ...d })),
      ...s.boards.map((b) => ({ kind: 'board', ...b })),
    ],
  }
  check(Object.values(tables).reduce((n, a) => n + a.length, 0) <= 2500, 'Too many rows')
  return {
    state: {
      ...s,
      summary: {
        orders: orders.length,
        cartTotal: sum(quote(s.cart, db, s.stores, s.coupon)),
        unavailable: carts.filter((c) => c.short).length,
        outOfStock: db.filter((v) => !v.stock).length,
      },
    },
    tables,
  }
}
