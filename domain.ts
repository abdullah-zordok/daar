export const rooms = [
  ['ركن القراءة', 'Reading nook'],
  ['مجلس الغروب', 'Sunset lounge'],
  ['مكتب منزلي', 'Home office'],
  ['غرفة الطعام', 'Dining room'],
  ['مدخل الدار', 'The entryway'],
  ['ركن الفطور', 'Breakfast nook'],
]
export const shops = [
  ['نسيج', 'Naseej'],
  ['وهج', 'Wahaj'],
  ['عرق الخشب', 'Woodgrain'],
  ['طين', 'Teen'],
]
export const materials = [
  ['قماش', 'Fabric'],
  ['معدن', 'Metal'],
  ['جوز', 'Walnut'],
  ['حجر', 'Stone'],
  ['فخار', 'Clay'],
]
export const steps = [
  ['مؤكد', 'Confirmed'],
  ['قيد التجهيز', 'Preparing'],
  ['تم الشحن', 'Shipped'],
  ['تم الاستلام', 'Delivered'],
  ['طلب إرجاع', 'Return requested'],
  ['تم الإرجاع', 'Returned'],
  ['رُفض الإرجاع', 'Return declined'],
]
export type Item = {
  id: number
  p: number
  s: number
  name: string[]
  w: number
  d: number
  h: number
  price: number
  stock: number
  stockRevision?: number
  m: number
  color: string
  days: number
  model?: number
  rug?: boolean
}
export type Pin = { u: number; v: number; variantId: number }
const rows: [string, string, number, number, number, number, number, number, string, number, number][] = [
  ['كرسي سَكَن', 'Sakan armchair', 0, 1290, 94, 86, 78, 0, '#385441', 0.38, 0.61],
  ['مصباح قمر', 'Qamar floor lamp', 1, 420, 38, 38, 158, 1, '#a43722', 0.705, 0.25],
  ['خزانة ضلع', 'Ribbed sideboard', 2, 2150, 142, 44, 66, 2, '#845138', 0.887, 0.62],
  ['أريكة أفق', 'Horizon sofa', 0, 3890, 240, 90, 80, 0, '#97432b', 0.29, 0.61],
  ['طاولة مدار', 'Orbit coffee table', 3, 980, 96, 96, 35, 3, '#494744', 0.54, 0.79],
  ['حوض زيتون', 'Olive planter', 3, 290, 50, 50, 62, 4, '#54483d', 0.91, 0.62],
  ['مكتب خط', 'Line desk', 2, 1950, 160, 72, 75, 2, '#915e40', 0.24, 0.56],
  ['كرسي عمل', 'Work chair', 0, 890, 60, 60, 108, 0, '#305142', 0.58, 0.47],
  ['مصباح نقطة', 'Dot lamp', 1, 240, 21, 21, 45, 1, '#ad4535', 0.84, 0.36],
  ['طاولة لَمّة', 'Gather table', 2, 2790, 185, 95, 78, 2, '#935937', 0.41, 0.57],
  ['كرسي ظل', 'Shade chair', 2, 620, 52, 54, 83, 2, '#343533', 0.86, 0.71],
  ['ثريّا غصن', 'Branch pendant', 1, 560, 58, 58, 25, 1, '#395342', 0.5, 0.18],
  ['مقعد عَتَبة', 'Ataba bench', 0, 1150, 144, 44, 45, 0, '#ac4720', 0.49, 0.66],
  ['علّاقة فرع', 'Faraa coat stand', 1, 390, 42, 42, 174, 1, '#232625', 0.831, 0.372],
  ['طاولة جَرّة', 'Jarra side table', 3, 450, 36, 36, 46, 4, '#34462b', 0.165, 0.744],
  ['طاولة ضُحى', 'Duha table', 2, 1890, 110, 110, 75, 2, '#915336', 0.44, 0.553],
  ['كرسي وَرَق', 'Waraq chair', 0, 690, 58, 56, 81, 0, '#10503b', 0.781, 0.66],
  ['معلّقة شَفَق', 'Shafaq pendant', 1, 480, 62, 62, 22, 1, '#b02817', 0.47, 0.213],
]
export const pins: Pin[] = rows.map((r, p) => ({ u: r[9], v: r[10], variantId: p * 2 }))
export const catalog: Item[] = rows.flatMap(([ar, en, s, price, w, d, h, m, color], p) =>
  [0, 1].map((k) => ({
    id: p * 2 + k,
    p,
    s,
    name: [ar, en],
    w: w + k * 8,
    d: d + k * 8,
    h,
    m,
    color,
    // The larger size costs about an eighth more, rounded to ten riyals.
    price: (price + k * Math.max(20, Math.round((price * 0.12) / 10) * 10)) * 100,
    stock: p === 11 && k ? 0 : 6 + k,
    days: s + 3,
  })),
)
// Prices and delivery of the first demo, in riyals. Saved copies still at these values move to today's.
export const firstPrices = [120, 80, 340, 690, 245, 75, 470, 220, 65, 580, 135, 170, 295, 145, 115, 430, 210, 155]
export const firstShipping = [1500, 1000, 2000, 1200]
export const shippingRates = [9500, 4500, 12000, 6000]
/** Bring untouched demo prices up to date. A price the seller edited, and every past order, stays as it was. */
export function reprice(s: State): State {
  const stale = (v: Item) => {
    const today = catalog[v.id]?.price
    return today !== undefined && v.price !== today && v.price === firstPrices[v.p] * 100 + (v.id % 2) * 2500
  }
  const cheap = (fee: number, i: number) => fee !== shippingRates[i] && fee === firstShipping[i]
  if (!s.db.some(stale) && !s.stores.some((t, i) => cheap(t.shipping, i))) return s
  return {
    ...s,
    db: s.db.map((v) => (stale(v) ? { ...v, price: catalog[v.id].price } : v)),
    stores: s.stores.map((t, i) => (cheap(t.shipping, i) ? { ...t, shipping: shippingRates[i] } : t)),
  }
}
export type Place = { id: number; x: number; z: number; a: number }
export type Opening = {
  kind: 'door' | 'window'
  wall: 'top' | 'right' | 'bottom' | 'left'
  offset: number
  width: number
  reverse: boolean
}
export type Plan = {
  openings?: Opening[]
  w: number
  d: number
  floor: string
  budget?: number
  items: Place[]
}
export const empty = (): Plan => ({ w: 400, d: 320, floor: '#e2e5e4', items: [] })
export function box(t: Place, db = catalog) {
  const { w, d } = db[t.id]
  return t.a % 180 ? { w: d, d: w } : { w, d }
}
export function fit(t: Place, plan: Plan, db = catalog) {
  const { w, d } = box(t, db)
  if (w > plan.w || d > plan.d) return null
  return { ...t, x: Math.max(0, Math.min(plan.w - w, t.x)), z: Math.max(0, Math.min(plan.d - d, t.z)) }
}
export function overlap(plan: Plan, db = catalog) {
  return plan.items.some((t, i) =>
    plan.items.slice(i + 1).some((q) => {
      if (supports(t, q, db) || supports(q, t, db)) return false
      if ([t, q].some((v) => [11, 17].includes(model(db[v.id])))) return false
      const a = box(t, db),
        b = box(q, db)
      return t.x < q.x + b.w && q.x < t.x + a.w && t.z < q.z + b.d && q.z < t.z + a.d
    }),
  )
}
export type Cart = Record<string, number>
export const key = (v: Item) => v.s + '-' + v.id
export type Shop = { shipping: number; rate: number; discount: number; visible: boolean }
export function quote(cart: Cart, db: Item[], stores: Shop[], coupon: boolean) {
  return stores.flatMap(({ shipping, rate, discount, visible }, s) => {
    const lines = db.filter((v) => v.s === s && cart[key(v)]).map((v) => ({ ...v, qty: cart[key(v)] }))
    if (!lines.length) return []
    const subtotal = lines.reduce((a, v) => a + v.price * v.qty, 0)
    const cut = coupon ? Math.round((subtotal * discount) / 100) : 0
    return [
      {
        s,
        lines,
        shipping,
        cut,
        fee: Math.round(((subtotal - cut) * rate) / 100),
        total: subtotal - cut + shipping,
        step: 0,
        review: 0,
        available:
          visible && lines.every((v) => v.stock >= v.qty && Number.isSafeInteger(v.qty) && v.qty > 0),
      },
    ]
  })
}
export type Shipment = ReturnType<typeof quote>[number] & { returns?: import('./returns').Claim[] }
export type Order = { id: number; date: number; parts: Shipment[]; arrival?: import('./arrival').Arrival }
export const sum = (parts: Order['parts']) => parts.reduce((a, p) => a + p.total, 0)
export function initial() {
  return {
    version: 3,
    points: structuredClone(pins),
    boards: [] as Furnishing[],
    designs: [] as { name: string; plan: Plan; schedule?: import("./stages").Schedule }[],
    reviews: {} as Record<
      number,
      { status: 'pending' | 'approved' | 'rejected'; reason: string; image?: Blob }
    >,
    collections: [] as { name: string; ids: number[] }[],
    en: false,
    db: structuredClone(catalog),
    stores: shops.map((_, s) => ({
      shipping: shippingRates[s],
      rate: 8,
      discount: 0,
      visible: true,
    })),
    cart: {} as Cart,
    coupon: false,
    orders: [] as Order[],
    plan: empty(),
    saved: [] as number[],
    follow: [] as number[],
    compare: [] as number[],
    liked: [] as number[],
    hidden: [] as number[],
    log: [] as string[],
    messages: [] as { id: number; seller: boolean }[],
    covers: [0, 1, 2, 3, 4, 5],
    photos: {} as Record<number, string>,
  }
}
export type State = ReturnType<typeof initial> & {home?: import('./homePlan').House}
export function confirmOrder(state: State, arrival?: Order['arrival']) {
  const parts = quote(state.cart, state.db, state.stores, state.coupon)
  if (!parts.length || parts.some((p) => !p.available || p.lines.some((v) => !published(state, v))))
    return false
  for (const part of parts) for (const v of part.lines) {
    const item=state.db[v.id]
    item.stock-=v.qty
    item.stockRevision=(item.stockRevision??0)+1
  }
  state.orders.unshift({ id: 1001 + state.orders.length, date: Date.now(), parts, ...(arrival && { arrival }) })
  state.cart = {}
  state.coupon = false
  return true
}

