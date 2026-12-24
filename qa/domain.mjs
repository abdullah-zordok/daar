import './first-prices.mjs'
import './entry.test.mjs'
import './packing.test.mjs'
import './home.test.mjs'
import './room3d.test.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, confirmOrder, quote, sum, empty, fit, overlap } from '../domain.ts'
const fixture = () => ({ ...initial(), cart: { '0-0': 1, '1-2': 1 } })
test('two sellers, snapshot, idempotency', () => {
  const s = fixture()
  assert.ok(confirmOrder(s))
  assert.ok(!confirmOrder(s))
  const { parts } = s.orders[0]
  assert.equal(parts.length, 2)
  assert.equal(sum(parts), 22500)
  s.db[0].price = 1
  assert.equal(parts[0].lines[0].price, 12000)
  parts[0].step = 2
  assert.equal(parts[1].step, 0)
  assert.equal(s.db[0].stock, 5)
})
test('no partial deduction if out of stock', () => {
  const s = fixture()
  s.db[2].stock = 0
  assert.equal(confirmOrder(s), false)
  assert.deepEqual(s.cart, fixture().cart)
  assert.equal(s.db[0].stock, 6)
})
test('one shipment per shop and fee after coupon', () => {
  const s = fixture()
  s.stores[0].discount = 10
  s.cart['0-0'] = 2
  const [p] = quote(s.cart, s.db, s.stores, true)
  assert.equal(p.total, 23100)
  assert.equal(p.fee, 1728)
})
test('fit and overlap', () => {
  const plan = { ...empty(), w: 200, d: 180 },
    t = { id: 6, x: -30, z: 200, a: 0 }
  assert.equal(fit(t, plan), null)
  const item = fit({ ...t, id: 0 }, plan)
  assert.equal(item.x, 0)
  assert.equal(item.z, 94)
  assert.ok(overlap({ ...plan, items: [item, item] }))
})
import { composeRoom, saveDesign, submitProduct, published, review } from '../domain.ts'
test('scene presets fit, named plans are snapshots', () => {
  const s = initial()
  for (let i = 0; i < 6; i++) {
    const p = composeRoom(s, i)
    assert.equal(p.items.length, 3)
    assert.equal(overlap(p), false)
    p.items.forEach((t) => assert.deepEqual(fit(t, p), t))
    assert.ok(saveDesign(s, 'design ' + i, p))
    assert.ok(!saveDesign(s, 'design ' + i, p))
    p.items.pop()
    assert.equal(s.designs[0].plan.items.length, 3)
  }
  assert.equal(s.designs.length, 6)
})
test('submission requires approval across variants and checkout', () => {
  const s = initial(),
    pair = s.db.slice(0, 2).map((v) => ({ ...v, model: 0 }))
  assert.ok(!submitProduct(s, 0, [pair[0], pair[0]]))
  assert.ok(submitProduct(s, 0, pair))
  assert.ok(!published(s, s.db[36]))
  s.cart = { '0-37': 1 }
  assert.ok(!confirmOrder(s))
  assert.ok(!review(s, 18, false))
  assert.ok(review(s, 18, false, 'missing details'))
  assert.ok(!submitProduct(s, 1, pair, undefined, 18))
  assert.ok(submitProduct(s, 0, pair, undefined, 18))
  assert.ok(review(s, 18, true))
  assert.ok(published(s, s.db[37]))
  assert.ok(confirmOrder(s))
  assert.equal(s.orders[0].parts[0].total, 16000)
})

