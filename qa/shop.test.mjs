import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, confirmOrder, empty, firstPrices, firstShipping, initial, key, reprice, shippingRates } from '../domain.ts'
import { finds, kindOf, kinds, plain } from '../catalogSearch.ts'
import { arrivalDays, cities, validArrival } from '../arrival.ts'
import { gapOf, tryPlan, tryRoom } from '../roomFit.ts'
import { project } from '../server/domain.ts'

const db = catalog
const search = (q) => db.filter((v) => !(v.id % 2) && finds(v, q)).map((v) => v.name[1])

test('search understands everyday words, spelling variants and the article', () => {
  for (const q of ['كرسي', 'كرسى', 'الكرسي', 'كراسي', 'chair'])
    for (const name of ['Sakan armchair', 'Work chair', 'Shade chair', 'Waraq chair']) assert.ok(search(q).includes(name), q + ' ' + name)
  assert.ok(search('كنبة').includes('Horizon sofa'))
  assert.ok(search('كنبه').includes('Horizon sofa'))
  assert.equal(search('لمبة').length, 4)
  assert.deepEqual(search('لمبة احمر').sort(), ['Dot lamp', 'Qamar floor lamp', 'Shafaq pendant'])
  assert.ok(search('ترابيزة قهوة').includes('Orbit coffee table'))
  assert.ok(search('نسيج').length >= 5)
  assert.equal(search('   ').length, 18)
  assert.equal(search('ثلاجة').length, 0)
  assert.equal(plain('أُرِيكَـة'), 'اريكه')
})
test('every piece has one kind and no kind is empty', () => {
  assert.deepEqual([...new Set(db.map(kindOf))].sort(), [...kinds.keys()])
})
test('saved copies move to current prices, edited prices and old orders stay', () => {
  const s = initial()
  s.db.forEach((v) => (v.price = firstPrices[v.p] * 100 + (v.id % 2) * 2500))
  s.stores.forEach((t, i) => (t.shipping = firstShipping[i]))
  s.db[2].price = 7777
  s.cart = { [key(s.db[0])]: 1 }
  assert.ok(confirmOrder(s))
  const next = reprice(s)
  assert.equal(next.db[0].price, 129000)
  assert.equal(next.db[1].price, 144000)
  assert.equal(next.db[2].price, 7777)
  assert.deepEqual(next.stores.map((t) => t.shipping), shippingRates)
  assert.equal(next.orders[0].parts[0].total, 13500)
  assert.equal(reprice(next), next, 'second pass changes nothing')
  // The cloud accepts that history beside the new rates.
  assert.equal(project(next, null).tables.orders[0].total, 13500)
})
test('delivery dates follow the slowest maker, the city and the Friday break', () => {
  const thursday = new Date(2026, 11, 24, 23, 30).getTime()
  const days = arrivalDays([3, 5], 0, thursday, 6)
  assert.equal(new Date(days[0]).toDateString(), new Date(2026, 11, 30).toDateString())
  assert.ok(days.every((d) => new Date(d).getDay() !== 5))
  assert.ok(days.every((d, i) => !i || d > days[i - 1]))
  assert.ok(arrivalDays([3], 8, thursday)[0] > arrivalDays([3], 0, thursday)[0])
  assert.ok(validArrival(undefined))
  assert.ok(!validArrival({ city: cities.length, day: days[0], slot: 0 }))
  assert.ok(!validArrival({ city: 0, day: days[0], slot: 9 }))
})
test('an order keeps its delivery in the cloud copy, and the server refuses a bad one', () => {
  const s = initial(),
    arrival = { city: 1, day: arrivalDays([3], 1)[0], slot: 1 }
  s.cart = { [key(s.db[0])]: 1 }
  confirmOrder(s, arrival)
  assert.deepEqual(project(s, null).state.orders[0].arrival, arrival)
  s.orders[0].arrival = { ...arrival, city: 99 }
  assert.throws(() => project(s, null), /delivery/)
})
test('room fit: roomy, tight, turned and too big', () => {
  const sofa = db[6]
  assert.equal(tryRoom(sofa, 400, 320, db).verdict, 'roomy')
  assert.equal(tryRoom(sofa, 400, 320, db).gap, 230)
  assert.equal(tryRoom(sofa, 240, 130, db).verdict, 'tight')
  const turned = tryRoom(sofa, 200, 300, db)
  assert.ok(turned.turned)
  assert.equal(turned.gap, 110)
  assert.equal(gapOf(turned.plan, turned.plan.items[0], db), 110)
  assert.equal(tryRoom(sofa, 200, 200, db).verdict, 'big')
  assert.equal(tryRoom(sofa, 200, 200, db).plan.items.length, 0)
  // A dining table is judged on both sides, not one.
  assert.equal(tryRoom(db[18], 300, 260, db).gap, 82)
})
test('room fit among planned furniture finds a free spot or says so', () => {
  const plan = { ...empty(), items: [{ id: 6, x: 0, z: 0, a: 0 }] }
  const free = tryPlan(db[0], plan, db)
  assert.equal(free.plan.items.length, 2)
  assert.deepEqual(free.plan.items[0], plan.items[0])
  assert.equal(tryPlan(db[6], { ...plan, w: 250, d: 150 }, db), null)
})