export const model = (v: Item) => v.model ?? v.p
export function published(s: State, v: Item) {
  return (
    s.stores[v.s].visible &&
    !s.hidden.includes(v.p) &&
    (v.model === undefined || s.reviews[v.p]?.status === 'approved')
  )
}
export function composeRoom(s: State, r: number): Plan {
  const layouts = [
    [
      [58, 102, 0],
      [162, 72, 0],
      [212, 50, 0],
    ],
    [
      [47, 52, 0],
      [120, 176, 0],
      [306, 54, 0],
    ],
    [
      [110, 100, 0],
      [160, 189, 180],
      [233, 117, 0],
    ],
    [
      [108, 108, 0],
      [302, 126, 90],
      [172, 126, 0],
    ],
    [
      [128, 100, 0],
      [292, 94, 0],
      [74, 106, 0],
    ],
    [
      [111, 101, 0],
      [248, 128, 90],
      [135, 125, 0],
    ],
  ]
  const items = layouts[r]
    .map(([x, z, a], i) => ({ id: 6 * r + 2 * i, x, z, a }))
    .filter((t) => published(s, s.db[t.id]))
  return { ...empty(), items }
}
export function saveDesign(s: State, name: string, plan: Plan) {
  name = name.trim()
  if (
    !name ||
    name.length > 50 ||
    s.designs.some((d) => d.name.toLowerCase() === name.toLowerCase()) ||
    (!plan.items.length && !plan.openings?.length) ||
    !validOpenings(plan)
  )
    return false
  s.designs.unshift({ name, plan: structuredClone(plan) })
  return true
}
export function submitProduct(s: State, seller: number, pair: Item[], image?: Blob, revision?: number) {
  const p = revision ?? s.db.length / 2
  if (revision !== undefined && (s.reviews[p]?.status !== 'rejected' || s.db[p * 2]?.s !== seller))
    return false
  if (
    !s.stores[seller] ||
    pair.length !== 2 ||
    pair.some(
      (v) =>
        v.model === undefined ||
        !catalog[v.model * 2] ||
        v.name.length !== 2 ||
        v.name.some((str) => !str.trim()) ||
        ![v.w, v.d, v.h, v.price, v.stock].every(Number.isSafeInteger) ||
        Math.min(v.w, v.d, v.h, v.price) < 1 ||
        v.stock < 0,
    )
  )
    return false
  if (pair.every((v) => v.w === pair[0].w && v.h === pair[0].h && v.d === pair[0].d)) return false
  s.db.splice(p * 2, 2, ...pair.map((v, k) => ({ ...v, p, s: seller, id: p * 2 + k })))
  s.reviews[p] = { status: 'pending', reason: '', image: image ?? s.reviews[p]?.image }
  return true
}
export function review(s: State, p: number, approved: boolean, reason = '') {
  const entry = s.reviews[p]
  if (!entry || entry.status !== 'pending' || (!approved && !reason.trim())) return false
  entry.status = approved ? 'approved' : 'rejected'
  entry.reason = approved ? '' : reason.trim().slice(0, 160)
  s.log.unshift(s.db[p * 2].name[+s.en] + ' · ' + (approved ? (s.en ? 'Approved' : 'معتمد') : entry.reason))
  return true
}
export function supports(base: Place, top: Place, db: Item[]) {
  if (model(db[top.id]) !== 8 || ![2, 6, 9, 14, 15].includes(model(db[base.id]))) return false
  const a = box(base, db),
    b = box(top, db)
  return top.x >= base.x && top.z >= base.z && top.x + b.w <= base.x + a.w && top.z + b.d <= base.z + a.d
}