import { migrate, estimate, replacements } from '../domain.ts'
test('v2 keeps private listings, photos, carts, plans and historical prices', () => {
  const old = initial()
  old.version = 2
  old.db.splice(24)
  old.points.splice(12)
  old.covers = [3, 1, 2, 0]
  old.points[0].u = 0.33
  old.db[0].stock = 2
  submitProduct(
    old,
    0,
    old.db.slice(0, 2).map((v) => ({ ...v, model: 0 })),
    new Blob(['test']),
  )
  review(old, 12, true)
  old.cart = { '0-24': 1 }
  confirmOrder(old)
  old.cart = { '0-25': 2 }
  old.plan.items = [{ id: 24, x: 12, z: 95, a: 0 }]
  old.designs = [{ name: 'old', plan: old.plan }]
  old.db[24].price = 7300
  old.saved = [24]
  old.compare = [25]
  old.collections = [{ name: 'test', ids: [25] }]
  old.messages = [{ id: 24, seller: false }]
  const s = migrate(old)
  assert.equal(s.db[36].price, 7300)
  assert.equal(s.db[0].stock, 2)
  assert.equal(s.points[0].u, 0.33)
  assert.deepEqual(s.covers, [3, 1, 2, 0, 4, 5])
  assert.equal(s.orders[0].parts[0].lines[0].price, 12000)
  assert.equal(s.orders[0].parts[0].lines[0].id, 36)
  assert.equal(s.plan.items[0].id, 36)
  assert.equal(s.designs[0].plan.items[0].id, 36)
  assert.equal(s.cart['0-37'], 2)
  assert.equal(s.reviews[18].image.size, 4)
  assert.equal(s.messages[0].id, 36)
  assert.deepEqual([s.saved[0], s.compare[0], s.collections[0].ids[0]], [36, 37, 37])
  assert.equal(old.db.length, 26)
  assert.equal(migrate(s), s)
  assert.throws(() => migrate({ ...old, version: 9 }))
})
test('swap keeps center and rotation, recalculates shipping and protects the original', () => {
  const s = initial(),
    p = composeRoom(s, 5)
  p.budget = 75000
  const snap = structuredClone(p),
    before = estimate(s, p)
  assert.deepEqual(before, { total: 84000, shipping: 4500, cost: 79500, shipments: 3 })
  const choices = replacements(s, p, 1),
    chair = choices.find((c) => c.v.id === 20)
  assert.ok(chair.allowed && chair.affordable)
  assert.equal(chair.next.items[1].a, 90)
  assert.deepEqual(chair.after, { total: 75000, cost: 72000, shipping: 3000, shipments: 2 })
  assert.deepEqual(p, snap)
  assert.equal(choices.find((c) => c.v.id === 33).affordable, false)
  s.db[20].stock = 0
  assert.equal(replacements(s, p, 1).find((c) => c.v.id === 20).allowed, false)
  s.hidden = [10]
  assert.ok(!replacements(s, p, 1).some((c) => c.v.id === 20))
})
test('swap flags boundary, collision and missing selection', () => {
  const s = initial(),
    p = composeRoom(s, 4)
  assert.deepEqual(replacements(s, p, 9), [])
  assert.ok(replacements(s, p, 0).find((c) => c.v.id === 6).conflict)
  p.items[0].x = 0
  assert.ok(!replacements(s, p, 0).find((c) => c.v.id === 25).inside)
})
import { addOpening, blocksDoor, validOpenings, clearPath, obstructions } from '../domain.ts'
test('old plans and windows do not restrict furniture; named snapshots retain openings', () => {
  const p = empty(),
    s = initial()
  assert.ok(validOpenings(p))
  assert.deepEqual(obstructions(p), [])
  const q = addOpening(p, 'window')
  q.items = [{ id: 0, x: 0, z: 110, a: 0 }]
  assert.deepEqual(obstructions(q), [])
  assert.ok(saveDesign(s, 'window', q))
  q.openings[0].width = 25
  assert.equal(s.designs[0].plan.openings[0].width, 120)
  assert.ok(saveDesign(s, 'walls', addOpening(p, 'door')))
})
test('quarter sector, both hinges and all wall directions', () => {
  const p = addOpening(empty(), 'door'),
    o = p.openings[0]
  const chair = { id: 0, x: 100, z: 50, a: 0 }
  assert.ok(blocksDoor(p, o, chair))
  assert.ok(!blocksDoor(p, o, { ...chair, z: 65 }))
  assert.ok(!blocksDoor(p, o, { ...chair, x: 120, z: 0 }))
  assert.ok(!blocksDoor(p, o, { ...chair, id: 34 }))
  assert.ok(blocksDoor(p, { ...o, reverse: true }, { ...chair, z: 65 }))
  assert.ok(blocksDoor(p, { ...o, wall: 'left' }, { ...chair, x: 20, z: 32 }))
  assert.ok(blocksDoor(p, { ...o, wall: 'right' }, { ...chair, x: 300, z: 32, a: 90 }))
  assert.ok(blocksDoor(p, { ...o, wall: 'bottom' }, { ...chair, x: 40, z: 220 }))
  assert.ok(!blocksDoor(p, { ...o, wall: 'bottom' }, chair))
})
test('door violations, swaps, bounds, overlapping openings and automatic move', () => {
  const p = addOpening(empty(), 'door'),
    o = p.openings[0],
    s = initial()
  p.items = [{ id: 0, x: 100, z: 50, a: 0 }]
  assert.deepEqual(obstructions(p), [{ item: 0, door: 0 }])
  const options = replacements(s, p, 0)
  assert.ok(options.find((x) => x.v.id === 20).allowed)
  assert.ok(options.find((x) => x.v.id === 1).blocked)
  assert.ok(!options.find((x) => x.v.id === 1).allowed)
  const clear = clearPath(p, 0)
  assert.deepEqual(obstructions(clear), [])
  assert.equal(p.items[0].x, 100)
  assert.ok(!validOpenings({ ...p, w: 110 }))
  assert.ok(!validOpenings({ ...p, openings: [o, { ...o, kind: 'window' }] }))
  assert.ok(!validOpenings({ ...p, openings: [{ ...o, width: 0 }] }))
  assert.ok(!validOpenings({ ...p, d: 70 }))
  assert.equal(clearPath({ ...p, w: 120, d: 100 }, 0), null)
})

