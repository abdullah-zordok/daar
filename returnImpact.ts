import type { State, Shipment } from './domain'
import { unitStates } from './returns.ts'
import { prepare, estimate } from './stages.ts'
export function returnImpact(s: State, order: number, p: Shipment, id: number, selected: number[]) {
  const units = unitStates(p, id).available
  const targets = new Map<number, { name: string; piece: number }>()
  const designs = s.designs.flatMap(({ name, plan, schedule }, index) => {
    if (!schedule?.links?.some((l) => l?.key.startsWith([order, p.s, id, ''].join('/')))) return []
    const d = prepare(s, plan, schedule, index).value
    const pieces: number[] = []
    for (const n of units) {
      const j = d.links?.findIndex((l) => l?.key === [order, p.s, id, n].join('/')) ?? -1
      if (j < 0) continue
      targets.set(n, { name, piece: j + 1 })
      if (selected.includes(n)) pieces.push(j + 1)
    }
    if (!pieces.length) return []
    const before = estimate(s, d)
    const after = estimate(s, { ...d, steps: d.steps.map((t, i) => (pieces.includes(i + 1) ? 'later' : t)) })
    return [
      {
        name,
        pieces,
        extra: after.later.total - before.later.total,
        shipping: after.later.shipping - before.later.shipping,
      },
    ]
  })
  for (const room of s.home?.rooms ?? []) {
    room.slots.forEach((slot, i) => {
      const n = units.find((n) => slot.receipt === [order, p.s, id, n].join('/'))
      if (n) targets.set(n, { name: room.name, piece: i + 1 })
    })
  }
  return { units, targets, designs }
}
