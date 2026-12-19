import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, empty, confirmOrder } from '../domain.ts'
import { createHouse, linkRoom, moveUnit, arrivals } from '../homePlan.ts'
import { pack, unpack, checklist, packingKey } from '../packing.ts'
function fixture() {
  const s = initial()
  s.plan = { ...empty(), items: [0, 120].map((x) => ({ x, z: 0, id: 0, a: 0 })) }
  const home = linkRoom(s, createHouse(), 'Lounge', -1)
  const h = linkRoom(s, home, 'Office', -1)
  return { s, h, one: h.rooms[0].slots[0].uid, two: h.rooms[1].slots[0].uid }
}
test('packing isolates identical chairs, counts rooms and saves no names', () => {
  const { h, one } = fixture()
  const raw = pack(h, new Set([one]))
  assert.ok(!raw.includes('Lounge'))
  const done = unpack(h, raw)
  assert.deepEqual(
    checklist(h, done).map((r) => r.done),
    [1, 0],
  )
  assert.deepEqual(
    checklist(h, done)[0].items.map((i) => i.done),
    [true, false],
  )
  assert.notEqual(packingKey(h.id), packingKey(createHouse().id))
  assert.equal(unpack(h, null).size, 0)
})
test('packing survives reordered layouts and renamed rooms, drops deleted copies', () => {
  const { s, h, one } = fixture()
  const raw = pack(h, new Set([one]))
  s.plan.items.reverse()
  const changed = linkRoom(s, h, 'Renamed', -1, h.rooms[0].id)
  assert.deepEqual(
    checklist(changed, unpack(changed, raw))[0].items.map((i) => i.done),
    [false, true],
  )
  s.plan.items.pop()
  const removed = linkRoom(s, changed, 'Renamed', -1, h.rooms[0].id)
  assert.equal(unpack(removed, raw).size, 0)
  assert.equal(pack(removed, new Set([one])), '[]')
})
test('packing follows one transferred receipt without marking both slots or changing purchases', () => {
  const { s, h, one, two } = fixture()
  s.cart = { '0-0': 1 }
  confirmOrder(s)
  s.orders[0].parts[0].step = 3
  const key = arrivals(s, h)[0].key
  const first = moveUnit(s, h, key, one).next
  const raw = pack(first, new Set([one]))
  const moved = moveUnit(s, first, key, two).next
  const before = structuredClone({ s, moved })
  assert.deepEqual(unpack(moved, raw), new Set([two]))
  assert.deepEqual(
    checklist(moved, unpack(moved, raw)).map((r) => r.done),
    [0, 1],
  )
  assert.deepEqual({ s, moved }, before)
})
test('malformed packing storage cannot silently replace progress', () => {
  const { h } = fixture()
  for (const raw of ['bad', '{}', '[null]', '[{"uid":5}]', '[{"uid":"id","receipt":2}]'])
    assert.throws(() => unpack(h, raw))
})