// v2 stored seller-created items immediately after the 24 original variants.
// Work on a copy so references shared between the current plan and a saved design move once.
export function migrate(raw: State): State {
  if (raw.version === 3) return reprice(raw.boards === undefined ? { ...raw, boards: [] } : raw)
  if (![1, 2].includes(raw.version) || raw.db.length < 24 || raw.db.length % 2)
    throw Error('Unsupported sample')
  const s = { ...initial(), ...structuredClone(raw), version: 3 }
  const id = (i: number) => (i < 24 ? i : i + 12),
    pid = (p: number) => (p < 12 ? p : p + 6)
  const move = (v: Item) => ({ ...v, id: id(v.id), p: pid(v.p) })
  s.db = [...s.db.slice(0, 24), ...structuredClone(catalog.slice(24)), ...s.db.slice(24).map(move)]
  s.covers = [...s.covers, 4, 5]
  s.points = [...(raw.points ?? pins).slice(0, 12), ...structuredClone(pins.slice(12))]
  s.hidden = s.hidden.map(pid)
  s.saved = s.saved.map(id)
  s.compare = s.compare.map(id)
  s.collections = s.collections.map((c) => ({ ...c, ids: c.ids.map(id) }))
  s.messages = s.messages.map((m) => ({ ...m, id: id(m.id) }))
  s.reviews = Object.fromEntries(Object.entries(s.reviews).map(([p, v]) => [pid(+p), v]))
  s.photos = Object.fromEntries(Object.entries(s.photos).map(([i, url]) => [id(+i), url]))
  s.cart = Object.fromEntries(
    Object.entries(s.cart).map(([k, n]) => {
      const [seller, i] = k.split('-')
      return [seller + '-' + id(+i), n]
    }),
  )
  const remap = (p: Plan) => ({ ...p, items: p.items.map((q) => ({ ...q, id: id(q.id) })) })
  s.plan = remap(s.plan)
  s.designs = s.designs.map((d) => ({ ...d, plan: remap(d.plan) }))
  for (const order of s.orders)
    for (const part of order.parts) part.lines = part.lines.map((v) => ({ ...move(v), qty: v.qty }))
  return reprice(s)
}

