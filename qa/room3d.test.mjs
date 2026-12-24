import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { box, catalog, empty, overlap } from '../domain.ts'
import { movePiece, settle, wallGaps, SNAP } from '../drag.ts'
import { CEILING, furniture, HANG } from '../furniture.ts'

const plain = Object.fromEntries(['walnut', 'concrete', 'planks', 'cord', 'boucle'].map((k) => [k, new T.Texture()]))
const room = (...items) => ({ ...empty(), items })

test('dragging one piece leaves the other pieces alone and never mutates the plan', () => {
  const plan = room({ id: 0, x: 58, z: 102, a: 0 }, { id: 2, x: 162, z: 72, a: 0 })
  const before = structuredClone(plan)
  const next = movePiece(plan, 0, 150.4, 160.6, catalog)
  assert.deepEqual(next.items, [{ id: 0, x: 150, z: 161, a: 0 }, plan.items[1]])
  assert.deepEqual(plan, before)
  assert.equal(movePiece(plan, 0, 58.2, 101.9, catalog), plan, 'no move, no undo step')
  assert.equal(movePiece(plan, 7, 0, 0, catalog), plan)
  assert.equal(movePiece(plan, 0, NaN, 0, catalog), plan)
})
test('drag stays in the room, eases onto walls and respects rotation', () => {
  const plan = room({ id: 4, x: 100, z: 100, a: 90 })
  const b = box(plan.items[0])
  const at = (x, z) => {
    const { x: a, z: c } = settle(plan, 0, x, z, catalog)
    return [a, c]
  }
  assert.deepEqual(at(-500, -500), [0, 0])
  assert.deepEqual(at(5000, 5000), [400 - b.w, 320 - b.d])
  assert.deepEqual(at(SNAP, SNAP + 1), [0, SNAP + 1])
  assert.deepEqual(at(400 - b.w - SNAP, 320 - b.d - SNAP - 1), [400 - b.w, 320 - b.d - SNAP - 1])
  // The arrow buttons ask for exact steps.
  assert.equal(settle(plan, 0, 5, 50, catalog, 0).x, 5)
  // Nearly as wide as the room: settles on the nearer wall.
  const tight = { ...room({ id: 6, x: 3, z: 100, a: 0 }), w: 246 }
  assert.equal(settle(tight, 0, 4, 100, catalog).x, 6)
  assert.equal(settle({ ...tight, w: 200 }, 0, 0, 0, catalog), null)
})
test('a table lamp travels with its table and can be dragged off it', () => {
  const plan = room({ id: 12, x: 100, z: 100, a: 0 }, { id: 16, x: 160, z: 120, a: 0 })
  const moved = movePiece(plan, 0, 150, 130, catalog)
  assert.deepEqual(moved.items[1], { id: 16, x: 210, z: 150, a: 0 })
  assert.equal(overlap(moved), false)
  assert.deepEqual(movePiece(plan, 1, 20, 20, catalog).items[0], plan.items[0])
})
test('live clearances add up to the room size', () => {
  const plan = room({ id: 2, x: 162, z: 72, a: 0 })
  const g = wallGaps(plan, 0, catalog)
  assert.equal(g.left.cm + g.right.cm + 38, plan.w)
  assert.equal(g.up.cm + g.down.cm + 38, plan.d)
  assert.equal(wallGaps(plan, 1, catalog), null)
})
test('every 3D model has exactly the listed size and outward faces', () => {
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  for (const item of catalog) {
    const group = furniture(item, plain),
      bounds = new T.Box3()
    let volume = 0,
      triangles = 0
    for (const m of group.children) {
      const p = m.geometry.attributes.position
      triangles += p.count / 3
      assert.ok([...p.array].every(Number.isFinite), item.name[1])
      if (m.userData.fixture) {
        m.geometry.computeBoundingBox()
        assert.ok(m.geometry.boundingBox.max.y <= CEILING + 0.01, item.name[1])
        continue
      }
      m.geometry.computeBoundingBox()
      bounds.union(m.geometry.boundingBox)
      if (m.material.side !== T.FrontSide) continue
      for (let i = 0; i < p.count; i += 3)
        volume += a
          .fromBufferAttribute(p, i)
          .dot(b.fromBufferAttribute(p, i + 1).cross(c.fromBufferAttribute(p, i + 2)))
    }
    const base = group.userData.hanging ? HANG : 0
    for (const [real, listed] of [
      [bounds.min.x, -item.w / 2],
      [bounds.max.x, item.w / 2],
      [bounds.min.z, -item.d / 2],
      [bounds.max.z, item.d / 2],
      [bounds.min.y, base],
      [bounds.max.y, base + item.h],
    ])
      assert.ok(Math.abs(real - listed) < 0.02, `${item.name[1]} ${real} ${listed}`)
    assert.ok(volume > 0, item.name[1])
    assert.ok(triangles < 40000, `${item.name[1]} ${triangles}`)
    if (process.env.SHOW) console.log(item.name[1], item.w, 'triangles', triangles, 'volume', Math.round(volume / 6))
  }
})
