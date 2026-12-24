import * as T from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { model, type Item } from './domain.ts'

/** Assumed room height. The planner stores only width and depth. */
export const CEILING = 270
/** Bottom edge of hanging lamps above the floor. */
export const HANG = 162

export type Textures = Record<'walnut' | 'concrete' | 'planks' | 'cord' | 'boucle', T.Texture>

function greyscale(width: number, height: number, value: (x: number, y: number) => number) {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = Math.max(0, Math.min(255, value(x, y)))
      data.set([v, v, v, 255], 4 * (y * width + x))
    }
  const tex = new T.DataTexture(data, width, height)
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  return tile(tex)
}
function tile<X extends T.Texture>(tex: X) {
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}
export function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}
/** Woven fabrics are generated. Wood and concrete are small CC0 photographs listed in ASSETS.md. */
export function textures(load: (url: string) => T.Texture): Textures {
  const next = random(41)
  const fleck = Array.from({ length: 64 * 64 }, next)
  const at = (x: number, y: number) => fleck[(y & 63) * 64 + (x & 63)]
  return {
    walnut: tile(load('/room3d/walnut.webp')),
    concrete: tile(load('/room3d/concrete.webp')),
    planks: tile(load('/room3d/planks.webp')),
    // Eight wales across, each one round with a dark valley.
    cord: greyscale(128, 32, (x, y) => {
      const wale = Math.abs(Math.sin((x * Math.PI) / 16))
      return 96 + 150 * wale ** 0.6 + 14 * at(x, y)
    }),
    boucle: greyscale(128, 128, (x, y) => {
      const loop = (at(x >> 1, y >> 1) + at((x + 1) >> 1, (y + 1) >> 1) + at(x >> 2, (y >> 2) + 9)) / 3
      return 150 + 105 * loop
    }),
  }
}

type Grain = 'x' | 'y' | 'z' | 'cord'
/** Box-project texture coordinates in centimetres so patterns keep their real size on every piece. */
export function project(geometry: T.BufferGeometry, grain: Grain, size: number) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry
  const p = geo.attributes.position,
    side = geo.attributes.side,
    uv = new Float32Array(p.count * 2)
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1).sub(a)
    c.fromBufferAttribute(p, i + 2).sub(a)
    const n = b.cross(c),
      nx = Math.abs(n.x),
      ny = Math.abs(n.y),
      nz = Math.abs(n.z)
    // Cushions remember their sides, which keeps the seam between two directions straight.
    const face = side ? (['x', 'y', 'z'] as const)[side.getX(i)] : nx > ny && nx > nz ? 'x' : ny > nz ? 'y' : 'z'
    // Wales run up the front, across the top and down the back.
    let along: 'x' | 'y' | 'z' = grain === 'cord' ? (face === 'y' ? 'z' : 'y') : grain
    if (along === face) along = face === 'y' ? 'x' : 'y'
    const across = (['x', 'y', 'z'] as const).find((axis) => axis !== face && axis !== along)!
    for (let k = i; k < i + 3; k++) {
      a.fromBufferAttribute(p, k)
      uv[2 * k] = a[across] / size
      uv[2 * k + 1] = a[along] / size
    }
  }
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return geo
}

/** Rounded block with enough vertices on its flat faces to swell like a filled cushion. */
function pad(w: number, h: number, d: number, r: number, [bx, by, bz] = [0, 0, 0], taper = 0) {
  r = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)
  const line = (half: number) => {
    const arc = Array.from({ length: 5 }, (_, i) => half - r + r * Math.tan(((i / 4) * Math.PI) / 4)),
      flat = Array.from({ length: 5 }, (_, i) => ((i - 2) / 3) * (half - r))
    return [...arc.map((v) => -v).reverse(), ...flat, ...arc]
  }
  const half = [w / 2, h / 2, d / 2],
    lines = half.map(line),
    n = lines[0].length
  const position: number[] = [],
    side: number[] = [],
    index: number[] = []
  const v = new T.Vector3(),
    core = new T.Vector3()
  for (const [axis, sign] of [0, 1, 2].flatMap((q) => [
    [q, 1],
    [q, -1],
  ])) {
    const i = (axis + 1) % 3,
      j = (axis + 2) % 3,
      start = position.length / 3
    for (let s = 0; s < n; s++)
      for (let t = 0; t < n; t++) {
        const p = [0, 0, 0]
        p[axis] = half[axis] * sign
        p[i] = lines[i][s]
        p[j] = lines[j][t]
        core.fromArray(p.map((q, k) => Math.max(-(half[k] - r), Math.min(half[k] - r, q))))
        v.fromArray(p).sub(core).setLength(r).add(core)
        const x = v.x / half[0],
          y = v.y / half[1],
          z = v.z / half[2]
        v.x += bx * x * (1 - y * y) * (1 - z * z)
        v.y += by * y * (1 - x * x) * (1 - z * z)
        v.z += bz * z * (1 - x * x) * (1 - y * y)
        v.x *= 1 - (taper * (y + 1)) / 2
        position.push(v.x, v.y, v.z)
        side.push(axis)
        if (s && t) {
          const q = start + s * n + t
          index.push(...(sign > 0 ? [q - n - 1, q - 1, q, q - n - 1, q, q - n] : [q - n - 1, q, q - 1, q - n - 1, q - n, q]))
        }
      }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('side', new T.Float32BufferAttribute(side, 1))
  geo.setIndex(index)
  return toCreasedNormals(geo, 1.1)
}