export function estimate(s: State, plan: Plan) {
  const lines: Cart = {}
  for (const q of plan.items) {
    const k = key(s.db[q.id])
    lines[k] = (lines[k] || 0) + 1
  }
  const parts = quote(lines, s.db, s.stores, false)
  const shipping = parts.reduce((a, p) => a + p.shipping, 0),
    total = sum(parts)
  return { shipping, total, cost: total - shipping, shipments: parts.length }
}
const families = [[0, 3, 7, 10, 12, 16], [1, 8], [11, 17], [4, 6, 9, 14, 15], [2, 13], [5]]
export function replacements(s: State, plan: Plan, index: number) {
  const current = plan.items[index]
  if (!current) return []
  const from = s.db[current.id],
    family = families.find((group) => group.includes(model(from))) ?? [model(from)]
  const a = box(current, s.db)
  return s.db
    .filter((v) => v.id !== from.id && published(s, v) && family.includes(model(v)))
    .map((v) => {
      const t = { ...current, id: v.id },
        b = box(t, s.db)
      t.x += Math.round((a.w - b.w) / 2)
      t.z += Math.round((a.d - b.d) / 2)
      const next = { ...plan, items: plan.items.map((q, i) => (i === index ? t : q)) }
      const after = estimate(s, next),
        inside = t.x >= 0 && t.z >= 0 && t.x + b.w <= plan.w && t.z + b.d <= plan.d
      const conflict = next.items.some((q, i) => i !== index && overlap({ ...plan, items: [q, t] }, s.db))
      const available = next.items.filter((q) => q.id === v.id).length <= v.stock
      const affordable = plan.budget === undefined || after.cost <= plan.budget
      const blocked = obstructions(next, s.db).some((hit) => hit.item === index)
      const allowed = inside && !conflict && available && !blocked
      const score = (allowed ? 0 : 8) + (affordable ? 0 : 4) + (v.p === from.p ? 1 : 0)
      return { v, next, after, inside, conflict, blocked, available, affordable, allowed, score }
    })
    .sort((a, b) => a.score - b.score || a.after.total - b.after.total)
}

