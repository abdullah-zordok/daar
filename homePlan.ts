import { fit, overlap, blocksDoor, quote, sum, key, type Cart, type State, type Plan } from './domain.ts'
import { prepare, type Phase, reviewPhase, addPhase, type Schedule } from './stages.ts'
import { marketKey } from './shipping.ts'
import { deliveries } from './receipts.ts'

export type Slot = { uid: string; phase: Phase; receipt?: string }
export type Room = { id: string; name: string; source: string; version: string; plan: Plan; slots: Slot[] }
export type House = { id: string; revision: number; rooms: Room[] }
const uid = () => crypto.randomUUID()
export function createHouse(): House {
  return { id: uid(), revision: 0, rooms: [] }
}
export function linkRoom(s: State, h: House, name: string, index: number, replace?: string): House {
  const design = s.designs[index] ?? (index === -1 ? { name: '', plan: s.plan, schedule: undefined } : null)
  if (
    !design ||
    !design.plan.items.length ||
    !name.trim() ||
    name.trim().length > 50 ||
    h.rooms.some((r) => r.id !== replace && r.name.toLowerCase() === name.trim().toLowerCase())
  )
    throw Error('room')
  const old = h.rooms.find((r) => r.id === replace)
  if (replace && !old) throw Error('unknown')
  const { value } = prepare(s, design.plan, design.schedule, index)
  const used = new Set(h.rooms.filter((r) => r !== old).flatMap((r) => r.slots.map((t) => t.receipt)))
  const free = new Set(old?.slots.map((_, i) => i))
  // Do not let a moved copy claim a receipt belonging to a later exact match.
  const matches = new Map<number, number>()
  for (const exact of [true, false]) {
    design.plan.items.forEach((t, i) => {
      if (matches.has(i)) return
      const j = [...free].find((n) => {
        const x = old!.plan.items[n]
        return x.id === t.id && (!exact || (x.x === t.x && x.z === t.z))
      })
      if (j !== undefined) {
        matches.set(i, j)
        free.delete(j)
      }
    })
  }
  const slots = value.ids.map((_, i) => {
    const j = matches.get(i)
    const prev = j === undefined ? undefined : old!.slots[j]
    const link = value.links?.[i]
    const receipt = prev?.receipt ?? (prev?.phase === 'owned' ? undefined : link?.key)
    if (receipt && used.has(receipt)) throw Error('linked')
    if (receipt) used.add(receipt)
    return { uid: prev?.uid ?? uid(), phase: prev?.phase ?? link?.previous ?? value.steps[i], receipt }
  })
  const room: Room = {
    id: old?.id ?? uid(),
    name: name.trim(),
    source: design.name,
    version: uid(),
    plan: structuredClone(design.plan),
    slots,
  }
  const next = { ...h, rooms: old ? h.rooms.map((r) => (r === old ? room : r)) : [...h.rooms, room] }
  const units = deliveries(s, 'home')
  slots.forEach(({ receipt }, i) => {
    if (!receipt) return
    const unit = units.find((u) => u.key === receipt)
    if (unit?.status === 'returned') return
    const problem = !unit ? 'size' : placement(s, room, i, unit.v)
    if (problem) throw new PlacementError(problem, next, room, i)
  })
  return next
}
export class PlacementError extends Error {
  plan: House
  room: Room
  index: number
  constructor(reason: string, plan: House, room: Room, index: number) {
    super(reason)
    this.plan = plan
    this.room = room
    this.index = index
  }
}
function placement(s: State, room: Room, i: number, v: State['db'][number]) {
  const target = s.db[room.plan.items[i].id]
  if (v.id !== target.id || v.w !== target.w || v.d !== target.d || v.h !== target.h) return 'size'
  return obstacle(s, room, i)
}
export function obstacle(s: State, r: Room, i: number) {
  const t = r.plan.items[i],
    q = fit(t, r.plan, s.db)
  if (!q || q.x !== t.x || q.z !== t.z) return 'size'
  if (r.plan.openings?.some((o) => blocksDoor(r.plan, o, t, s.db))) return 'door'
  if (r.plan.items.some((other, j) => i !== j && overlap({ ...r.plan, items: [t, other] }, s.db)))
    return 'overlap'
  return ''
}
export function needs(s: State, h: House) {
  const receipts = new Map(deliveries(s, 'home').map((u) => [u.key, u]))
  return h.rooms.flatMap((room) =>
    room.slots.map((slot, i) => {
      const v = s.db[room.plan.items[i].id],
        unit = slot.receipt ? receipts.get(slot.receipt) : undefined
      const phase =
        slot.receipt && (unit?.status === 'delivered' || unit?.status === 'held') ? 'owned' : slot.phase
      return { room, slot, i, v, phase, unit }
    }),
  )
}
export function cost(s: State, h: House) {
  const cart: Cart = {}
  for (const { phase, v } of needs(s, h)) if (phase === 'now') cart[key(v)] = (cart[key(v)] ?? 0) + 1
  const parts = quote(cart, s.db, s.stores, s.coupon)
  const shipping = parts.reduce((a, p) => a + p.shipping, 0),
    discount = parts.reduce((a, p) => a + p.cut, 0),
    total = sum(parts)
  const budget = h.rooms.every((r) => r.plan.budget !== undefined)
    ? h.rooms.reduce((a, r) => a + r.plan.budget!, 0)
    : null
  return { parts, shipping, discount, total, budget, goods: total + discount - shipping }
}
export function guard(s: State) {
  return JSON.stringify([s.home, s.plan, s.designs, s.db, s.hidden, s.stores, s.coupon, s.cart, s.orders])
}
export function writeHouse(s: State, token: string, h: House) {
  if (token !== guard(s)) return false
  s.home = { ...h, revision: (s.home?.revision ?? 0) + 1 }
  return true
}