import {
  balance,
  claimValue,
  decide,
  estimate as returnValue,
  receive,
  requestReturn,
  retained,
  reviewLegacy,
  validReturns,
} from '../returns.ts'
function delivered() {
  const s = fixture()
  s.cart['0-0'] = 3
  s.cart['0-6'] = 1
  s.coupon = true
  s.stores[0].discount = 13
  s.db[0].price = 12007
  assert.ok(confirmOrder(s))
  const [p, other] = s.orders[0].parts
  p.step = 3
  return { s, p, other }
}
test('delivery required, invalid quantities, duplicate, rejection and retry', () => {
  const { p } = delivered()
  p.step = 2
  assert.equal(requestReturn(p, 0, 1, 0), false)
  p.step = 3
  for (const qty of [0, -1, 4, 1.2, NaN]) assert.equal(requestReturn(p, 0, qty, 1), false)
  assert.equal(requestReturn(p, 2, 1, 0), false)
  assert.equal(requestReturn(p, 0, 1, 4), false)
  assert.ok(requestReturn(p, 0, 2, 0))
  assert.equal(requestReturn(p, 0, 1, 0), false)
  const r = p.returns[0]
  assert.equal(decide(p, r, true, '  '), false)
  assert.ok(decide(p, r, false, 'declined'))
  assert.equal(decide(p, r, true, 'retry'), false)
  assert.equal(balance(p, 0).available, 3)
  assert.ok(requestReturn(p, 0, 3, 0))
  assert.ok(validReturns(p))
  assert.equal(validReturns({ ...p, returns: [...p.returns, p.returns[1]] }), false)
})
test('receipt by correct shop once, discount snapshots, other goods and shipment intact', () => {
  const { s, p, other } = delivered()
  const before = structuredClone(other),
    net = retained(p).net,
    amount = returnValue(p, 0, 2)
  s.db[0].price = 1
  s.stores[0].discount = 70
  s.stores[0].rate = 20
  assert.equal(returnValue(p, 0, 2), amount)
  assert.ok(requestReturn(p, 0, 2, 1))
  const r = p.returns[0]
  assert.equal(receive(p, r, 1, s.db, 0), false)
  assert.ok(decide(p, r, true, 'ok'))
  assert.equal(retained(p).net, net)
  assert.equal(receive(p, r, 1, s.db, 1), false)
  for (const good of [3, -1, 0.5]) assert.equal(receive(p, r, good, s.db, 0), false)
  assert.ok(receive(p, r, 1, s.db, 0))
  assert.equal(receive(p, r, 1, s.db, 0), false)
  assert.equal(s.db[0].stock, 4)
  assert.equal(balance(p, 0).available, 1)
  assert.equal(retained(p).goods, p.total - p.shipping - amount)
  assert.ok(retained(p).net > 0 && retained(p).net < net)
  assert.deepEqual(other, before)
  assert.ok(validReturns(structuredClone(p)))
})
test('sequential returns conserve every halala and zero good units never restock', () => {
  const { p, s } = delivered()
  let total = 0
  for (const id of [0, 6, 0, 0]) {
    assert.ok(requestReturn(p, id, 1, 0))
    const r = p.returns.at(-1)
    total += claimValue(p, r)
    assert.ok(decide(p, r, true, 'yes') && receive(p, r, 0, s.db, 0))
  }
  assert.equal(total, p.total - p.shipping)
  assert.deepEqual(retained(p), { goods: 0, net: 0 })
  assert.equal(requestReturn(p, 0, 1, 0), false)
  assert.equal(s.db[0].stock, 3)
  assert.ok(validReturns(p))
})
test('legacy closed returns unchanged and old pending decision requires inspection', () => {
  const { p, s } = delivered()
  for (const step of [5, 6]) {
    p.step = step
    assert.ok(validReturns(p))
    assert.equal(retained(p).net, step === 5 ? 0 : p.total - p.shipping - p.fee)
    assert.equal(requestReturn(p, 0, 1, 0), false)
  }
  p.step = 4
  assert.ok(reviewLegacy(p, true, 'legacy'))
  assert.equal(reviewLegacy(p, true, 'again'), false)
  assert.ok(validReturns(p))
  assert.equal(p.returns.length, 2)
  assert.equal(s.db[0].stock, 3)
})

import { boardBag, boardQuote, boardOptions, validBoards, saveBoard } from '../domain.ts'
test('board snapshot, independent order, live changes and legacy state', () => {
  const s = initial(),
    ids = [0, 2, 4]
  const old = { ...s }
  delete old.boards
  assert.deepEqual(migrate(old).boards, [])
  const b = saveBoard(s, 'A', ids, 'ink')
  ids.reverse()
  assert.deepEqual(b.ids, [0, 2, 4])
  assert.ok(validBoards(s))
  assert.equal(saveBoard(s, ' A ', ids, 'mist'), null)
  s.db[0].price += 100
  assert.equal(b.prices[0], 12000)
  assert.equal(boardQuote(s, b.ids).total, 58600)
  assert.ok(saveBoard(s, 'B', ids, 'mist'))
  assert.ok(saveBoard(s, 'A', ids, 'paper', b.id))
  assert.equal(s.boards.length, 2)
  assert.equal(s.boards[1].prices[2], 12100)
})
test('board groups shipping, stock, bag adds only missing units and preserves unrelated items', () => {
  const s = fixture(),
    ids = [0, 0, 6]
  assert.equal(boardQuote(s, ids).shipping, 1500)
  assert.ok(boardBag(s, ids) && boardBag(s, ids))
  assert.deepEqual(s.cart, { '0-0': 2, '0-6': 1, '1-2': 1 })
  s.db[0].stock = 1
  assert.equal(boardBag(s, [...ids, 4]), false)
  assert.equal(s.cart['2-4'], undefined)
  s.hidden = [3]
  assert.equal(boardBag(s, [6]), false)
})
test('board alternative preview changes maker shipping and leaves original alone', () => {
  const s = initial(),
    ids = [0, 2, 4]
  const choice = boardOptions(s, ids, 0).find((q) => q.v.id === 20)
  assert.deepEqual(ids, [0, 2, 4])
  assert.deepEqual(choice.next, [20, 2, 4])
  assert.equal(choice.after.shipping, 3000)
  assert.equal(choice.after.total, 58500)
  s.db[20].stock = 0
  assert.equal(boardOptions(s, ids, 0).find((q) => q.v.id === 20).available, false)
})