/** Turned solid from [radius, height] points, optionally squared off in plan or fluted. */
function turned(
  profile: [number, number][],
  { w = 1, d = 1, power = 2, segments = 64, flute, crease = 0.6 }: Partial<{
    w: number
    d: number
    power: number
    segments: number
    flute: (angle: number, y: number) => number
    crease: number
  }> = {},
) {
  const geo = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(Math.max(0.0001, r), y)),
    segments,
  )
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      angle = Math.atan2(z, x)
    const plan =
      power === 2 ? 1 : (Math.abs(Math.cos(angle)) ** power + Math.abs(Math.sin(angle)) ** power) ** (-1 / power)
    const f = plan * (flute?.(angle, p.getY(i)) ?? 1)
    p.setXYZ(i, x * f * w, p.getY(i), z * f * d)
  }
  return toCreasedNormals(geo, crease)
}
/** Rounded disc or oval, r is the edge radius. */
function puck(w: number, h: number, d: number, r: number, power = 2, crown = 0) {
  r = Math.min(r, h / 2)
  const k = r / (Math.min(w, d) / 2)
  const edge = (from: number, y: number, sign: number): [number, number][] =>
    Array.from({ length: 6 }, (_, i) => {
      const a = from + (i * Math.PI) / 10
      return [1 - k + k * Math.cos(a), y + r * Math.sin(a) * 1 * sign]
    })
  const top = [1, 0.8, 0.55, 0.3, 0].map((t): [number, number] => [t * (1 - k), h + crown * (1 - t * t)])
  return turned(
    [
      [0, 0],
      [1 - k, 0],
      ...edge(-Math.PI / 2, r, 1),
      ...edge(0, h - r, 1),
      ...top,
    ].filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]) as [number, number][],
    { w: w / 2, d: d / 2, power, crease: 0.7 },
  )
}
const post = (top: number, bottom: number, h: number, segments = 20) =>
  toCreasedNormals(new T.CylinderGeometry(top, bottom, h, segments), 0.9)
const block = (w: number, h: number, d: number, r = 0.5) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)) as T.BufferGeometry

/** Leg between two points. */
function strut(from: T.Vector3, to: T.Vector3, r0: number, r1: number) {
  const geo = post(r1, r0, from.distanceTo(to), 16)
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), to.clone().sub(from).normalize())
  return { geo, at: from.clone().add(to).multiplyScalar(0.5), q }
}

/** Upholstered band that follows a path. `size` gives thickness and height at each point along it. */
function band(path: T.Vector3[], size: (t: number) => [number, number], steps = 72, power = 2.6) {
  const curve = new T.CatmullRomCurve3(path, false, 'centripetal'),
    around = 24,
    position: number[] = [],
    index: number[] = []
  // Extra rings close both ends in a soft dome.
  const cap = [0, 0.45, 0.75, 0.94]
  const rings = [
    ...cap.map((s) => ({ t: 0, s, push: -Math.sqrt(1 - s * s) })),
    ...Array.from({ length: steps + 1 }, (_, i) => ({ t: i / steps, s: 1, push: 0 })),
    ...cap.slice().reverse().map((s) => ({ t: 1, s, push: Math.sqrt(1 - s * s) })),
  ]
  for (const { t, s, push } of rings) {
    const at = curve.getPointAt(t),
      tangent = curve.getTangentAt(t)
    const out = new T.Vector3(at.x, 0, at.z)
    out.addScaledVector(tangent, -out.dot(tangent)).normalize()
    const up = new T.Vector3().crossVectors(tangent, out).normalize()
    const [a, b] = size(t)
    at.addScaledVector(tangent, push * Math.min(a, b) * 0.5)
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * Math.PI * 2,
        c = Math.cos(angle),
        q = Math.sin(angle)
      const f = (Math.abs(c) ** power + Math.abs(q) ** power) ** (-1 / power) * s
      const p = at.clone().addScaledVector(out, (c * f * a) / 2).addScaledVector(up, (q * f * b) / 2)
      position.push(p.x, p.y, p.z)
    }
  }
  for (let r = 1; r < rings.length; r++)
    for (let i = 0; i < around; i++) {
      const j = (i + 1) % around,
        a = (r - 1) * around,
        b = r * around
      index.push(a + i, b + j, b + i, a + i, a + j, b + j)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setIndex(index)
  return toCreasedNormals(geo, 1.2)
}
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

