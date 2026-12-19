import { unitStates } from './returns.ts'
import type { State } from './domain'
import type { Schedule, Phase } from './stages'

export type Link = { key: string; previous: Exclude<Phase, 'owned'> }
export function deliveries(s: State, index: number | 'home') {
  const used = new Map<string, string>()
  s.designs.forEach((design, i) => {
    if (i !== index)
      design.schedule?.links?.forEach((link) => {
        if (link) used.set(link.key, design.name)
      })
  })
  // -1 is the working plan. Only the home allocator may inspect its own assignments.
  if (index !== 'home') {
    const own = s.designs[index]?.schedule?.links
    for (const room of s.home?.rooms ?? []) {
      room.slots.forEach((slot) => {
        if (slot.receipt && !own?.some((link) => link?.key === slot.receipt))
          used.set(slot.receipt, room.name)
      })
    }
  }
  return s.orders.flatMap((order) =>
    order.parts.flatMap((part) =>
      part.lines.flatMap((v) => {
        const { held, returned } = unitStates(part, v.id)
        return Array.from({ length: v.qty }, (_, i) => {
          const key = [order.id, part.s, v.id, i + 1].join('/')
          const status =
            part.step === 5 || returned.has(i + 1)
              ? 'returned'
              : part.step === 4 || held.has(i + 1)
                ? 'held'
                : part.step === 3 || part.step === 6
                  ? 'delivered'
                  : 'transit'
          const other = used.get(key)
          return {
            key,
            order: order.id,
            maker: part.s,
            v,
            unit: i + 1,
            status,
            other,
            eligible: status === 'delivered' && !other,
          }
        })
      }),
    ),
  )
}
export type Unit = ReturnType<typeof deliveries>[number]
export function validLinks(d: Schedule, units: Unit[]) {
  const used = new Set<string>()
  return (
    !d.links ||
    (d.links.length === d.ids.length &&
      d.links.every((link, i) => {
        if (!link) return true
        const u = units.find((x) => x.key === link.key)
        if (!u?.eligible || u.v.id !== d.ids[i] || d.steps[i] !== 'owned' || used.has(link.key)) return false
        used.add(link.key)
        return true
      }))
  )
}
export function assign(d: Schedule, units: Unit[], key: string, target: number) {
  const unit = units.find((u) => u.key === key)
  if (!unit?.eligible || !Number.isInteger(target) || target < -1) return null
  const links = d.links?.slice() ?? d.ids.map(() => null),
    steps = d.steps.slice()
  const before = links.findIndex((l) => l?.key === key)
  if (before === target) return null
  if (before >= 0) {
    steps[before] = links[before]!.previous
    links[before] = null
  }
  if (target !== -1) {
    const previous = steps[target]
    if (d.ids[target] !== unit.v.id || previous === 'owned' || links[target]) return null
    links[target] = { key, previous }
    steps[target] = 'owned'
  }
  const next = { ...d, links, steps }
  return validLinks(next, units) ? next : null
}