export function purchase(s: State, h: House) {
  const rows = needs(s, h)
  const d: Schedule = {
    layout: h.id,
    market: '',
    ids: rows.map((x) => x.v.id),
    steps: rows.map((x) => x.phase),
    budget: cost(s, h).budget,
  }
  const review = reviewPhase(s, d, 'now')
  const bag = { ...s.cart }
  const pieces = rows.map((x) => {
    const k = key(x.v)
    const covered = x.phase === 'now' && bag[k] > 0
    if (covered) bag[k]--
    return { ...x, covered }
  })
  return { d, review, pieces, token: JSON.stringify([guard(s), marketKey(s, d)]) }
}
export function addHome(s: State, token: string) {
  if (!s.home) return false
  const { d, review, token: current } = purchase(s, s.home)
  return current === token && addPhase(s, d, 'now', review.token)
}
export function phaseChange(h: House, id: string, phase: Phase, s?: State) {
  const next = structuredClone(h)
  const slot = next.rooms.flatMap((r) => r.slots).find((x) => x.uid === id)
  if (!slot) throw Error('unavailable')
  if (slot.receipt) {
    const unit = s && deliveries(s, 'home').find((u) => u.key === slot.receipt)
    if (unit?.status !== 'returned') throw Error('unavailable')
    delete slot.receipt
  }
  slot.phase = phase
  return next
}

export function arrivals(s: State, h: House) {
  const rows = needs(s, h)
  return deliveries(s, 'home').map((u) => {
    const source = rows.find((x) => x.slot.receipt === u.key)
    return { ...u, source, canMove: u.status === 'delivered' && (!u.other || !!source) }
  })
}
export function moveUnit(s: State, h: House, receipt: string, to: string) {
  const u = arrivals(s, h).find((unit) => unit.key === receipt)
  const next = structuredClone(h)
  const rows = needs(s, next)
  const from = rows.find((x) => x.slot.receipt === receipt)
  const target = rows.find((x) => x.slot.uid === to)
  if (
    !u?.canMove ||
    !target ||
    from === target ||
    target.slot.phase === 'owned' ||
    (target.slot.receipt && target.unit?.status !== 'returned')
  )
    return { error: 'occupied' } as const
  const problem = placement(s, target.room, target.i, u.v)
  if (problem) return { error: problem } as const
  if (from) delete from.slot.receipt
  target.slot.receipt = receipt
  return { next, from, target } as const
}
