import { box, doorIntersects, overlap, supports, type Plan, type Item } from './domain.ts'
import { gaps, isRug, type Side, type Gap } from './gaps.ts'

export const opposite = { left: 'right', up: 'down', down: 'up', right: 'left' } as const
type Block = { kind: 'door' | 'wall' | 'item' | 'carry' | 'overlap'; index: number; max: number }
export type Move = { kind: 'move'; next: Plan; after: Record<Side, Gap>; distance: number }
export function suggest(
  plan: Plan,
  index: number,
  side: Side,
  target: number,
  db: Item[],
): Move | Block | null {
  const readings = gaps(plan, index, db)
  if (!readings || !Number.isInteger(target) || target > 900 || target < 1) return null
  const g = readings[side],
    back = readings[opposite[side]],
    t = plan.items[index]
  const distance = target - g.cm
  if (distance <= 0) return null
  const carried = plan.items.findIndex((q) => supports(t, q, db))
  if (carried >= 0) return { kind: 'carry', index: carried, max: g.cm }
  const conflict = plan.items.findIndex(
    (q, i) => i !== index && !isRug(db[q.id]) && overlap({ ...plan, items: [t, q] }, db),
  )
  if (conflict >= 0) return { kind: 'overlap', index: conflict, max: g.cm }
  // With no rotation, the opposite face sweeps a strip of constant width.
  // The union up to each distance is a rectangle, including intermediate door swings.
  const { w, d } = box(t, db)
  const offset = (n: number) => ({
    x: t.x - (g.horizontal ? g.sign * n : 0),
    z: t.z - (g.horizontal ? 0 : g.sign * n),
  })
  const doorAt = (n: number) => {
    const end = offset(n)
    return (plan.openings ?? []).findIndex((o) =>
      doorIntersects(
        plan,
        o,
        { x: Math.min(t.x, end.x), z: Math.min(t.z, end.z) },
        { w: w + (g.horizontal ? n : 0), d: d + (!g.horizontal ? n : 0) },
      ),
    )
  }
  let limit = Math.min(distance, Math.floor(back.cm))
  if (doorAt(limit) >= 0) {
    let lo = 0,
      hi = limit
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      if (doorAt(mid) >= 0) hi = mid
      else lo = mid + 1
    }
    return { kind: 'door', index: doorAt(lo), max: g.cm + Math.max(0, lo - 1) }
  }
  if (limit < distance)
    return { kind: back.index < 0 ? 'wall' : 'item', index: back.index, max: g.cm + limit }
  const next = { ...plan, items: plan.items.map((q, i) => (i === index ? { ...t, ...offset(distance) } : q)) }
  const after = gaps(next, index, db)
  if (!after || after[side].cm < target) return null
  return { kind: 'move', next, after, distance }
}