import { ADD, SKIP, matches, trialRows, inspectTrial, saveTrial, locate, footprint } from '../trial.ts'
test('board trial matches each copy once and requires explicit duplication', () => {
  const s = initial(),
    base = empty(),
    chair = { id: 0, x: 10, z: 0, a: 0 }
  base.items = [chair, { ...chair, x: 125 }]
  const ids = [0, 0, 0, 1, 2]
  const selected = matches(base, ids, s.db)
  assert.deepEqual(selected, [0, 1, SKIP, SKIP, ADD])
  const rows = trialRows(base, ids, selected, s.db)
  assert.equal(rows.length, 3)
  assert.equal(footprint(base, rows).items.length, 3)
  assert.throws(() => trialRows(base, [0, 0], [0, 0], s.db))
  assert.equal(matches(empty(), [0, 0], s.db)[1], SKIP)
  assert.deepEqual(base.items[0], chair)
})
test('trial keeps a door conflict visible, detects collision and saves only a valid independent copy', () => {
  const s = initial(),
    base = {
      ...empty(),
      w: 220,
      d: 190,
      items: [{ id: 0, x: 10, z: 0, a: 0 }],
      openings: [{ kind: 'door', wall: 'top', width: 80, offset: 0, reverse: false }],
    }
  const snapshot = structuredClone(base)
  const rows = trialRows(base, [0, 0, 6], [0, ADD, ADD], s.db)
  assert.deepEqual(
    inspectTrial(base, rows, s.db).map((h) => h.status),
    ['conflict', 'ok', 'missing'],
  )
  assert.ok(inspectTrial(base, rows, s.db)[2].tooBig)
  assert.equal(saveTrial(s, 'bad', base, rows), false)
  rows.pop()
  rows[0].piece.x = rows[1].piece.x
  rows[0].piece.z = rows[1].piece.z
  assert.deepEqual(inspectTrial(base, rows, s.db)[0].clashes, [1])
  rows[0].piece = locate(base, rows, 0, s.db)
  assert.ok(saveTrial(s, 'new', base, rows))
  assert.equal(saveTrial(s, 'new', base, rows), false)
  assert.deepEqual(base, snapshot)
  rows[0].piece.x = 800
  assert.equal(inspectTrial(base, rows, s.db)[0].outside, true)
  assert.notEqual(s.designs[0].plan.items[0].x, 800)
  assert.equal(s.plan.items.length, 0)
})
test('trial searches rotated footprints, separates full from too small, preserves permitted stacking', () => {
  const s = initial(),
    base = { ...empty(), w: 110, d: 260 }
  const rows = trialRows(base, [6, 6], [ADD, ADD], s.db)
  assert.equal(rows[0].piece.a, 90)
  assert.equal(rows[1].placed, false)
  assert.equal(inspectTrial(base, rows, s.db)[1].tooBig, false)
  const stacked = {
    ...empty(),
    items: [
      { id: 4, x: 0, z: 0, a: 0 },
      { id: 16, x: 0, z: 0, a: 0 },
    ],
  }
  assert.ok(inspectTrial(stacked, trialRows(stacked, [], [], s.db), s.db).every((h) => h.status === 'ok'))
})

import { comparePlans } from '../comparePlans.ts'
test('plan comparison pairs duplicate variants without charging for moving or rotation', () => {
  const s = initial(),
    p = { id: 0, x: 20, z: 20, a: 0 }
  const a = { ...empty(), items: [p, { ...p, x: 150 }] }
  const b = { ...empty(), items: [{ ...p, x: 185, a: 90 }, p] }
  const moved = comparePlans(s, a, b)
  assert.equal(moved.total, 0)
  assert.equal(moved.variants[0].kept, 2)
  assert.equal(moved.variants[0].delta, 0)
  assert.equal(moved.variants[0].moved, 1)
  const same = comparePlans(s, a, { ...a, openings: [], items: a.items.slice().reverse() })
  assert.ok(same.sameLayout)
  assert.equal(same.variants.length, 1)
  assert.equal(comparePlans(s, a, { ...a, d: 380 }).depth, 380)
  assert.equal(comparePlans(s, a, { ...a, d: 380 }).sameLayout, false)
  assert.equal(
    comparePlans(s, a, {
      ...a,
      openings: [{ kind: 'door', wall: 'top', width: 80, offset: 0, reverse: false }],
    }).sameLayout,
    false,
  )
})
test('plan comparison reprices variants, preserves shortages and groups maker shipping independently', () => {
  const s = initial(),
    p = { id: 0, x: 20, z: 20, a: 0 }
  const a = { ...empty(), items: [p, { ...p, x: 160 }, { ...p, id: 2, x: 300 }] }
  const b = { ...empty(), items: [p, { ...p, id: 1, x: 160 }] }
  s.db[0].stock = 1
  const before = structuredClone({ a, b, s })
  const q = comparePlans(s, a, b)
  assert.deepEqual(
    q.variants.map((r) => r.delta),
    [-1, 1, -1],
  )
  assert.equal(q.variants[0].moved, 0)
  assert.deepEqual(q.variants[0].short, [1, 0])
  assert.deepEqual(
    q.makers.map((m) => m.shippingDelta),
    [0, -1000],
  )
  assert.equal(q.total, -6500)
  assert.deepEqual({ a, b, s }, before)
  s.db[1].price += 500
  s.stores[1].shipping += 300
  assert.equal(comparePlans(s, a, b).total, -6300)
  assert.equal(comparePlans(s, b, a).total, 6300)
  s.hidden.push(0)
  assert.deepEqual(comparePlans(s, a, b).variants[0].short, [2, 1])
  assert.equal(comparePlans(s, empty(), empty()).total, 0)
})