/**
 * Builds one product at its catalogue size, front facing +z and standing on y = 0.
 * Children marked `userData.fixture` (cord, tree) are not part of the product's own dimensions.
 */
export function furniture(v: Item, tex: Textures) {
  const { w, d, h, color: c } = v,
    p = model(v)
  const kinds = new Map<string, { material: T.Material; parts: T.BufferGeometry[]; fixture: boolean }>()
  let fixture = false
  type Finish = { key: string; make: () => T.Material; grain: Grain; size: number }
  const standard = (key: string, options: T.MeshStandardMaterialParameters, grain: Grain = 'y', size = 90): Finish => ({
    key,
    make: () => new T.MeshStandardMaterial(options),
    grain,
    size,
  })
  const physical = (key: string, options: T.MeshPhysicalMaterialParameters, grain: Grain = 'y', size = 90): Finish => ({
    key,
    make: () => new T.MeshPhysicalMaterial(options),
    grain,
    size,
  })
  const wood = (color = c, grain: Grain = 'x') => ({
    ...standard('wood' + color, { color: new T.Color(color).lerp(new T.Color('#1c1a10'), 0.42).offsetHSL(0.022, -0.1, 0), map: tex.walnut, bumpMap: tex.walnut, bumpScale: 0.25, roughness: 0.5 }),
    grain,
  })
  const sheen = { sheen: 1, sheenRoughness: 0.45, sheenColor: new T.Color(c).lerp(new T.Color('#fff'), 0.06) }
  // Eight wales to a 13 cm tile.
  // Light lifts the catalogue swatch, so cloth starts slightly deeper to land on the photographed tone.
  const dye = (color: string, depth = 0.4) => new T.Color(color).lerp(new T.Color('#0c0805'), depth)
  const cord = physical(
    'cord',
    { color: dye(c), map: tex.cord, bumpMap: tex.cord, bumpScale: 2.2, roughness: 0.92, ...sheen, sheen: 0.4 },
    'cord',
    13,
  )
  const boucle = (color = c) =>
    physical('boucle' + color, { color: dye(color), map: tex.boucle, bumpMap: tex.boucle, bumpScale: 1.3, roughness: 0.96 }, 'y', 26)
  const velvet = physical('velvet', { color: dye(c), map: tex.boucle, roughness: 0.78, ...sheen }, 'y', 70)
  const leather = (color = '#1b1c1c') =>
    physical('leather', { color, bumpMap: tex.boucle, bumpScale: 0.3, roughness: 0.46 }, 'y', 18)
  const steel = (color = '#1a1d1d') => standard('steel' + color, { color, roughness: 0.42, metalness: 0.55 })
  const lacquer = (color = c) =>
    physical('lacquer' + color, { color: dye(color, 0.3), roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12 })
  const ebony = standard('ebony', { color: '#1d1c1b', map: tex.walnut, roughness: 0.5 })
  const cream = standard('cream', {
    color: '#f3dfbd',
    emissive: '#ffb765',
    emissiveIntensity: 0.55,
    roughness: 0.8,
    side: T.BackSide,
  })
  const glow: Finish = { key: 'glow', make: () => new T.MeshBasicMaterial({ color: '#ffe3b3' }), grain: 'y', size: 90 }

  function add(geo: T.BufferGeometry, finish: Finish, x = 0, y = 0, z = 0, turn?: T.Euler | T.Quaternion) {
    const g = project(geo, finish.grain, finish.size)
    const q = turn instanceof T.Euler ? new T.Quaternion().setFromEuler(turn) : (turn ?? new T.Quaternion())
    g.applyMatrix4(new T.Matrix4().compose(V(x, y, z), q, V(1, 1, 1)))
    const key = finish.key + fixture
    if (!kinds.has(key)) kinds.set(key, { material: finish.make(), parts: [], fixture })
    kinds.get(key)!.parts.push(g)
  }
  function leg(from: T.Vector3, to: T.Vector3, r0: number, r1: number, finish: Finish) {
    const { geo, at, q } = strut(from, to, r0, r1)
    add(geo, finish, at.x, at.y, at.z, q)
  }
  function shade(outside: [number, number][], finish: Finish, x = 0, z = 0) {
    add(turned(outside), finish, x, 0, z)
    add(turned(outside.map(([r, y]): [number, number] => [Math.max(0, r - 0.35), y - 0.2])), cream, x, 0, z)
    // A thin rim closes the gap between the painted shell and its pale lining.
    const [r, y] = outside[0]
    add(turned([[r - 0.4, y - 0.2], [r + 0.15, y - 0.2], [r + 0.15, y + 0.5]]), finish, x, 0, z)
  }
  const each = (x: number, z: number, fn: (sx: number, sz: number) => void) => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) fn(a * x, b * z)
  }
  let lamp: T.Vector3 | undefined

  if (p === 0) {
    const arm = w * 0.27
    each(w * 0.34, d * 0.35, (x, z) => add(block(w * 0.15, h * 0.12, d * 0.14, 1.2), wood('#5a3a28'), x, h * 0.06, z))
    add(pad(w * 0.9, h * 0.3, d * 0.88, h * 0.1), cord, 0, h * 0.25, 0)
    add(pad(w * 0.8, h * 0.62, d * 0.36, h * 0.17, [1, 3, 3], 0.1), cord, 0, h * 0.67, -d * 0.29, new T.Euler(-0.13, 0, 0))
    add(pad(w - arm * 1.7, h * 0.36, d * 0.78, h * 0.15, [1, 4.5, 3]), cord, 0, h * 0.37, d * 0.09)
    for (const s of [-1, 1])
      add(pad(arm, h * 0.64, d * 0.93, arm * 0.49, [2, 1.5, 2.5]), cord, s * (w / 2 - arm / 2), h * 0.41, d * 0.03)
  } else if (p === 3) {
    const arm = Math.min(w * 0.115, d * 0.3),
      half = (w - arm * 2) / 2
    add(block(w * 0.95, 4, d * 0.9, 1), steel(), 0, 2, 0)
    add(pad(w - arm, h * 0.34, d * 0.93, 4), boucle(), 0, h * 0.22, 0)
    add(pad(w - 2, h * 0.78, d * 0.2, 6), boucle(), 0, h * 0.43, -d * 0.4)
    for (const s of [-1, 1]) {
      add(pad(arm, h * 0.75, d, 6, [0.8, 0.8, 0.8]), boucle(), s * (w / 2 - arm / 2), h * 0.415, 0)
      add(pad(half - 0.6, h * 0.23, d * 0.78, 6, [0.4, 2.4, 1.4]), boucle(), (s * half) / 2, h * 0.43, d * 0.1)
      add(pad(half - 1, h * 0.5, d * 0.23, 8, [0.5, 2, 3.5]), boucle(), (s * half) / 2, h * 0.73, -d * 0.24, new T.Euler(-0.13, 0, 0))
      const size = Math.min(h * 0.46, half * 0.45)
      const cushion = () => pad(size, size, 5, 2.4, [-1.5, -1.5, 6.5])
      add(cushion(), boucle('#31401f'), s * (half - size * 0.42), h * 0.52 + size * 0.44, -d * 0.04, new T.Euler(-0.3, s * -0.28, s * 0.06))
      add(cushion(), boucle(), s * (half - size * 1.12), h * 0.52 + size * 0.44, d * 0.02, new T.Euler(-0.34, s * -0.12, s * -0.09))
    }
  } else if (p === 12) {
    const timber = wood('#6b4029')
    add(pad(w, h * 0.4, d, h * 0.19, [0, 0.8, 0.6]), cord, 0, h * 0.8, 0)
    each(w * 0.445, d * 0.36, (x, z) => leg(V(x * 1.02, 0, z * 1.04), V(x, h * 0.62, z), 1.3, 2.1, { ...timber, grain: 'y' }))
    for (const z of [-1, 1]) {
      add(block(w * 0.89, 3.2, 2.4), timber, 0, h * 0.57, z * d * 0.36)
      add(block(w * 0.89, 1.8, d * 0.2), timber, 0, h * 0.24, z * d * 0.24)
    }
    add(block(w * 0.89, 1.8, d * 0.2), timber, 0, h * 0.24, 0)
    for (const x of [-1, 1]) {
      add(block(2.4, 3.2, d * 0.72), { ...timber, grain: 'z' }, x * w * 0.445, h * 0.57, 0)
      add(block(2, 1.8, d * 0.72), { ...timber, grain: 'z' }, x * w * 0.448, h * 0.22, 0)
    }
  } else if (p === 13) {
    const metal = steel(c)
    add(puck(w, 2, d, 0.8), metal)
    add(post(1.35, 1.5, h - 1), metal, 0, (h - 1) / 2, 0)
    add(new T.SphereGeometry(1.35, 16, 10).toNonIndexed(), metal, 0, h - 1.35, 0)
    for (const [side, joint, tip, yaw] of [
      [1, 0.88, 0.965, 0.35],
      [-1, 0.79, 0.925, -0.3],
      [1, 0.72, 0.815, -0.45],
      [-1, 0.63, 0.75, 0.4],
      [1, 0.55, 0.65, 0.2],
    ]) {
      const reach = side * w * 0.4,
        rise = (tip - joint) * h
      const path = new T.CatmullRomCurve3([
        V(0, joint * h, 0),
        V(reach * 0.2, joint * h + rise * 0.24, 0),
        V(reach * 0.72, joint * h + rise * 0.56, 0),
        V(reach * 0.96, joint * h + rise * 0.8, 0),
        V(reach, joint * h + rise, 0),
      ])
      const turn = new T.Euler(0, yaw, 0)
      add(new T.TubeGeometry(path, 24, 0.95, 10).toNonIndexed(), metal, 0, 0, 0, turn)
      const end = V(reach, joint * h + rise, 0).applyEuler(turn)
      add(new T.SphereGeometry(1.35, 14, 10).toNonIndexed(), metal, end.x, end.y, end.z)
    }
  } else if (p === 14) {
    const glaze = physical('glaze', { color: dye(c, 0.2), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06 })
    const r = w / 2
    const ribs = (angle: number, y: number) => {
      const t = y / h
      const fade = Math.min(1, Math.max(0, (t - 0.07) / 0.08), Math.max(0, (0.86 - t) / 0.08))
      return 1 + fade * 0.045 * (Math.abs(Math.sin(angle * 12)) - 0.5)
    }
    const waist = Array.from({ length: 25 }, (_, i): [number, number] => {
      const t = i / 24,
        y = 0.05 + t * 0.83
      const flare = y < 0.5 ? 0.25 + 0.175 * ((0.5 - y) / 0.45) ** 1.12 : 0.25 + 0.2 * ((y - 0.5) / 0.38) ** 1.1
      return [r * 2 * flare, y * h]
    })
    add(turned([[0, 0], [r * 0.84, 0], [r * 0.87, h * 0.012], [r * 0.87, h * 0.035], [r * 0.82, h * 0.05]]), glaze)
    add(turned(waist, { segments: 160, flute: ribs, crease: 1 }), glaze)
    const rim = puck(w, h * 0.115, d, 1.6)
    rim.translate(0, h * 0.885, 0)
    add(rim, glaze)
  } else if (p === 15) {
    const top = puck(w, 4.4, d, 1.3)
    top.translate(0, h - 4.4, 0)
    add(top, wood())
    add(
      turned([[1, 0], [1, h * 0.25], [1, h * 0.5], [1, h * 0.75], [1, h - 4.4]], {
        w: w * 0.205,
        d: d * 0.205,
        segments: 288,
        flute: (angle) => 0.955 + 0.045 * Math.abs(Math.sin(angle * 18)) ** 0.7,
        crease: 0.75,
      }),
      wood(c, 'y'),
    )
  } else if (p === 16) {
    each(w * 0.36, d * 0.34, (x, z) =>
      leg(V(x * 1.16, 0, z * 1.2), V(x * 0.86, h * 0.49, z * 0.86), 1.2, 2.5, wood('#75452e', 'y')),
    )
    const seat = puck(w * 0.95, h * 0.17, d * 0.93, h * 0.075, 2.8, 1.6)
    seat.translate(0, h * 0.44, d * 0.02)
    add(seat, velvet)
    const half = [
      V(w * 0.4, h * 0.56, d * 0.2),
      V(w * 0.435, h * 0.7, d * 0.17),
      V(w * 0.445, h * 0.82, d * 0.06),
      V(w * 0.43, h * 0.87, -d * 0.12),
      V(w * 0.33, h * 0.885, -d * 0.31),
      V(w * 0.17, h * 0.89, -d * 0.4),
    ]
    const path = [...half, V(0, h * 0.892, -d * 0.425), ...half.slice().reverse().map((q) => V(-q.x, q.y, q.z))]
    add(band(path, (t) => {
      const back = Math.sin(Math.PI * t) ** 0.8
      return [6 + 1.6 * back, 7.5 + h * 0.13 * back]
    }), velvet)
  } else if (p === 10) {
    const seat = pad(w * 0.86, 5, d * 0.8, 2.4, [0, 0.9, 0])
    add(seat, leather(), 0, h * 0.545, d * 0.03)
    for (const s of [-1, 1]) {
      leg(V(s * w * 0.47, 0, d * 0.46), V(s * w * 0.43, h * 0.76, d * 0.25), 1.35, 1.9, ebony)
      leg(V(s * w * 0.41, 0, -d * 0.45), V(s * w * 0.34, h * 0.86, -d * 0.34), 1.35, 1.9, ebony)
      add(block(2.4, 3.6, d * 0.66), ebony, s * w * 0.415, h * 0.5, 0)
    }
    for (const z of [0.31, -0.33]) add(block(w * 0.8, 3.6, 2.4), ebony, 0, h * 0.5, z * d)
    const half = [
      V(w * 0.44, h * 0.775, d * 0.3),
      V(w * 0.462, h * 0.795, d * 0.1),
      V(w * 0.44, h * 0.84, -d * 0.12),
      V(w * 0.33, h * 0.895, -d * 0.34),
      V(w * 0.16, h * 0.925, -d * 0.44),
    ]
    const path = [...half, V(0, h * 0.93, -d * 0.465), ...half.slice().reverse().map((q) => V(-q.x, q.y, q.z))]
    add(band(path, (t) => {
      const back = Math.max(0, Math.sin(Math.PI * t) - 0.35) / 0.65
      return [2.6, 3.2 + h * 0.105 * back]
    }, 64, 3), ebony)
  } else if (p === 7) {
    const black = steel()
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i * Math.PI * 2) / 5,
        x = Math.cos(a) * w * 0.44,
        z = Math.sin(a) * d * 0.44
      leg(V(x, 7.6, z), V(0, 11.5, 0), 1.7, 2.8, black)
      add(post(2.9, 2.9, 4), black, x, 2.9, z, new T.Euler(0, -a - Math.PI / 2, Math.PI / 2, 'YXZ'))
      add(post(1, 1, 4), black, x, 6.2, z)
    }
    add(post(3.4, 4, 8), black, 0, 11, 0)
    add(post(2, 2, h * 0.32), black, 0, h * 0.24, 0)
    add(block(24, 3, 22, 1), black, 0, h * 0.375, 0)
    add(pad(w * 0.86, h * 0.1, d * 0.84, h * 0.045, [0.5, 1.8, 1]), velvet, 0, h * 0.435, d * 0.05)
    const shell = Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * Math.PI
      return V(Math.cos(a) * w * 0.455, h * (0.475 + 0.02 * Math.sin(a)), d * 0.16 - Math.sin(a) * d * 0.5)
    })
    add(band(shell, (t) => [4.6, h * (0.13 + 0.08 * Math.sin(Math.PI * t))]), velvet)
    add(pad(w * 0.82, h * 0.52, 8, 3.8, [0, 1.5, 2.4], 0.2), velvet, 0, h * 0.72, -d * 0.36, new T.Euler(-0.15, 0, 0))
    add(pad(w * 0.68, h * 0.2, 5, 2.4, [0, 0.4, 1.6], 0.05), velvet, 0, h * 0.62, -d * 0.265, new T.Euler(-0.15, 0, 0))
    add(pad(w * 0.62, h * 0.2, 5, 2.4, [0, 0.4, 1.6], 0.07), velvet, 0, h * 0.83, -d * 0.33, new T.Euler(-0.15, 0, 0))
  } else if (p === 4) {
    const stone = standard('stone', { color: c, map: tex.concrete, bumpMap: tex.concrete, bumpScale: 0.5, roughness: 0.62 }, 'x', 70)
    const top = puck(w, h * 0.17, d, 1.2)
    top.translate(0, h * 0.83, 0)
    add(top, stone)
    add(turned([[0, 0], [0.98, 0], [1, 0.6], [1, h * 0.84]], { w: w * 0.27, d: d * 0.27 }), stone)
  } else if (p === 9) {
    const top = puck(w, 4.6, d, 1.4, 2.35)
    top.translate(0, h - 4.6, 0)
    add(top, wood())
    const r = Math.min(w * 0.11, d * 0.28)
    for (const s of [-1, 1]) add(turned([[0, 0], [0.98, 0], [1, 0.6], [1, h - 4.5]], { w: r, d: r }), wood(c, 'y'), s * w * 0.235)
  } else if (p === 6) {
    add(block(w, 5.5, d, 1.6), wood(), 0, h - 2.75, 0)
    for (const s of [-1, 1]) add(block(w * 0.165, h - 5.4, d * 0.78, 0.8), wood(c, 'y'), s * w * 0.375, (h - 5.4) / 2, 0)
  } else if (p === 5) {
    const pot = standard('pot', { color: c, map: tex.concrete, bumpMap: tex.concrete, bumpScale: 0.9, roughness: 0.86 }, 'y', 60)
    const r = w / 2
    add(
      turned([
        [0, 0], [r * 0.76, 0], [r * 0.79, 1], [r * 0.99, h - 2], [r, h - 1], [r * 0.98, h], [r * 0.9, h], [r * 0.88, h - 5], [0, h - 5],
      ]),
      pot,
    )
    add(turned([[r * 0.885, h - 4.6], [0, h - 4]]), standard('soil', { color: '#2e2620', roughness: 1 }))
  } else if ([1, 11, 17].includes(p)) {
    const r = w / 2
    if (p === 1) {
      const top = h,
        deep = Math.min(h * 0.4, w * 0.52)
      const dome = Array.from({ length: 22 }, (_, i): [number, number] => {
        const a = (i / 21) * (Math.PI / 2)
        return [r * Math.cos(a), top - deep + deep * Math.sin(a)]
      })
      shade(dome, lacquer())
      add(new T.SphereGeometry(w * 0.13, 24, 16).toNonIndexed(), glow, 0, top - deep + w * 0.05, 0)
      add(post(0.95, 0.95, top - deep * 0.4), steel(), 0, (top - deep * 0.4) / 2, 0)
      add(puck(w * 0.7, 2.2, d * 0.7, 0.8), steel())
      lamp = V(0, top - deep - 2, 0)
    } else {
      const profile: [number, number][] =
        p === 11
          ? [[1, 0], [1, 0.06], [0.985, 0.62], [0.96, 0.72], [0.9, 0.78], [0.6, 0.85], [0.3, 0.9], [0.085, 0.92], [0.075, 1], [0.0, 1]]
          : [[1, 0], [0.995, 0.035], [0.93, 0.085], [0.6, 0.35], [0.3, 0.6], [0.14, 0.735], [0.1, 0.79], [0.095, 0.99], [0.0, 1]]
      shade(profile.map(([a, b]): [number, number] => [a * r, b * h]), p === 17 ? lacquer() : physical('satin', { color: dye(c), roughness: 0.5, clearcoat: 0.25 }))
      add(new T.SphereGeometry(w * 0.075, 20, 14).toNonIndexed(), glow, 0, h * 0.22, 0)
      lamp = V(0, -2, 0)
    }
  } else if (p === 8) {
    // The shade hangs over the front corner so the whole lamp fills its square footprint.
    const r = w * 0.36,
      x = -w / 2 + r,
      z = d / 2 - r,
      foot = w * 0.27,
      px = w / 2 - foot,
      pz = -d / 2 + foot
    const low = h * 0.7,
      deep = h * 0.21
    add(turned([[0, 0], [foot, 0], [foot, 2], [foot * 0.94, 2.5], [0, 2.5]]), lacquer(), px, 0, pz)
    const path = new T.CatmullRomCurve3([
      V(px, 1, pz), V(px, h * 0.5, pz), V(px, h * 0.9, pz), V(px * 0.8 + x * 0.2, h * 0.975, pz * 0.8 + z * 0.2),
      V(px * 0.3 + x * 0.7, h * 0.978, pz * 0.3 + z * 0.7), V(x, h * 0.978, z),
    ])
    add(new T.TubeGeometry(path, 60, 0.6, 12).toNonIndexed(), lacquer())
    const dome = Array.from({ length: 16 }, (_, i): [number, number] => {
      const a = (i / 15) * (Math.PI / 2)
      return [r * Math.cos(a), low + deep * Math.sin(a)]
    })
    shade(dome, lacquer(), x, z)
    add(post(1.5, 1.8, h * 0.09), lacquer(), x, h * 0.955, z)
    add(new T.SphereGeometry(w * 0.13, 18, 12).toNonIndexed(), glow, x, low + 0.4, z)
    lamp = V(x, low - 1, z)
  } else {
    const side = 3,
      plinth = h * 0.11,
      count = Math.max(8, Math.round((w - side * 2) / 4)),
      pitch = (w - side * 2) / count
    add(block(w * 0.94, plinth, d * 0.86), ebony, 0, plinth / 2, -d * 0.02)
    add(block(w, 3, d, 0.6), wood(), 0, h - 1.5, 0)
    add(block(w, 2.4, d * 0.97, 0.5), wood(), 0, plinth + 1.2, -d * 0.015)
    for (const s of [-1, 1]) add(block(side, h - plinth, d, 0.6), wood(c, 'y'), s * (w - side) / 2, (h + plinth) / 2, 0)
    add(block(w - 2, h - plinth - 3, d - 5, 0.4), ebony, 0, (h + plinth) / 2, -2)
    for (let i = 0; i < count; i++)
      add(block(pitch * 0.62, h - plinth - 5.6, 3, 0.7), wood(c, 'y'), -w / 2 + side + pitch * (i + 0.5), (h + plinth) / 2 - 0.3, d / 2 - 2.1)
  }

  // Curves and tilts land close to the listed size. This last step makes it exact.
  const bounds = new T.Box3()
  for (const { parts } of kinds.values())
    for (const g of parts) {
      g.computeBoundingBox()
      bounds.union(g.boundingBox!)
    }
  const size = bounds.getSize(V(0, 0, 0)),
    centre = bounds.getCenter(V(0, 0, 0))
  const hanging = p === 11 || p === 17
  const exact = new T.Matrix4()
    .makeTranslation(0, hanging ? HANG : 0, 0)
    .multiply(new T.Matrix4().makeScale(w / size.x, h / size.y, d / size.z))
    .multiply(new T.Matrix4().makeTranslation(-centre.x, -bounds.min.y, -centre.z))
  for (const { parts } of kinds.values()) for (const g of parts) g.applyMatrix4(exact)
  lamp?.applyMatrix4(exact)

  fixture = true
  if (hanging) {
    const cable = steel('#151817'),
      from = HANG + h - 0.5
    add(post(0.45, 0.45, CEILING - from, 8), cable, 0, (CEILING + from) / 2, 0)
    add(post(5, 5, 2.4), cable, 0, CEILING - 1.2, 0)
  }
  if (p === 5) olive(v, add, tex)

  const group = new T.Group()
  for (const { material, parts, fixture: extra } of kinds.values()) {
    for (const g of parts)
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
    const m = new T.Mesh(mergeGeometries(parts), material)
    parts.forEach((g) => g.dispose())
    m.castShadow = !(material instanceof T.MeshBasicMaterial)
    m.receiveShadow = true
    m.userData.fixture = extra
    group.add(m)
  }
  group.userData.lamp = lamp
  group.userData.hanging = hanging
  return group
}

