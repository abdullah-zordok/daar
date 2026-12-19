import { test } from 'node:test'
import assert from 'node:assert/strict'
import { entryKey, parseRoute, parcel, measure, newRoute, inspect } from '../entryCheck.ts'
const screen = (w, h) => ({ name: 'A', width: String(w), height: String(h) })
const box = { width: '90', depth: '60', height: '120', tilt: false }
function route(...gates) {
  return { ...newRoute(), gates }
}
test('door measurements require real values and support Arabic millimetre precision', () => {
  assert.equal(measure('٨٠٫٥'), 805)
  assert.equal(measure('۸۰,۵'), 805)
  assert.equal(measure('', true), 0)
  for (const v of ['', '0', '-8', '5.11', '1e3', 'abc', '١٢.٣٤']) assert.equal(measure(v), null)
  for (const r of [
    newRoute(),
    route(),
    route(screen(80, 200), screen('', 80)),
    { ...route(screen(80, 200)), margin: '-1' },
  ])
    assert.equal(inspect(r, box).status, 'incomplete')
  for (const key of ['width', 'height', 'depth'])
    assert.equal(inspect(route(screen(200, 200)), { ...box, [key]: '' }).status, 'incomplete')
})
test('two upright faces, six allowed faces with tilt, exact fit and per-edge clearance', () => {
  const r = { ...route(screen('64', '124')), margin: '٢' }
  const x = inspect(r, box)
  assert.equal(x.status, 'fits')
  assert.equal(x.best.tight.gap, 0)
  assert.equal(x.best.x, 1)
  assert.equal(x.choices.length, 2)
  const y = inspect({ ...r, margin: '2.1' }, box)
  assert.equal(y.status, 'blocked')
  assert.equal(y.best.tight.gap, -2)
  assert.equal(inspect(route(screen(92, 65)), box).status, 'blocked')
  const z = inspect(route(screen(92, 65)), { ...box, tilt: true })
  assert.equal(z.choices.length, 6)
  assert.equal(z.status, 'fits')
})
test('single orientation across every gate, no assumed turning space', () => {
  const b = { ...box, tilt: true }
  const a = screen(61, 91),
    c = screen(91, 61)
  assert.equal(inspect(route(a), b).status, 'fits')
  assert.equal(inspect(route(c), b).status, 'fits')
  assert.equal(inspect(route(a, c), b).status, 'blocked')
  const all = inspect(route(screen(100, 190), screen(83, 124)), box)
  assert.equal(all.best.tight.index, 1)
  assert.equal(all.best.tight.gap, 40)
})
test('room and unit identity, partial draft reload and corrupt records', () => {
  const r = newRoute()
  r.boxes.first = { ...parcel(), depth: '٥٠' }
  r.boxes.second = box
  assert.notEqual(entryKey('home', 'A'), entryKey('home', 'B'))
  assert.notEqual(entryKey('home', 'A'), entryKey('other', 'A'))
  assert.deepEqual(parseRoute(JSON.stringify(r)), r)
  for (const raw of ['null', '{', '{}', '{"gates":[],"margin":"","boxes":{}}'])
    assert.throws(() => parseRoute(raw))
})
