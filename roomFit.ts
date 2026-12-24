import { box, model, type Item, type Place, type Plan } from './domain.ts'
import { locate } from './trial.ts'

// Free floor a person needs in front of or around the piece, in centimetres.
const clear = [60, 0, 75, 60, 45, 0, 75, 75, 0, 75, 60, 0, 60, 45, 0, 75, 60, 0]
// Tables are used from every side, so they are judged from the middle of the room.
const centred = [4, 9, 15]
const hanging = [11, 17]

export type Fit = {
  plan: Plan
  verdict: 'roomy' | 'tight' | 'big'
  /** Free walking space left beside or in front of the piece. */
  gap: number
  need: number
  turned: boolean
  /** Share of the floor the piece covers, in percent. */
  share: number
}
/** Free floor around a placed piece, measured the way that kind of piece is used. */
export function gapOf(plan: Plan, t: Place, db: Item[]) {
  const { w, d } = box(t, db)
  const across = [t.x, plan.w - t.x - w],
    along = [t.z, plan.d - t.z - d]
  // A table needs a chair on two facing sides at least.
  if (centred.includes(model(db[t.id]))) return Math.round(Math.max(Math.min(...across), Math.min(...along)))
  // Everything else opens or is sat on from the front, which turns with the piece.
  const front = [along[1], across[0], along[0], across[1]]
  return Math.round(front[(((t.a / 90) % 4) + 4) % 4])
}
function rate(plan: Plan, t: Place, db: Item[]): Omit<Fit, 'plan'> {
  const v = db[t.id],
    need = clear[model(v)],
    gap = gapOf(plan, t, db)
  return {
    verdict: gap >= need ? 'roomy' : 'tight',
    gap,
    need,
    turned: t.a % 180 !== 0,
    share: hanging.includes(model(v)) ? 0 : Math.max(1, Math.round((v.w * v.d * 100) / (plan.w * plan.d))),
  }
}
/** Judge the piece where it stands now. */
export function rateAt(plan: Plan, db: Item[], index = plan.items.length - 1): Fit {
  return { plan, ...rate(plan, plan.items[index], db) }
}
/** Stand one piece in an empty w × d room: its back to a wall, or in the middle for tables and pendants. */
export function tryRoom(v: Item, w: number, d: number, db: Item[], floor = '#e2e5e4'): Fit {
  const base: Plan = { w, d, floor, items: [] }
  const middle = centred.includes(model(v)) || hanging.includes(model(v))
  const options = [0, 90].flatMap((a) => {
    const b = box({ id: v.id, x: 0, z: 0, a }, db)
    if (b.w > w || b.d > d) return []
    const t: Place = {
      id: v.id,
      a,
      // Turned a quarter, the back faces the right wall.
      x: middle || !a ? Math.round((w - b.w) / 2) : w - b.w,
      z: middle ? Math.round((d - b.d) / 2) : a ? Math.round((d - b.d) / 2) : 0,
    }
    return [rateAt({ ...base, items: [t] }, db)]
  })
  if (!options.length)
    return { plan: base, verdict: 'big', gap: 0, need: clear[model(v)], turned: false, share: 0 }
  // Keep it straight unless turning it is what makes the room work.
  return options.find((o) => o.verdict === 'roomy') ?? options.sort((a, b) => b.gap - a.gap)[0]
}
/** Find a free spot among the furniture already planned. Null when nothing is free. */
export function tryPlan(v: Item, plan: Plan, db: Item[]): Fit | null {
  const rows = [
    ...plan.items.map((piece, source) => ({ piece, placed: true, source, board: -1 })),
    { piece: { id: v.id, x: 0, z: 0, a: 0 }, placed: false, source: -1, board: 0 },
  ]
  const spot = locate(plan, rows, rows.length - 1, db)
  return spot && rateAt({ ...plan, items: [...plan.items, spot] }, db)
}
