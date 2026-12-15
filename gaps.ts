import { box, model, overlap, supports, type Plan, type Item } from './domain.ts'
export const sides = ['left', 'up', 'down', 'right'] as const
export type Side = (typeof sides)[number]
export type Gap = {
  cm: number
  index: number
  cross: number
  from: number
  horizontal: boolean
  sign: number
  clash: boolean
}
// Older maker listings have only bilingual names and a rendering model.
export function isRug(item: Item) {
  return (
    item.rug ??
    item.name.some((name) =>
      /(?:^|\s)(?:(?:ال)?(?:سجاد(?:ة)?|بساط)|rugs?|carpets?)(?:\s|$)/iu.test(
        name.normalize('NFKD').replace(/\p{M}/gu, ''),
      ),
    )
  )
}
export function gaps(plan: Plan, index: number, db: Item[]) {
  const item = plan.items[index]
  if (!item) return null
  const floor = plan.items.map(
    (q) =>
      !isRug(db[q.id]) && ![11, 17].includes(model(db[q.id])) && !plan.items.some((b) => supports(b, q, db)),
  )
  if (!floor[index]) return null
  const rects = plan.items.map((q) => ({ ...q, ...box(q, db) }))
  const r = rects[index]
  function measure(side: Side): Gap {
    const horizontal = side === 'left' || side === 'right',
      sign = side === 'left' || side === 'up' ? -1 : 1
    const axis = horizontal ? 'x' : 'z',
      span = horizontal ? 'w' : 'd',
      other = horizontal ? 'z' : 'x',
      width = horizontal ? 'd' : 'w'
    const from = r[axis] + (sign > 0 ? r[span] : 0)
    let best: Gap = {
      horizontal,
      sign,
      from,
      cm: sign > 0 ? plan[span] - from : from,
      index: -1,
      cross: r[other] + r[width] / 2,
      clash: false,
    }
    rects.forEach((q, i) => {
      if (i === index || !floor[i]) return
      const lo = Math.max(r[other], q[other]),
        hi = Math.min(r[other] + r[width], q[other] + q[width])
      // A single shared corner leaves the entire face clear.
      if (hi <= lo) return
      const near = sign > 0 ? q[axis] : q[axis] + q[span]
      const delta = sign * (near - from)
      if (delta < 0 && delta + q[span] < 0) return
      const clash = delta < 0 && overlap({ ...plan, items: [item, plan.items[i]] }, db)
      if (delta < 0 && !clash) return
      const cm = Math.max(0, delta)
      if (cm < best.cm || (cm === best.cm && (best.index < 0 || (clash && !best.clash))))
        best = { horizontal, sign, from, cm, index: i, cross: (lo + hi) / 2, clash }
    })
    return best
  }
  return { left: measure('left'), right: measure('right'), up: measure('up'), down: measure('down') }
}
