import { box, fit, supports, type Item, type Place, type Plan } from './domain.ts'
import type { Gap, Side } from './gaps.ts'

// Within this distance of a wall the piece settles flat against it.
export const SNAP = 8

/** Nearest legal position for a dragged piece. Whole centimetres, inside the room, eased onto walls. */
export function settle(plan: Plan, index: number, x: number, z: number, db: Item[], snap = SNAP): Place | null {
  const t = plan.items[index]
  if (!t || !Number.isFinite(x) || !Number.isFinite(z)) return null
  const inside = fit({ ...t, x: Math.round(x), z: Math.round(z) }, plan, db)
  if (!inside) return null
  const { w, d } = box(t, db)
  const ease = (v: number, max: number) => {
    const near = v <= max - v ? 0 : max
    return Math.abs(v - near) <= snap ? near : v
  }
  return { ...inside, x: ease(inside.x, plan.w - w), z: ease(inside.z, plan.d - d) }
}

/** Move one piece. A table lamp standing on it travels along. Returns the same plan when nothing moved. */
export function movePiece(plan: Plan, index: number, x: number, z: number, db: Item[], snap = SNAP): Plan {
  const from = plan.items[index],
    to = settle(plan, index, x, z, db, snap)
  if (!from || !to || (to.x === from.x && to.z === from.z)) return plan
  return {
    ...plan,
    items: plan.items.map((q, i) =>
      i === index
        ? to
        : supports(from, q, db)
          ? { ...q, x: q.x + to.x - from.x, z: q.z + to.z - from.z }
          : q,
    ),
  }
}

/** Clearance from each side of a piece to the room walls, ignoring other furniture. */
export function wallGaps(plan: Plan, index: number, db: Item[]): Record<Side, Gap> | null {
  const t = plan.items[index]
  if (!t) return null
  const { w, d } = box(t, db)
  const gap = (horizontal: boolean, sign: number, from: number, cm: number): Gap => ({
    horizontal,
    sign,
    from,
    cm,
    index: -1,
    cross: horizontal ? t.z + d / 2 : t.x + w / 2,
    clash: false,
  })
  return {
    left: gap(true, -1, t.x, t.x),
    right: gap(true, 1, t.x + w, plan.w - t.x - w),
    up: gap(false, -1, t.z, t.z),
    down: gap(false, 1, t.z + d, plan.d - t.z - d),
  }
}
