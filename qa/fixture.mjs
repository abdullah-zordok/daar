import { initial, confirmOrder } from '../domain.ts'
import { snapshot } from '../snapshot.ts'

export function fixture() {
  const s = initial()
  s.cart = { '0-0': 2, '1-2': 1 }
  confirmOrder(s)
  s.orders[0].date = 1700000000000
  s.orders[0].parts[0].step = 3
  s.saved = [0, 2]
  s.cart = { '0-1': 1 }
  s.plan.items = [
    { id: 0, x: 30, z: 30, a: 0 },
    { id: 2, x: 130, z: 30, a: 0 },
  ]
  return JSON.parse(JSON.stringify(snapshot(s)))
}