/** The planter is photographed with a young olive tree. It is styling, so it sits outside the listed size. */
function olive(
  v: Item,
  add: (geo: T.BufferGeometry, finish: { key: string; make: () => T.Material; grain: Grain; size: number }, x?: number, y?: number, z?: number, turn?: T.Euler | T.Quaternion) => void,
  tex: Textures,
) {
  const next = random(2026),
    r = v.w * 0.62,
    base = v.h - 5
  const bark = { key: 'bark', make: () => new T.MeshStandardMaterial({ color: '#8b7357', map: tex.concrete, bumpMap: tex.concrete, bumpScale: 1.5, roughness: 0.95 }), grain: 'y' as const, size: 30 }
  const leaf = (color: string) => ({ key: color, make: () => new T.MeshStandardMaterial({ color, roughness: 0.62, side: T.DoubleSide }), grain: 'y' as const, size: 30 })
  const greens = [leaf('#5d6b41'), leaf('#79865a'), leaf('#47542f')]
  const limb = (path: T.Vector3[], a: number, b: number) => {
    const curve = new T.CatmullRomCurve3(path)
    for (let i = 0; i < 7; i++) {
      const s = strut(curve.getPoint(i / 7), curve.getPoint((i + 1.08) / 7.08), a + ((b - a) * i) / 7, a + ((b - a) * (i + 1)) / 7)
      add(s.geo, bark, s.at.x, s.at.y, s.at.z, s.q)
    }
    return curve
  }
  limb([V(0, base, 0), V(2, base + 22, 1), V(-1, base + 44, 0), V(1, base + 56, 0)], 3.6, 2.6)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      reach = r * (0.55 + 0.45 * next()),
      top = base + 86 + 44 * next()
    const curve = limb(
      [V(1, base + 52, 0), V(Math.cos(a) * reach * 0.35, base + 70, Math.sin(a) * reach * 0.35), V(Math.cos(a) * reach, top, Math.sin(a) * reach)],
      1.7,
      0.35,
    )
    for (let k = 0; k < 95; k++) {
      const at = curve.getPoint(0.35 + 0.65 * next())
      const spread = 13
      at.add(V((next() - 0.5) * spread, (next() - 0.4) * spread, (next() - 0.5) * spread))
      const l = 5 + 3 * next()
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1.1, l / 2, 0.2, 0, l, 0, 0, 0, 0, 0, l, 0, -1.1, l / 2, 0.2], 3))
      geo.computeVertexNormals()
      add(geo, greens[k % 3], at.x, at.y, at.z, new T.Euler(next() * 2.6 - 0.8, next() * 6.28, next() * 1.6 - 0.8))
    }
  }
}
