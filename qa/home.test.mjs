import './first-prices.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, empty, saveDesign, confirmOrder, sum, quote, boardBag } from '../domain.ts'
import { createHouse, linkRoom, cost, guard, writeHouse, needs, obstacle } from '../homePlan.ts'
import { snapshot } from '../snapshot.ts'
const plan = (...ids) => ({ ...empty(), items: ids.map((id, i) => ({ id, x: i * 120, z: 0, a: 0 })) })
function setup() {
  const s = initial()
  saveDesign(s, 'B', plan(0))
  saveDesign(s, 'A', plan(0, 0))
  const a = linkRoom(s, createHouse(), 'Private room', 0)
  return { s, h: linkRoom(s, a, 'Second', 1) }
}
test('one active version, preview, local-only names, CAS and undo', () => {
  const { s, h } = setup()
  assert.ok(writeHouse(s, guard(s), h))
  const before = s.home,
    token = guard(s)
  const next = linkRoom(s, before, 'Private room', 1, h.rooms[0].id)
  assert.equal(next.rooms.length, 2)
  assert.equal(next.rooms[0].slots[0].uid, before.rooms[0].slots[0].uid)
  assert.notEqual(next.rooms[0].version, before.rooms[0].version)
  assert.ok(writeHouse(s, token, next))
  assert.ok(!writeHouse(s, token, before))
  assert.ok(writeHouse(s, guard(s), before))
  assert.deepEqual(s.home.rooms[0].plan, plan(0, 0))
  assert.ok(!JSON.stringify(snapshot(s)).includes('Private room'))
  assert.throws(() => linkRoom(s, h, 'Second', 0))
})
test('cheaper furniture can increase delivery cost', () => {
  const { s, h } = setup()
  s.db[2].price = s.db[0].price - 500
  s.plan = plan(0, 2)
  const alt = linkRoom(s, h, 'Private room', -1, h.rooms[0].id)
  assert.equal(cost(s, alt).goods - cost(s, h).goods, -500)
  assert.equal(cost(s, alt).total - cost(s, h).total, 500)
  assert.equal(cost(s, h).parts.length, 1)
})

import { purchase, addHome, phaseChange } from '../homePlan.ts'
test('2+1, one owned, one in bag, add one and replay', () => {
  const { s, h } = setup()
  s.home = phaseChange(h, h.rooms[0].slots[1].uid, 'owned')
  s.cart = { '0-0': 1, '1-2': 1 }
  s.coupon = true
  s.stores[0].discount = 10
  const p = purchase(s, s.home)
  assert.equal(p.review.count, 1)
  assert.equal(cost(s, s.home).total, 23100)
  assert.equal(p.review.actual.increase, 10800)
  assert.ok(addHome(s, p.token))
  assert.equal(s.cart['0-0'], 2)
  assert.equal(s.cart['1-2'], 1)
  assert.equal(addHome(s, p.token), false)
  assert.equal(purchase(structuredClone(s), s.home).review.count, 0)
})
test('stock, coupon or other-room change rejects whole preview', () => {
  for (const mutate of [(s) => (s.db[0].stock = 1), (s) => (s.coupon = true), (s) => s.home.revision++]) {
    const { s, h } = setup()
    s.home = h
    const p = purchase(s, h)
    mutate(s)
    assert.equal(addHome(s, p.token), false)
    assert.deepEqual(s.cart, {})
  }
})
test('old single-room bag unchanged', () => {
  const { s, h } = setup()
  const a = structuredClone(s)
  boardBag(s, [0, 0])
  a.home = { ...h, rooms: h.rooms.slice(0, 1) }
  assert.ok(addHome(a, purchase(a, a.home).token))
  assert.equal(sum(quote(a.cart, a.db, a.stores, false)), sum(quote(s.cart, s.db, s.stores, false)))
})

