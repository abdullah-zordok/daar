import type { House, Slot } from './homePlan.ts'

// Only local identifiers are persisted. A delivery follows its physical unit
// across rooms, while an unlinked item follows its stable plan slot.
type Mark = Pick<Slot, 'uid' | 'receipt'>
export const packingKey = (id: string) => 'daar:packing:v1:' + id

export function unpack(house: House, raw: string | null): Set<string> {
  const result = new Set<string>()
  if (raw === null) return result
  const marks: Mark[] = JSON.parse(raw)
  if (
    !Array.isArray(marks) ||
    marks.some(
      (m) => !m || typeof m.uid !== 'string' || (m.receipt !== undefined && typeof m.receipt !== 'string'),
    )
  )
    throw Error('invalid packing data')
  const slots = new Set(marks.filter((m) => !m.receipt).map((m) => m.uid))
  const deliveries = new Set(marks.map((m) => m.receipt).filter(Boolean))
  for (const room of house.rooms)
    for (const slot of room.slots) {
      if (slots.has(slot.uid) || (slot.receipt && deliveries.has(slot.receipt))) result.add(slot.uid)
    }
  return result
}

export function pack(house: House, checked: ReadonlySet<string>) {
  const marks: Mark[] = []
  for (const room of house.rooms)
    for (const { uid, receipt } of room.slots) {
      if (checked.has(uid)) marks.push({ uid, receipt })
    }
  return JSON.stringify(marks)
}

export function checklist(house: House, checked: ReadonlySet<string>) {
  return house.rooms.map((room) => {
    const items = room.slots.map((slot, i) => ({
      uid: slot.uid,
      position: i + 1,
      id: room.plan.items[i].id,
      done: checked.has(slot.uid),
    }))
    return { room, items, done: items.filter((item) => item.done).length }
  })
}