import { prepare, estimate as stagesCost, reviewPhase, addPhase } from '../stages.ts'
const stagedRoom = (ids) => ({ ...empty(), items: ids.map((id, i) => ({ id, x: i * 50, z: 0, a: 0 })) })
test('phases isolate owned pieces and sizes, shipping and budget before coupons', () => {
  const s = initial(),
    d = prepare(s, stagedRoom([0, 0, 1, 2])).value
  s.stores[0].discount = 50
  d.steps = ['owned', 'now', 'later', 'now']
  d.budget = 20000
  const q = stagesCost(s, d)
  assert.equal(q.now.total, 22500)
  assert.equal(q.balance, -2500)
  assert.equal(q.later.cost, 14500)
  assert.equal(q.extra, s.stores[0].shipping)
  assert.equal(q.makers[1].extra, 0)
  d.steps.fill('owned')
  assert.equal(stagesCost(s, d).once.total, 0)
})
test('stage top up preserves excess, other products and repeated clicks', () => {
  const s = initial(),
    d = prepare(s, stagedRoom([0, 0, 1, 2])).value
  d.steps[2] = 'later'
  s.cart = { '0-0': 1, '1-2': 3, '2-4': 2 }
  const r = reviewPhase(s, d, 'now')
  assert.equal(r.count, 1)
  assert.ok(addPhase(s, d, 'now', r.token))
  assert.ok(!addPhase(s, d, 'now', r.token))
  assert.equal(reviewPhase(s, d, 'now').count, 0)
  assert.deepEqual(s.cart, { '0-0': 2, '1-2': 3, '2-4': 2 })
  assert.equal(s.orders.length, 0)
})
test('new prices invalidate confirmation, unavailable stage is atomic', () => {
  const s = initial(),
    p = stagedRoom([0, 2, 1]),
    d = prepare(s, p).value
  d.steps[2] = 'later'
  const r = reviewPhase(s, d, 'now')
  s.db[0].price++
  assert.ok(prepare(s, p, d).repriced)
  assert.ok(!addPhase(s, d, 'now', r.token))
  s.db[2].stock = 0
  assert.ok(!addPhase(s, d, 'now', reviewPhase(s, d, 'now').token))
  assert.deepEqual(s.cart, {})
  assert.ok(reviewPhase(s, d, 'later').allowed)
})
test('older plan and changed quantities reconcile by variant with owned first', () => {
  const s = initial(),
    p = stagedRoom([0, 0, 2])
  saveDesign(s, 'A', p)
  const d = prepare(s, s.designs[0].plan).value
  d.steps = ['now', 'owned', 'later']
  const next = prepare(s, stagedRoom([2, 1, 0]), d)
  assert.ok(next.changed)
  assert.deepEqual(next.value.steps, ['later', 'later', 'owned'])
  assert.deepEqual(prepare(s, p, d).value, d)
})

import { deliveries, assign, validLinks } from '../receipts.ts'
function receiptCase() {
  const s = initial()
  s.cart = { '0-0': 2, '1-2': 1 }
  confirmOrder(s)
  const [a, b] = s.orders[0].parts
  a.step = 3
  b.step = 2
  const p = stagedRoom([0, 0, 2, 1])
  saveDesign(s, 'Other', p)
  saveDesign(s, 'Main', p)
  const d = prepare(s, p).value,
    u = deliveries(s, 0)
  return { s, p, a, b, d, u }
}
test('delivery requires exact size and receipt, protects manual and foreign ownership', () => {
  const { s, p, d, u } = receiptCase()
  const snapshot = structuredClone(s.orders)
  d.steps[1] = 'owned'
  assert.equal(assign(d, u, u[0].key, 1), null)
  assert.equal(assign(d, u, u[0].key, 3), null)
  assert.equal(assign(d, u, u[2].key, 2), null)
  const next = assign(d, u, u[0].key, 0)
  assert.equal(assign(next, u, u[0].key, 0), null)
  assert.equal(assign(next, u, u[1].key, 0), null)
  s.designs[0].schedule = next
  assert.equal(assign(d, deliveries(s, 1), u[0].key, 0), null)
  assert.ok(!validLinks(next, deliveries(s, 1)))
  assert.deepEqual(assign(next, u, u[0].key, -1).steps, d.steps)
  assert.deepEqual(s.orders, snapshot)
  assert.deepEqual(s.cart, {})
})
test('partial returns hold the last copy only, declined restores eligibility, received invalidates', () => {
  const { s, p, d, u, a } = receiptCase()
  const linked = assign(assign(d, u, u[0].key, 0), u, u[1].key, 1)
  requestReturn(a, 0, 1, 0)
  assert.deepEqual(prepare(s, p, linked).invalid, [2])
  decide(a, a.returns[0], false, 'no')
  assert.ok(validLinks(linked, deliveries(s, 0)))
  requestReturn(a, 0, 1, 0)
  decide(a, a.returns[1], true, 'yes')
  assert.ok(!validLinks(linked, deliveries(s, 0)))
  receive(a, a.returns[1], 1, s.db, 0)
  const after = prepare(s, p, linked)
  assert.deepEqual(after.value.steps, ['owned', 'later', 'now', 'now'])
  assert.equal(after.value.links[0].key, u[0].key)
})
test('layout changes match positions before sequence, release removed links and protect manual copies', () => {
  const { s, p, d, u } = receiptCase()
  const next = assign(d, u, u[0].key, 1)
  assert.deepEqual(prepare(s, { ...p, budget: 900 }, next).value.steps, next.steps)
  const shifted = prepare(s, { ...p, items: [...p.items].reverse() }, next)
  assert.equal(shifted.value.links[2].key, u[0].key)
  assert.equal(prepare(s, stagedRoom([2, 1]), next).removed, 1)
})
test('legacy return decisions do not count pending or fully returned units', () => {
  const { s, a } = receiptCase()
  for (const step of [0, 1, 2, 3, 4, 5, 6]) {
    a.step = step
    assert.equal(deliveries(s, 0)[0].eligible, [3, 6].includes(step))
  }
})