import { moveUnit, arrivals } from '../homePlan.ts'
import { requestReturn, decide, receive } from '../returns.ts'
test('delivery allocation, blocked transfer, safe transfer, targeted partial return', () => {
  const { s, h } = setup()
  s.cart = { '0-0': 2 }
  confirmOrder(s)
  const p = s.orders[0].parts[0]
  const [a, b] = arrivals(s, h),
    one = h.rooms[0].slots[0].uid,
    two = h.rooms[1].slots[0].uid
  assert.equal(moveUnit(s, h, a.key, one).error, 'occupied')
  p.step = 3
  const history = structuredClone(s.orders)
  const linked = moveUnit(s, h, a.key, one).next
  linked.rooms[1].plan.openings = [{ kind: 'door', wall: 'top', offset: 0, width: 80, reverse: false }]
  assert.equal(moveUnit(s, linked, a.key, two).error, 'door')
  linked.rooms[1].plan.openings = []
  linked.rooms[1].plan.items[0].id = 1
  assert.equal(moveUnit(s, linked, a.key, two).error, 'size')
  linked.rooms[1].plan.items[0].id = 0
  const moved = moveUnit(s, linked, a.key, two).next
  assert.equal(moved.rooms[0].slots[0].receipt, undefined)
  const all = moveUnit(s, moved, b.key, one).next
  assert.equal(moveUnit(s, all, a.key, one).error, 'occupied')
  assert.deepEqual(s.orders, history)
  assert.deepEqual(
    needs(s, all).map((x) => x.phase),
    ['owned', 'now', 'owned'],
  )
  assert.ok(requestReturn(p, 0, 1, 1, [2]))
  assert.ok(decide(p, p.returns[0], true, 'received'))
  assert.ok(receive(p, p.returns[0], 1, s.db, 0))
  assert.deepEqual(
    needs(s, all).map((x) => x.phase),
    ['now', 'now', 'owned'],
  )
  assert.equal(purchase(s, all).review.count, 2)
})

import { assign, deliveries } from '../receipts.ts'
import { prepare } from '../stages.ts'
function allocated() {
  const { s, h } = setup()
  s.cart = { '0-0': 1 }
  confirmOrder(s)
  const part = s.orders[0].parts[0]
  part.step = 3
  const receipt = arrivals(s, h)[0].key
  const id = h.rooms[0].slots[0].uid
  s.home = moveUnit(s, h, receipt, id).next
  return { s, part, receipt, id, room: s.home.rooms[0] }
}
test('home receipt unavailable in unsaved working plan and other designs', () => {
  const { s, receipt } = allocated()
  s.plan = plan(0)
  for (const index of [-1, 0, 1]) {
    const units = deliveries(s, index)
    assert.equal(units[0].eligible, false)
    assert.equal(assign(prepare(s, s.plan, undefined, index).value, units, receipt, 0), null)
  }
})
test('reserve every exact spot before reusing a displaced duplicate', () => {
  const { s, room, receipt } = allocated()
  s.plan = plan(0, 0)
  s.plan.items[0].x = 240
  s.plan.items[1].x = 0
  const next = linkRoom(s, s.home, room.name, -1, room.id)
  assert.deepEqual(
    next.rooms[0].slots.map((x) => x.uid),
    room.slots.map((x) => x.uid).reverse(),
  )
  assert.equal(next.rooms[0].slots[1].receipt, receipt)
})
test('a final return unlocks Later, a pending or delivered unit stays locked', () => {
  const { s, part, id } = allocated()
  const defer = () => phaseChange(s.home, id, 'later', s)
  assert.throws(defer)
  assert.ok(requestReturn(part, 0, 1, 1, [1]))
  assert.throws(defer)
  assert.equal(needs(s, s.home)[0].phase, 'owned')
  assert.ok(decide(part, part.returns[0], true, 'received'))
  assert.ok(receive(part, part.returns[0], 1, s.db, 0))
  const history = structuredClone(s.orders)
  assert.deepEqual(
    needs(s, defer()).map((x) => x.phase),
    ['later', 'now', 'now'],
  )
  assert.deepEqual(s.orders, history)
})
test('design swap cannot carry a receipt into a door swing or overlapping furniture', () => {
  const { s, room } = allocated()
  const relink = () => linkRoom(s, s.home, room.name, -1, room.id)
  s.plan = plan(0)
  s.plan.openings = [{ kind: 'door', wall: 'top', offset: 0, width: 80, reverse: false }]
  assert.throws(relink, /door/)
  s.plan = plan(0, 0)
  s.plan.items[1].x = 30
  assert.throws(relink, /overlap/)
  assert.deepEqual(room.plan, plan(0, 0))
})