// Local opening axes: u runs from the hinge along the closed leaf, v points into the room.
// Wall offsets always start at the left or top edge, independent of the UI language.
export function openingFrame(plan: Plan, o: Opening) {
  const horizontal = o.wall === 'top' || o.wall === 'bottom'
  const hinge = o.offset + (o.reverse ? o.width : 0),
    sign = o.reverse ? -1 : 1
  const x = horizontal ? hinge : o.wall === 'left' ? 0 : plan.w
  const z = horizontal ? (o.wall === 'top' ? 0 : plan.d) : hinge
  const ux = horizontal ? sign : 0,
    uz = horizontal ? 0 : sign
  const vx = horizontal ? 0 : o.wall === 'left' ? 1 : -1,
    vz = horizontal ? (o.wall === 'top' ? 1 : -1) : 0
  return {
    x,
    z,
    ux,
    uz,
    vx,
    vz,
    horizontal,
    length: horizontal ? plan.w : plan.d,
    depth: horizontal ? plan.d : plan.w,
  }
}
export function validOpenings(plan: Plan) {
  if (plan.openings === undefined) return true
  const entries = plan.openings
  return (
    Array.isArray(entries) &&
    entries.every((o, i) => {
      if (
        !o ||
        !['door', 'window'].includes(o.kind) ||
        !['top', 'right', 'bottom', 'left'].includes(o.wall) ||
        typeof o.reverse !== 'boolean'
      )
        return false
      const { length, depth } = openingFrame(plan, o)
      return (
        Number.isInteger(o.width) &&
        Number.isInteger(o.offset) &&
        o.offset >= 0 &&
        o.width >= 20 &&
        o.offset + o.width <= length &&
        (o.kind === 'window' || o.width <= depth) &&
        !entries
          .slice(0, i)
          .some((q) => q.wall === o.wall && q.offset < o.offset + o.width && o.offset < q.offset + q.width)
      )
    })
  )
}
export function addOpening(plan: Plan, kind: Opening['kind']): Plan | null {
  const walls: Opening['wall'][] =
    kind === 'door' ? ['top', 'bottom', 'right', 'left'] : ['left', 'right', 'bottom', 'top']
  for (const wall of walls) {
    const o: Opening = { kind, wall, width: kind === 'door' ? 90 : 120, offset: 0, reverse: false }
    const { length } = openingFrame(plan, o)
    o.width = Math.min(o.width, length)
    const offsets = [
      Math.min(length - o.width, kind === 'door' ? 30 : Math.round((length - o.width) / 2)),
      0,
      ...(plan.openings ?? []).filter((q) => q.wall === wall).map((q) => q.offset + q.width),
    ]
    for (const offset of offsets) {
      const next = { ...plan, openings: [...(plan.openings ?? []), { ...o, offset }] }
      if (validOpenings(next)) return next
    }
  }
  return null
}
export function blocksDoor(plan: Plan, o: Opening, t: Place, db = catalog) {
  if (o.kind !== 'door' || [11, 17].includes(model(db[t.id]))) return false
  return doorIntersects(plan,o,t,box(t,db))
}
export function doorIntersects(plan:Plan,o:Opening,t:Pick<Place,'x'|'z'>,{w,d}:{w:number,d:number}){
  if(o.kind!=='door')return false
  const f = openingFrame(plan, o)
  const dx = t.x + w / 2 - f.x,
    dz = t.z + d / 2 - f.z
  const u = dx * f.ux + dz * f.uz,
    v = dx * f.vx + dz * f.vz
  const halfU = (f.horizontal ? w : d) / 2,
    halfV = (f.horizontal ? d : w) / 2
  if (u + halfU <= 0 || v + halfV <= 0) return false
  // Distance to nearest point in the rectangle clipped to the positive quadrant.
  return Math.max(0, u - halfU) ** 2 + Math.max(0, v - halfV) ** 2 < o.width ** 2
}
export function obstructions(plan: Plan, db = catalog) {
  return (plan.openings ?? []).flatMap((o, door) =>
    plan.items.flatMap((t, item) => (blocksDoor(plan, o, t, db) ? [{ door, item }] : [])),
  )
}
export function clearPath(plan: Plan, index: number, db = catalog): Plan | null {
  const t = plan.items[index]
  if (!t) return null
  const { w, d } = box(t, db)
  let best: Place | undefined,
    distance = Infinity
  const others = plan.items.filter((_, i) => i !== index)
  for (let x = 0; x <= plan.w - w; x += 5)
    for (let z = 0; z <= plan.d - d; z += 5) {
      const delta = (x - t.x) ** 2 + (z - t.z) ** 2
      if (delta >= distance) continue
      const q = { ...t, x, z }
      if (plan.openings?.some((o) => blocksDoor(plan, o, q, db))) continue
      if (others.some((r) => overlap({ ...plan, items: [r, q] }, db))) continue
      best = q
      distance = delta
    }
  return best ? { ...plan, items: plan.items.map((item, i) => (i === index ? best! : item)) } : null
}