import { unitStates, validReturns as checkUnits } from '../returns.ts'
import { returnImpact } from '../returnImpact.ts'
test('selected return touches only linked design, reprices replacement, retains discounted snapshot', () => {
  const { s, p, d, u, a } = receiptCase()
  s.designs[0].schedule = assign(d, u, u[0].key, 0)
  s.designs[1].schedule = assign(d, u, u[1].key, 0)
  const old = structuredClone(s)
  const fx = returnImpact(s, 1001, a, 0, [1])
  assert.deepEqual(
    fx.designs.map((x) => x.name),
    ['Main'],
  )
  assert.equal(fx.designs[0].extra, 13500)
  assert.deepEqual(s, old)
  assert.ok(requestReturn(a, 0, 1, 0, [1]))
  s.designs.reverse()
  assert.deepEqual(prepare(s, p, s.designs[0].schedule).invalid, [])
  assert.deepEqual(prepare(s, p, s.designs[1].schedule).invalid, [1])
  assert.ok(checkUnits(a))
  assert.ok(!requestReturn(a, 0, 1, 0, [1]))
  decide(a, a.returns[0], true, 'ok')
  receive(a, a.returns[0], 1, s.db, 0)
  assert.ok(!requestReturn(a, 0, 1, 0, [1]))
  assert.ok(requestReturn(a, 0, 1, 0, [2]))
  assert.ok(checkUnits(a))
  assert.deepEqual(a.lines, old.orders[0].parts[0].lines)
})
test('rejects malformed unit sets, preserves legacy highest rule and declined releases', () => {
  const { a } = receiptCase()
  for (const ids of [[1, 1], [0, 1], [2, 3], [1.5, 2], [1], [], ['1', 2]])
    assert.ok(!requestReturn(a, 0, 2, 1, ids))
  requestReturn(a, 0, 1, 0, [1])
  decide(a, a.returns[0], false, 'no')
  assert.deepEqual(unitStates(a, 0).available, [1, 2])
  requestReturn(a, 0, 1, 0)
  assert.deepEqual(unitStates(a, 0).available, [1])
  assert.ok(checkUnits(a))
  a.returns[1].units = [7]
  assert.ok(!checkUnits(a))
})

import { shipmentOptions, confirmShipment, marketKey, recommended } from '../shipping.ts'
test('combine only the selected maker and distinguish deferred payment from saving', () => {
  const s = initial(),
    d = prepare(s, stagedRoom([0, 2, 1, 2])).value
  d.steps = ['now', 'now', 'later', 'later']
  d.budget = 23000
  const old = structuredClone({ s, d })
  const q = shipmentOptions(s, d, 0, 'later')
  assert.equal(q.saving, 1500)
  assert.equal(q.deferred, 12000)
  assert.equal(q.before.now.total - q.after.now.total, 13500)
  assert.equal(q.after.balance, 14000)
  assert.equal(recommended(s, d, 0), 'later')
  assert.equal(shipmentOptions(s, d, 0, 'now').reason, 'budget')
  assert.deepEqual(q.next.steps, ['later', 'now', 'later', 'later'])
  assert.deepEqual({ s, d }, old)
  d.budget = 37000
  assert.equal(shipmentOptions(s, d, 0, 'now').reason, null)
  d.budget--
  assert.equal(shipmentOptions(s, d, 0, 'now').reason, 'budget')
})
test('blocked moves for pins, owned and purchased items, no fee, stock and pending orders', () => {
  const s = initial(),
    p = stagedRoom([0, 0, 0, 0]),
    d = prepare(s, p).value
  d.steps = ['owned', 'now', 'later', 'owned']
  d.links = [null, null, null, { key: 'a', previous: 'now' }]
  const calc = () => shipmentOptions(s, d, 0, 'now')
  assert.deepEqual(calc().moving, [2])
  assert.deepEqual(calc().group, [1, 2])
  d.fixed = [false, false, true, false]
  assert.equal(calc().reason, 'fixed')
  assert.equal(prepare(s, { ...p, items: [...p.items].reverse() }, d).value.fixed[1], true)
  d.fixed[2] = false
  s.stores[0].shipping = 0
  assert.equal(calc().reason, 'none')
  s.stores[0].shipping = 1500
  s.db[0].stock = 1
  assert.equal(calc().reason, 'stock')
  s.db[0].stock = 4
  s.cart = { '0-0': 1 }
  confirmOrder(s)
  assert.equal(calc().reason, 'transit')
  s.orders[0].parts[0].step = 3
  assert.equal(calc().reason, null)
})
test('stale prices, stock and shipping reject a previously valid draft', () => {
  const s = initial(),
    d = prepare(s, stagedRoom([0, 1])).value
  d.steps[1] = 'later'
  const token = marketKey(s, d)
  assert.ok(confirmShipment(s, d, 0, 'now', token))
  for (const mutate of [(x) => x.db[0].price++, (x) => x.db[1].stock--, (x) => x.stores[0].shipping++]) {
    const x = structuredClone(s)
    mutate(x)
    assert.equal(confirmShipment(x, d, 0, 'now', token), null)
  }
})

