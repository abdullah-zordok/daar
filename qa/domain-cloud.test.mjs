import './first-prices.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { project } from '../server/domain.ts'
import { fixture } from './fixture.mjs'
import { initial, confirmOrder } from '../domain.ts'
import { requestReturn, decide, receive } from '../returns.ts'
import { snapshot } from '../snapshot.ts'
test('two makers, calculated totals, safe capture', () => {
  const input = fixture(),
    { state, tables } = project(input, null)
  assert.equal(tables.orders[0].total, 34500)
  assert.equal(tables.order_items.length, 2)
  assert.equal(state.db[0].stock, 4)
  assert.equal(state.summary.cartTotal, 16000)
  assert.deepEqual(project(state, state).state, state)
  const local = initial()
  local.messages.push({ id: 1, seller: true })
  local.log = ['secret']
  local.reviews[1] = { reason: 'secret', image: new Blob(['secret']), status: 'pending' }
  assert.ok(!JSON.stringify(snapshot(local)).includes('secret'))
})
test('checkout, restock just once and immutable receipts', () => {
  const s = initial()
  s.cart = { '0-0': 2 }
  const before = project(s, null).state
  assert.ok(confirmOrder(s))
  const paid = project(s, before).state
  assert.equal(paid.db[0].stock, 4)
  const p = s.orders[0].parts[0]
  p.step = 3
  assert.ok(requestReturn(p, 0, 2, 1, [1, 2]))
  const r = p.returns[0]
  assert.ok(decide(p, r, true, 'ok'))
  assert.ok(receive(p, r, 1, s.db, 0))
  const restored = project(s, paid).state
  assert.equal(restored.db[0].stock, 5)
  assert.equal(project(s, restored).state.db[0].stock, 5)
  assert.throws(() => project(paid, restored))
  s.db[0].stock++
  assert.throws(() => project(s, restored))
  s.db[0].stock--
  r.good = 2
  assert.throws(() => project(s, restored))
})
test('reject invalid amounts, ids, malformed returns and arbitrary stock', () => {
  for (const mutate of [
    (x) => x.db[0].stock++,
    (x) => (x.db[1].id = 0),
    (x) => (x.cart['0-1'] = -1),
    (x) => x.orders[0].parts[0].total++,
    (x) => (x.orders[0].parts[0].lines[0].qty = 8),
    (x) => (x.orders[0].parts[0].returns = [{ id: 0, qty: 2, units: [1, 1], reason: 0, status: 'pending' }]),
    (x) => x.orders.push(x.orders[0]),
    (x) => (x.plan.items[0].x = 901),
  ]) {
    const data = fixture()
    mutate(data)
    assert.throws(() => project(data, null))
  }
  assert.throws(() => project({}, null))
})