export type Furnishing = {
  id: number
  name: string
  tone: 'paper' | 'mist' | 'ink'
  ids: number[]
  prices: number[]
  shipping: number
}
export function validBoards(s: State) {
  return (
    Array.isArray(s.boards) &&
    new Set(s.boards.map((b) => b.id)).size === s.boards.length &&
    s.boards.every(
      (b) =>
        Number.isSafeInteger(b.id) &&
        b.id > 0 &&
        typeof b.name === 'string' &&
        b.name.trim() &&
        ['paper', 'mist', 'ink'].includes(b.tone) &&
        Array.isArray(b.ids) &&
        b.ids.length &&
        b.ids.every((i) => Number.isSafeInteger(i) && s.db[i]) &&
        Array.isArray(b.prices) &&
        b.ids.length === b.prices.length &&
        b.prices.every((n) => Number.isSafeInteger(n) && n >= 0) &&
        Number.isSafeInteger(b.shipping) &&
        b.shipping >= 0,
    )
  )
}
export function boardQuote(s: State, ids: number[]) {
  const cart: Cart = {}
  for (const id of ids) {
    const k = key(s.db[id])
    cart[k] = (cart[k] || 0) + 1
  }
  const parts = quote(cart, s.db, s.stores, false)
  const unavailable = ids.filter((id) => !published(s, s.db[id]) || s.db[id].stock < cart[key(s.db[id])])
  const shipping = parts.reduce((n, p) => n + p.shipping, 0)
  const total = sum(parts)
  return { cart, unavailable, shipping, total, cost: total - shipping, parts }
}
export function saveBoard(s: State, name: string, ids: number[], tone: Furnishing['tone'], id = 0) {
  const old = s.boards.find((b) => b.id === id)
  if (
    !name.trim() ||
    name.trim().length > 60 ||
    !ids.length ||
    ids.some((i) => !s.db[i]) ||
    (id && !old) ||
    s.boards.some((b) => b.id !== id && b.name.toLowerCase() === name.trim().toLowerCase())
  )
    return null
  const board: Furnishing = {
    id: old?.id ?? Math.max(0, ...s.boards.map((b) => b.id)) + 1,
    name: name.trim(),
    tone,
    ids: [...ids],
    prices: ids.map((i) => s.db[i].price),
    shipping: boardQuote(s, ids).shipping,
  }
  if (old) s.boards[s.boards.indexOf(old)] = board
  else s.boards.unshift(board)
  return board
}
export function boardBag(s: State, ids: number[]) {
  const { cart, unavailable } = boardQuote(s, ids)
  if (!ids.length || unavailable.length) return false
  const next = { ...s.cart }
  for (const k in cart) next[k] = Math.max(next[k] || 0, cart[k])
  s.cart = next
  return true
}
export function boardOptions(s: State, ids: number[], index: number) {
  const from = s.db[ids[index]]
  if (!from) return []
  const group = families.find((g) => g.includes(model(from))) ?? [model(from)]
  return s.db
    .filter((v) => v.id !== from.id && published(s, v) && group.includes(model(v)))
    .map((v) => {
      const next = ids.map((id, i) => (index === i ? v.id : id))
      const after = boardQuote(s, next)
      return { v, next, after, available: !after.unavailable.includes(v.id) }
    })
    .sort((a, b) => Number(b.available) - Number(a.available) || a.after.total - b.after.total)
}