test('quote after topping up one size uses full maker rounding, shares freight and preserves outsider', () => {
  const s = initial(),
    d = prepare(s, stagedRoom([0, 1, 2])).value
  s.cart = { '0-0': 1, '0-6': 1 }
  s.coupon = true
  s.stores[0].discount = 17
  s.db[0].price = 12003
  s.db[1].price = 14503
  const original = structuredClone(s)
  const r = reviewPhase(s, d, 'now')
  assert.deepEqual(s, original)
  assert.equal(r.actual.before, 68732)
  assert.equal(r.actual.total, 89770)
  assert.equal(r.actual.increase, 21038)
  assert.equal(r.alternative.increase, 23503)
  assert.equal(r.actual.makers[0].discount, 2465)
  assert.equal(r.actual.makers[0].shipping, 0)
  assert.ok(r.actual.makers[0].shared)
  assert.equal(r.actual.makers[1].shipping, 1000)
  assert.ok(addPhase(s, d, 'now', r.token))
  assert.equal(sum(quote(s.cart, s.db, s.stores, s.coupon)), r.actual.total)
  assert.deepEqual(s.cart, { '0-0': 1, '0-6': 1, '0-1': 1, '1-2': 1 })
  assert.ok(s.coupon)
  assert.equal(s.orders.length, 0)
  const full = reviewPhase(s, d, 'now')
  assert.equal(full.actual.increase, 0)
  assert.ok(!full.allowed)
})
test('reject stale bag when other products, rates, coupon switch, shipment or availability changes', () => {
  const s = initial(),
    d = prepare(s, stagedRoom([0, 2])).value
  s.cart = { '0-6': 1, '2-4': 1 }
  s.coupon = true
  s.stores[0].discount = 12
  const r = reviewPhase(s, d, 'now')
  for (const edit of [
    (x) => (x.coupon = false),
    (x) => x.cart['0-6']++,
    (x) => x.stores[0].discount++,
    (x) => x.db[4].price++,
    (x) => x.stores[2].shipping++,
    (x) => (x.db[6].stock = 0),
    (x) => x.hidden.push(2),
    (x) => delete x.cart['2-4'],
  ]) {
    const other = structuredClone(s)
    edit(other)
    const before = structuredClone(other)
    assert.ok(!addPhase(other, d, 'now', r.token))
    assert.deepEqual(other, before)
  }
  s.db[6].stock = 0
  assert.ok(!reviewPhase(s, d, 'now').allowed)
})

import { gaps } from '../gaps.ts'
const atGap = (x, z, id = 0, a = 0) => ({ x, z, id, a })
const survey = (...items) => gaps({ ...empty(), items }, 0, initial().db)
test('clearances use nearest duplicate by index, strict projection, rotation and walls', () => {
  const a = atGap(30, 30),
    b = atGap(130, 30)
  const g = survey(a, atGap(260, 30), b, atGap(124, 116))
  assert.deepEqual([g.left.cm, g.right.cm, g.up.cm, g.down.cm, g.right.index], [30, 6, 30, 204, 2])
  assert.equal(survey({ ...a, a: 90 }, b).right.cm, 14)
  assert.equal(survey(a, atGap(124, 116)).right.cm, 276)
  assert.equal(survey(a, atGap(124, 115)).right.cm, 0)
  assert.equal(survey(a, atGap(124, 115)).right.clash, false)
  assert.equal(survey(a, atGap(123, 115)).right.clash, true)
  assert.equal(survey(a, { ...a }).left.clash, true)
  assert.equal(survey(atGap(0, 0)).left.cm, 0)
  assert.equal(survey(), null)
})
test('no floor obstruction from suspended or supported objects, no plan writes', () => {
  const a = atGap(30, 30),
    b = atGap(130, 30, 16),
    base = atGap(130, 30, 4)
  const snapshot = structuredClone([a, b, base])
  assert.equal(survey(a, atGap(128, 30, 22), atGap(128, 30, 34)).right.cm, 276)
  assert.equal(survey(a, b, base).right.index, 2)
  assert.equal(survey(b, base), null)
  assert.equal(survey(a, b).right.index, 1)
  assert.deepEqual([a, b, base], snapshot)
})
test('rugs with an explicit flag or legacy product labels leave the gap open', () => {
  const db = initial().db,
    plan = { ...empty(), items: [atGap(30, 30), atGap(140, 30, 2)] }
  for (const name of ['سجّادة خضراء', 'Woven rug', 'بساط']) {
    db[2].name = [name]
    assert.equal(gaps(plan, 0, db).right.index, -1)
    assert.equal(gaps(plan, 1, db), null)
  }
  db[2].name = ['Pattern']
  db[2].rug = true
  assert.equal(gaps(plan, 0, db).right.cm, 276)
})

import { suggest } from '../shift.ts'
const shifted = (items, side, target, openings = []) =>
  suggest({ ...empty(), items, openings }, 0, side, target, initial().db)
test('minimum straight move, fixed opposite wall, exact contact, duplicate and rotation', () => {
  const items = [atGap(30, 30), atGap(130, 30, 2)]
  const snapshot = structuredClone(items)
  const m = shifted(items, 'right', 20)
  assert.equal(m.distance, 14)
  assert.equal(m.next.items[0].x, 16)
  assert.equal(m.next.items[1], items[1])
  assert.deepEqual([m.after.right.cm, m.after.left.cm], [20, 16])
  assert.deepEqual(items, snapshot)
  assert.equal(shifted(items, 'right', 36).next.items[0].x, 0)
  assert.deepEqual(shifted(items, 'right', 37), { kind: 'wall', index: -1, max: 36 })
  assert.equal(shifted(items, 'right', 6), null)
  assert.equal(shifted([{ ...items[0], a: 90 }, items[1]], 'right', 20).distance, 6)
  assert.equal(shifted([items[0], atGap(130, 30)], 'right', 20).distance, 14)
  assert.equal(shifted([items[0], atGap(124, 30)], 'right', 20).distance, 20)
})
test('all sides, blocked path, carried lamp and intermediate door swing', () => {
  for (const [side, axis, value] of [
    ['left', 'x', 120],
    ['right', 'x', 80],
    ['up', 'z', 120],
    ['down', 'z', 80],
  ]) {
    const t = atGap(100, 100)
    const g = survey(t)[side]
    assert.equal(shifted([t], side, g.cm + 20).next.items[0][axis], value)
  }
  const items = [atGap(20, 30, 2), atGap(130, 30, 2)]
  assert.deepEqual(shifted(items, 'left', 250), { kind: 'item', index: 1, max: 92 })
  assert.equal(shifted(items, 'left', 92).kind, 'move')
  const door = { kind: 'door', wall: 'top', offset: 120, width: 60, reverse: false }
  const stop = shifted([items[0]], 'left', 250, [door])
  assert.deepEqual(stop, { kind: 'door', index: 0, max: 82 })
  assert.equal(shifted([items[0]], 'left', 82, [door]).kind, 'move')
  assert.equal(shifted([items[0]], 'left', 250, [{ ...door, kind: 'window' }]).kind, 'move')
  assert.equal(shifted([atGap(30, 30, 4), atGap(50, 40, 16)], 'left', 50).kind, 'carry')
  assert.equal(shifted([atGap(30, 30), atGap(50, 40)], 'left', 50).kind, 'overlap')
})

import { actual, applyCounts, countLine } from '../inventory.ts'
test('stocktake numeric input and blanks', () => {
  assert.equal(actual('  '), null)
  assert.equal(actual('٠'), 0)
  assert.equal(actual('۹٩9'), 999)
  for (const raw of ['1000', '-1', '+1', '1.2', '2e2', '١ ٢', 'NaN']) assert.ok(Number.isNaN(actual(raw)))
})
test('stocktake atomic batch, foreign shop, replay and preservation', () => {
  const s = fixture()
  s.stores[0].discount = 9
  s.photos[0] = '/room0.webp'
  const base = structuredClone(s),
    a = countLine(s.db[0], 0),
    b = countLine(s.db[1], 999)
  for (const lines of [
    [],
    [a, a],
    [a, countLine(s.db[2], 4)],
    [a, { ...b, qty: 1000 }],
    [a, { ...b, stock: 1 }],
    [a, { ...b, qty: 2.1 }],
  ]) {
    assert.equal(applyCounts(s, 0, lines), false)
    assert.deepEqual(s, base)
  }
  assert.ok(applyCounts(s, 0, [a, b]))
  assert.equal(applyCounts(s, 0, [a, b]), false)
  base.db[0].stock = 0
  base.db[1].stock = 999
  base.db[0].stockRevision = base.db[1].stockRevision = 1
  assert.deepEqual(s, base)
})
test('order and restocked return invalidate counts even at original stock', () => {
  const s = fixture(),
    batch = [countLine(s.db[1], 12), countLine(s.db[0], 3)]
  confirmOrder(s)
  assert.equal(applyCounts(s, 0, batch), false)
  const p = s.orders[0].parts[0]
  p.step = 3
  assert.ok(requestReturn(p, 0, 1, 1))
  const claim = p.returns[0]
  assert.ok(decide(p, claim, true, 'ok'))
  assert.ok(receive(p, claim, 1, s.db, 0))
  assert.equal(s.db[0].stock, 6)
  assert.equal(applyCounts(s, 0, batch), false)
  assert.equal(s.db[1].stock, 7)
})
