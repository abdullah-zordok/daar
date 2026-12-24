import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, model, obstructions, openingFrame, overlap, supports, type Item, type Opening, type Plan } from './domain'
import { movePiece, wallGaps } from './drag'
import { CEILING, furniture, project, textures, HANG } from './furniture'
import { sides } from './gaps'

const DOOR = 208,
  SILL = 88,
  LINTEL = 216,
  THICK = 10,
  START = { angle: -0.42, tilt: 0.42, zoom: 1 }
const wallNames = ['top', 'right', 'bottom', 'left'] as const
type Wall = (typeof wallNames)[number]

type Options = {
  canvas: HTMLCanvasElement
  labels: HTMLElement
  images: Record<string, TexImageSource>
  pick: (i: number) => void
  drop: (plan: Plan, i: number) => void
  measure: (cm: number) => string
  fail: () => void
}
export type Stage = ReturnType<typeof createStage>

/** Soft window light with mullion shadows, projected by the key light onto walls, floor and furniture. */
function windowLight() {
  const size = 256,
    data = new Uint8Array(size * size * 4)
  const soft = (v: number, a: number, b: number, e: number) =>
    T.MathUtils.smoothstep(v, a - e, a + e) * (1 - T.MathUtils.smoothstep(v, b - e, b + e))
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size + (y / size) * 0.16 - 0.08,
        v = y / size
      let light = 0
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++)
          light += soft(u, 0.13 + i * 0.19, 0.29 + i * 0.19, 0.014) * soft(v, 0.06 + j * 0.225, 0.262 + j * 0.225, 0.014)
      const level = 255 * (0.4 + 0.6 * Math.min(1, light))
      data.set([level, level * (0.965 + 0.035 * light), level * (0.93 + 0.02 * light), 255], 4 * (y * size + x))
    }
  const tex = new T.DataTexture(data, size, size)
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
/** Hazy garden seen through the windows. */
function garden() {
  const w = 64,
    h = 64,
    data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = y / h,
        leaf = Math.sin(x * 0.55 + Math.sin(y * 0.4) * 2) * Math.sin(y * 0.5 + x * 0.13)
      const tree = T.MathUtils.smoothstep(0.62 + 0.16 * Math.sin(x * 0.21) + 0.1 * leaf, t, t + 0.25)
      const sky = [226 - 14 * t, 234 - 4 * t, 236 + 6 * t],
        green = [150 + 22 * leaf, 164 + 20 * leaf, 132 + 18 * leaf]
      data.set([...sky.map((v, i) => v + (green[i] - v) * tree * 0.75), 255], 4 * (y * w + x))
    }
  const tex = new T.DataTexture(data, w, h)
  tex.colorSpace = T.SRGBColorSpace
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
/** Darkening where the floor meets the walls. */
function edgeShade(w: number, d: number) {
  const n = 96,
    data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = Math.min(x + 0.5, n - x - 0.5) * (w / n),
        b = Math.min(y + 0.5, n - y - 0.5) * (d / n)
      const v = 0.3 * Math.exp(-a / 22) + 0.3 * Math.exp(-b / 22)
      data.set([30, 26, 22, 255 * v], 4 * (y * n + x))
    }
  const tex = new T.DataTexture(data, n, n)
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

function release(root: T.Object3D) {
  root.traverse((m) => {
    if (!(m instanceof T.Mesh)) return
    m.geometry.dispose()
    for (const material of [m.material].flat()) material.dispose()
  })
  root.removeFromParent()
}

/** Shadow in the narrow gap under furniture: an upward depth view, blurred twice. */
function contactShadow(renderer: T.WebGLRenderer, scene: T.Scene) {
  const size = 512,
    reach = 26
  const options = { depthBuffer: true, type: T.UnsignedByteType }
  const targets = [new T.WebGLRenderTarget(size, size, options), new T.WebGLRenderTarget(size, size, options)]
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, reach)
  camera.layers.set(1)
  camera.rotation.x = Math.PI / 2
  const depth = new T.ShaderMaterial({
    vertexShader: 'varying float z;void main(){vec4 p=modelViewMatrix*vec4(position,1.);z=-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: `varying float z;void main(){float a=1.-clamp(z/${reach}.,0.,1.);gl_FragColor=vec4(vec3(0.),a*a);}`,
    side: T.DoubleSide,
  })
  const blur = new T.ShaderMaterial({
    uniforms: { map: { value: null }, step: { value: new T.Vector2() } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D map;uniform vec2 step;varying vec2 v;void main(){float a=0.,t=0.;
      for(int i=-8;i<=8;i++){float w=exp(-float(i*i)/28.);a+=w*texture2D(map,v+step*float(i)).a;t+=w;}
      gl_FragColor=vec4(0.,0.,0.,a/t);}`,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blur)
  quad.frustumCulled = false
  const flat = new T.Scene()
  flat.add(quad)
  const plane = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: targets[0].texture, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false }),
  )
  // The view from below is mirrored, so the plane is flipped on the same axis.
  plane.rotation.x = Math.PI / 2
  plane.material.side = T.BackSide
  plane.position.y = 0.12
  plane.renderOrder = 2
  scene.add(plane)
  return {
    resize(w: number, d: number) {
      Object.assign(camera, { left: -w / 2, right: w / 2, top: d / 2, bottom: -d / 2 })
      camera.updateProjectionMatrix()
      plane.scale.set(w, d, 1)
    },
    render(w: number, d: number) {
      const target = renderer.getRenderTarget(),
        alpha = renderer.getClearAlpha(),
        shadows = renderer.shadowMap.needsUpdate
      renderer.shadowMap.needsUpdate = false
      renderer.setClearAlpha(0)
      scene.overrideMaterial = depth
      renderer.setRenderTarget(targets[0])
      renderer.clear()
      renderer.render(scene, camera)
      scene.overrideMaterial = null
      for (const spread of [2.2, 1]) {
        blur.uniforms.map.value = targets[0].texture
        blur.uniforms.step.value.set(spread / w, 0)
        renderer.setRenderTarget(targets[1])
        renderer.clear()
        renderer.render(flat, camera0)
        blur.uniforms.map.value = targets[1].texture
        blur.uniforms.step.value.set(0, spread / d)
        renderer.setRenderTarget(targets[0])
        renderer.clear()
        renderer.render(flat, camera0)
      }
      renderer.setRenderTarget(target)
      renderer.setClearAlpha(alpha)
      renderer.shadowMap.needsUpdate = shadows
    },
    dispose() {
      targets.forEach((t) => t.dispose())
      depth.dispose()
      blur.dispose()
      quad.geometry.dispose()
      release(plane)
    },
  }
}
const camera0 = new T.Camera()

export function createStage({ canvas, labels, images, pick, drop, measure, fail }: Options) {
  const coarse = matchMedia('(pointer: coarse)').matches,
    still = matchMedia('(prefers-reduced-motion: reduce)').matches
  // Throws without WebGL. The caller then returns to the plan.
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  // Skips a blocking compile check and driver chatter in the console.
  renderer.debug.checkShaderErrors = false
  let ratio = Math.min(window.devicePixelRatio || 1, coarse ? 1.75 : 2)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.setClearColor(0, 0)

  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(27, 1, 20, 6000),
    tex = textures((url) => new T.Texture(images[url] as HTMLImageElement)),
    owned: { dispose: () => void }[] = Object.values(tex)
  const pmrem = new T.PMREMGenerator(renderer),
    studio = new RoomEnvironment(),
    environment = pmrem.fromScene(studio, 0.04)
  studio.dispose()
  pmrem.dispose()
  scene.environment = environment.texture
  scene.environmentIntensity = 0.32
  owned.push(environment)

  const sun = new T.SpotLight('#ffe9cc', 2.1, 0, 0.3, 0.05, 0)
  sun.map = windowLight()
  owned.push(sun.map)
  sun.castShadow = true
  sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048)
  sun.shadow.normalBias = 1.8
  sun.shadow.bias = -0.0004
  sun.shadow.radius = 3
  // A fixed pair of lamp lights keeps shaders compiled once, however many lamps are in the room.
  const lamps = [0, 1].map(() => new T.PointLight('#ffb670', 0, 300, 2))
  // Bounce from the pale floor keeps the two walls facing away from the window readable.
  scene.add(sun, sun.target, new T.HemisphereLight('#fff6ea', '#d8cbb9', 0.75), ...lamps)

  const view = garden()
  owned.push(view)
  const contact = contactShadow(renderer, scene)

  const pieces = new T.Group(),
    markers = new T.Group()
  scene.add(pieces, markers)
  let shell: { root: T.Group; walls: Record<Wall, { group: T.Group; materials: T.Material[] }>; textures: T.Texture[] } | null = null
  let models: { item: Item; group: T.Group }[] = []

  let plan: Plan = { w: 400, d: 320, floor: '#e2e5e4', items: [] },
    db: Item[] = [],
    selected = -1,
    live: Plan | null = null,
    room = ''

  // ---- Room shell -------------------------------------------------------------------------------
  function buildShell() {
    if (shell) {
      release(shell.root)
      shell.textures.forEach((t) => t.dispose())
    }
    const root = new T.Group(),
      { w, d } = plan
    // Everything on a wall is a box: u along the wall, y up, depth into the room.
    const slab = (wall: Wall, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number) => {
      const flat = wall === 'top' || wall === 'bottom',
        size = d1 - d0,
        mid = (d0 + d1) / 2
      const geo = new T.BoxGeometry(flat ? u1 - u0 : size, y1 - y0, flat ? size : u1 - u0).toNonIndexed()
      const inward = wall === 'top' || wall === 'left' ? mid : (wall === 'right' ? w : d) - mid
      const along = (u0 + u1) / 2
      geo.translate((flat ? along : inward) - w / 2, (y0 + y1) / 2, (flat ? inward : along) - d / 2)
      return geo as T.BufferGeometry
    }
    const base = slab('top', -THICK, w + THICK, -9, -0.4, -THICK, d + THICK)
    const ground = new T.Mesh(base, new T.MeshStandardMaterial({ color: '#b9b4ab', roughness: 0.95 }))
    root.add(ground)

    const tint = new T.Color(plan.floor),
      hsl = tint.getHSL({ h: 0, s: 0, l: 0 }),
      timber = hsl.h > 0.02 && hsl.h < 0.14 && hsl.s > 0.24 && hsl.l < 0.78
    const surface = new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2)
    const floor = new T.Mesh(
      project(surface as T.BufferGeometry, timber ? 'z' : 'x', timber ? 190 : 240),
      new T.MeshStandardMaterial({
        color: plan.floor,
        map: timber ? tex.planks : tex.concrete,
        bumpMap: timber ? tex.planks : tex.concrete,
        bumpScale: timber ? 0.6 : 0.25,
        roughness: timber ? 0.5 : 0.42,
        metalness: 0,
        envMapIntensity: 0.9,
      }),
    )
    floor.receiveShadow = true
    root.add(floor)
    if (!timber) {
      // Sixty-centimetre tiles give the eye a scale.
      const joints: T.BufferGeometry[] = []
      for (let x = 60; x < w; x += 60) joints.push(new T.PlaneGeometry(0.9, d).translate(x - w / 2, 0, 0))
      for (let z = 60; z < d; z += 60) joints.push(new T.PlaneGeometry(w, 0.9).translate(0, d / 2 - z, 0))
      if (joints.length) {
        const lines = new T.Mesh(
          mergeGeometries(joints).rotateX(-Math.PI / 2),
          new T.MeshBasicMaterial({ color: '#3c3a36', transparent: true, opacity: 0.17, depthWrite: false }),
        )
        lines.position.y = 0.05
        root.add(lines)
      }
      joints.forEach((g) => g.dispose())
    }
    const rim = edgeShade(w, d)
    const edges = new T.Mesh(
      new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ map: rim, transparent: true, depthWrite: false, toneMapped: false }),
    )
    edges.position.y = 0.08
    edges.renderOrder = 1
    root.add(edges)

    const blocked = new Set(obstructions(plan, db).map((h) => h.door))
    const walls = {} as Record<Wall, { group: T.Group; materials: T.Material[] }>
    for (const wall of wallNames) {
      const length = wall === 'top' || wall === 'bottom' ? w : d,
        reach = wall === 'top' || wall === 'bottom' ? THICK : 0
      const openings = (plan.openings ?? [])
        .map((o, i) => ({ ...o, i }))
        .filter((o) => o.wall === wall)
        .sort((a, b) => a.offset - b.offset)
      const parts: Record<string, T.BufferGeometry[]> = {}
      const put = (kind: string, ...args: [number, number, number, number, number, number]) =>
        (parts[kind] ??= []).push(slab(wall, ...args))
      const curb: T.BufferGeometry[] = []
      let from = -reach
      const run = (to: number) => {
        if (to - from > 0.01) {
          put('wall', from, to, 0, CEILING, -THICK, 0)
          const a = Math.max(0, from),
            b = Math.min(length, to)
          put('trim', a, b, 0, 9, 0, 1.3)
          curb.push(slab(wall, from + 0.2, to - 0.2, -0.3, 5, -THICK + 0.3, -0.3))
        }
      }
      for (const o of openings) {
        run(o.offset)
        const a = o.offset,
          b = o.offset + o.width,
          door = o.kind === 'door',
          low = door ? 0 : SILL,
          high = door ? DOOR : LINTEL
        put('wall', a, b, high, CEILING, -THICK, 0)
        if (!door) {
          put('wall', a, b, 0, SILL, -THICK, 0)
          put('trim', a, b, 0, 9, 0, 1.3)
          put('trim', a - 2, b + 2, SILL - 2.5, SILL, -THICK, 5)
          curb.push(slab(wall, a, b, -0.3, 5, -THICK + 0.3, -0.3))
        }
        const kind = door ? 'casing' : 'steel',
          t = door ? Math.min(6, o.width * 0.12) : 3
        put(kind, a, a + t, low, high, -THICK - 0.5, 1)
        put(kind, b - t, b, low, high, -THICK - 0.5, 1)
        put(kind, a, b, high - t, high, -THICK - 0.5, 1)
        if (!door) {
          put('steel', a, b, SILL, SILL + t, -THICK - 0.5, 0.6)
          const panes = Math.max(1, Math.round(o.width / 42))
          for (let i = 1; i < panes; i++) {
            const u = a + (o.width * i) / panes
            put('steel', u - 0.9, u + 0.9, SILL, LINTEL, -8, -4)
          }
          for (const y of [SILL + (LINTEL - SILL) / 3, SILL + ((LINTEL - SILL) * 2) / 3]) put('steel', a, b, y - 0.9, y + 0.9, -8, -4)
        }
        put(door ? 'hall' : 'glass', a, b, low, high, -THICK + 0.4, -THICK + 0.8)
        from = b
      }
      run(length + reach)

      const group = new T.Group()
      const finish: Record<string, () => T.Material> = {
        wall: () => new T.MeshStandardMaterial({ color: '#c4bbae', map: tex.concrete, bumpMap: tex.concrete, bumpScale: 0.5, roughness: 0.93 }),
        trim: () => new T.MeshStandardMaterial({ color: '#efebe4', roughness: 0.6 }),
        casing: () => new T.MeshStandardMaterial({ color: '#efebe4', roughness: 0.6 }),
        steel: () => new T.MeshStandardMaterial({ color: '#1c201f', roughness: 0.45, metalness: 0.4 }),
        glass: () => new T.MeshBasicMaterial({ map: view }),
        hall: () => new T.MeshBasicMaterial({ color: '#8b8175' }),
        leaf: () => new T.MeshStandardMaterial({ color: '#5f4430', map: tex.walnut, roughness: 0.55 }),
        handle: () => new T.MeshStandardMaterial({ color: '#2b2e2d', roughness: 0.35, metalness: 0.7 }),
      }
      for (const [kind, list] of Object.entries(parts)) {
        const merged = mergeGeometries(list)
        list.forEach((g) => g.dispose())
        // Each pane shows the whole view, everything else keeps its texture at real size.
        const m = new T.Mesh(kind === 'glass' ? merged : project(merged, 'y', 240), finish[kind]())
        m.receiveShadow = kind !== 'glass' && kind !== 'hall'
        group.add(m)
      }
      for (const o of openings) if (o.kind === 'door') group.add(...swing(o, blocked.has(o.i), finish))
      root.add(group)
      if (curb.length) {
        const low = new T.Mesh(mergeGeometries(curb), new T.MeshStandardMaterial({ color: '#c9c1b5', roughness: 0.9 }))
        low.receiveShadow = true
        root.add(low)
      }
      curb.forEach((g) => g.dispose())
      // Openings stay readable on the floor plan edge when their wall is hidden.
      for (const o of openings) {
        const mark = new T.Mesh(
          o.kind === 'window' ? slab(wall, o.offset, o.offset + o.width, 4.6, 6, -7.5, -2.5) : slab(wall, o.offset, o.offset + o.width, -0.35, 0.1, -THICK, 0),
          new T.MeshStandardMaterial({ color: o.kind === 'window' ? '#3d8ba6' : '#8d6a50', roughness: 0.5 }),
        )
        root.add(mark)
        if (o.kind === 'door') root.add(arc(o, blocked.has(o.i)))
      }
      const materials: T.Material[] = []
      group.traverse((m) => m instanceof T.Mesh && materials.push(m.material))
      walls[wall] = { group, materials }
    }
    shell = { root, walls, textures: [rim] }
    scene.add(root)

    // Key light from the front left, wide enough for the whole room and its shadows.
    const radius = Math.hypot(w, d, CEILING) / 2 + 12,
      far = 1500 + radius
    sun.target.position.set(0, CEILING * 0.36, 0)
    sun.position.set(-0.52, 0.86, 0.95).normalize().multiplyScalar(far).add(sun.target.position)
    sun.angle = Math.atan(radius / far)
    sun.shadow.camera.near = far - radius * 1.3
    sun.shadow.camera.far = far + radius * 1.3
    contact.resize(w, d)
  }
  /** Door leaf. It stands open, or barely ajar when furniture is in its way. */
  function swing(o: Opening, blocked: boolean, finish: Record<string, () => T.Material>) {
    const f = openingFrame(plan, o),
      angle = blocked ? 0.22 : 1.2
    const width = o.width - 3,
      x = Math.cos(angle) * f.ux + Math.sin(angle) * f.vx,
      z = Math.cos(angle) * f.uz + Math.sin(angle) * f.vz
    const place = (m: T.Mesh, along: number, y: number) => {
      m.position.set(f.x - plan.w / 2 + f.ux * 1.5 + x * along, y, f.z - plan.d / 2 + f.uz * 1.5 + z * along)
      m.rotation.y = Math.atan2(-z, x)
      return m
    }
    const leaf = new T.Mesh(project(new T.BoxGeometry(width, DOOR - 5, 4), 'y', 110), finish.leaf())
    leaf.receiveShadow = true
    const handle = new T.Mesh(new T.BoxGeometry(11, 1.6, 10), finish.handle())
    return [place(leaf, width / 2, (DOOR - 5) / 2 + 0.6), place(handle, width - 11, 100)]
  }
  function arc(o: Opening, blocked: boolean) {
    const f = openingFrame(plan, o),
      group = new T.Group(),
      color = blocked ? '#c23a1f' : '#0b6b57'
    const at = (r: number, a: number) => [
      f.x - plan.w / 2 + r * (Math.cos(a) * f.ux + Math.sin(a) * f.vx),
      0,
      f.z - plan.d / 2 + r * (Math.cos(a) * f.uz + Math.sin(a) * f.vz),
    ]
    const sector = (inner: number, outer: number, opacity: number) => {
      const position: number[] = [],
        index: number[] = []
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * (Math.PI / 2)
        position.push(...at(inner, a), ...at(outer, a))
        if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i)
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
      geo.setIndex(index)
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide, depthWrite: false, toneMapped: false }))
      m.position.y = 0.2
      m.renderOrder = 3
      return m
    }
    group.add(sector(0.01, o.width, blocked ? 0.26 : 0.12), sector(o.width - 1.2, o.width, 0.75))
    return group
  }

  // ---- Furniture --------------------------------------------------------------------------------
  const baseOf = (p: Plan, i: number) => p.items.find((t, j) => j !== i && supports(t, p.items[i], db))
  function sync() {
    const kept = models.slice()
    models = plan.items.map((q) => {
      const item = db[q.id]
      const i = kept.findIndex((m) => m?.item === item)
      if (i >= 0) return kept.splice(i, 1)[0]
      const group = furniture(item, tex)
      group.traverse((m) => {
        if (m instanceof T.Mesh && !m.userData.fixture) m.layers.enable(1)
      })
      const reach = 3,
        proxy = new T.Mesh(new T.BoxGeometry(item.w + reach, item.h + reach, item.d + reach))
      proxy.position.y = item.h / 2 + (group.userData.hanging ? HANG : 0)
      proxy.visible = false
      proxy.name = 'proxy'
      group.add(proxy)
      pieces.add(group)
      return { item, group }
    })
    kept.forEach((m) => release(m.group))
  }
  function layout(p: Plan) {
    p.items.forEach((q, i) => {
      const b = box(q, db),
        { group } = models[i],
        base = baseOf(p, i)
      group.position.set(q.x + b.w / 2 - p.w / 2, base ? db[base.id].h : 0, q.z + b.d / 2 - p.d / 2)
      group.rotation.y = (-q.a * Math.PI) / 180
      group.updateMatrixWorld()
    })
    const lit = models.filter((m) => m.group.userData.lamp)
    lamps.forEach((light, i) => {
      const m = lit[i]
      light.intensity = m ? (m.item.h < 60 && !m.group.userData.hanging ? 260 : 3000) : 0
      if (m) light.position.copy(m.group.userData.lamp).applyMatrix4(m.group.matrixWorld)
    })
    renderer.shadowMap.needsUpdate = true
    stale = true
    mark(p)
  }

  // ---- Selection, dimensions and clearances -----------------------------------------------------
  const ink = (color: string) => new T.MeshBasicMaterial({ color, toneMapped: false, transparent: true, depthWrite: false })
  const outline = new T.Mesh(new T.BufferGeometry(), ink('#00705a'))
  outline.renderOrder = 4
  const bar = () => {
    const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), ink('#3d4a45'))
    m.renderOrder = 5
    return m
  }
  const ruler = () => {
    const group = new T.Group(),
      label = document.createElement('span')
    label.className = 'roomLabel'
    label.dir = 'auto'
    labels.append(label)
    group.add(bar(), bar(), bar())
    markers.add(group)
    return { group, label, at: new T.Vector3() }
  }
  type Ruler = ReturnType<typeof ruler>
  function span(r: Ruler, x0: number, z0: number, x1: number, z1: number, cm: number, y: number, thick: number) {
    const [line, a, b] = r.group.children,
      flat = z0 === z1
    line.position.set((x0 + x1) / 2, y, (z0 + z1) / 2)
    line.scale.set(flat ? Math.abs(x1 - x0) : thick, 0.2, flat ? thick : Math.abs(z1 - z0))
    for (const [tick, x, z] of [
      [a, x0, z0],
      [b, x1, z1],
    ] as const) {
      tick.position.set(x, y, z)
      tick.scale.set(flat ? thick : 9, 0.2, flat ? 9 : thick)
    }
    r.at.set((x0 + x1) / 2, y, (z0 + z1) / 2)
    r.label.textContent = measure(cm)
    r.group.visible = true
    r.label.hidden = false
  }
  const hide = (r: Ruler) => {
    r.group.visible = false
    r.label.hidden = true
  }
  markers.add(outline)
  const size = { w: ruler(), d: ruler() },
    clear = sides.map(ruler)
  clear.forEach((r) => {
    r.label.classList.add('clearance')
    r.group.children.forEach((m) => {
      const material = (m as T.Mesh).material as T.MeshBasicMaterial
      material.color.set('#00705a')
      material.depthTest = false
    })
    hide(r)
  })
  function mark(p: Plan) {
    const q = p.items[selected]
    outline.visible = !!q
    if (!q) return clear.forEach(hide)
    const b = box(q, db),
      m = models[selected].group,
      grow = 2.5
    const rect = (path: T.Path, w: number, d: number, r: number) => {
      path.moveTo(-w + r, -d).lineTo(w - r, -d).absarc(w - r, -d + r, r, -Math.PI / 2, 0, false)
      path.lineTo(w, d - r).absarc(w - r, d - r, r, 0, Math.PI / 2, false)
      path.lineTo(-w + r, d).absarc(-w + r, d - r, r, Math.PI / 2, Math.PI, false)
      path.lineTo(-w, -d + r).absarc(-w + r, -d + r, r, Math.PI, Math.PI * 1.5, false)
      return path
    }
    const shape = rect(new T.Shape(), b.w / 2 + grow, b.d / 2 + grow, 5) as T.Shape
    shape.holes.push(rect(new T.Path(), b.w / 2 + grow - 1.2, b.d / 2 + grow - 1.2, 3.8))
    outline.geometry.dispose()
    outline.geometry = new T.ShapeGeometry(shape, 6).rotateX(-Math.PI / 2)
    outline.position.set(m.position.x, m.position.y + 0.35, m.position.z)
    const bad =
      obstructions(p, db).some((h) => h.item === selected) ||
      p.items.some((r, i) => i !== selected && overlap({ ...p, items: [q, r] }, db))
    outline.material.color.set(bad ? '#c23a1f' : '#00705a')
    const g = live && wallGaps(p, selected, db)
    sides.forEach((side, i) => {
      if (!g || g[side].cm <= 0) return hide(clear[i])
      const { horizontal, from, sign, cross, cm } = g[side],
        to = from + sign * cm
      const x = (v: number) => v - p.w / 2,
        z = (v: number) => v - p.d / 2
      if (horizontal) span(clear[i], x(from), z(cross), x(to), z(cross), cm, 0.6, 1.5)
      else span(clear[i], x(cross), z(from), x(cross), z(to), cm, 0.6, 1.5)
    })
  }

  // ---- Camera -----------------------------------------------------------------------------------
  const goal = { ...START },
    now = { ...START },
    focus = new T.Vector3(),
    look = new T.Vector3(),
    right = new T.Vector3(),
    up = new T.Vector3(),
    forward = new T.Vector3(),
    q = new T.Vector3()
  const inside = (wall: Wall, at: T.Vector3) =>
    wall === 'top' ? at.z + plan.d / 2 : wall === 'bottom' ? plan.d / 2 - at.z : wall === 'left' ? at.x + plan.w / 2 : plan.w / 2 - at.x
  const seen = (wall: Wall, at: T.Vector3) => T.MathUtils.smoothstep(inside(wall, at), -40, 70)
  /** Distance and centre that hold the floor, its dimensions and the visible walls in the frame. */
  function frameRoom() {
    const { w, d } = plan
    camera.rotation.set(-now.tilt, now.angle, 0, 'YXZ')
    camera.updateMatrix()
    camera.matrix.extractBasis(right, up, forward)
    forward.negate()
    const vy = Math.tan(((camera.fov / 2) * Math.PI) / 180),
      vx = vy * camera.aspect
    look.set(0, CEILING * 0.3, 0)
    let distance = 1300
    for (let step = 0; step < 14; step++) {
      camera.position.copy(look).addScaledVector(forward, -distance)
      let x0 = 9,
        x1 = -9,
        y0 = 9,
        y1 = -9
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          for (const high of [false, true]) {
            const tall = Math.max(seen(sx < 0 ? 'left' : 'right', camera.position), seen(sz < 0 ? 'top' : 'bottom', camera.position))
            q.set(sx * (w / 2 + (high ? THICK : 32)), high ? CEILING * tall : 0, sz * (d / 2 + (high ? THICK : 32))).sub(camera.position)
            const depth = Math.max(60, q.dot(forward)),
              x = q.dot(right) / depth / vx,
              y = q.dot(up) / depth / vy
            x0 = Math.min(x0, x)
            x1 = Math.max(x1, x)
            y0 = Math.min(y0, y)
            y1 = Math.max(y1, y)
          }
      // Leave room for the camera buttons along the lower edge.
      const top = 0.965,
        bottom = -0.8
      look.addScaledVector(right, ((x0 + x1) / 2) * vx * distance)
      look.addScaledVector(up, ((y0 + y1) / 2 - (top + bottom) / 2) * vy * distance)
      distance *= Math.max((x1 - x0) / 1.9, (y1 - y0) / (top - bottom))
    }
    const near = T.MathUtils.clamp((now.zoom - 1) / 0.9, 0, 1)
    look.lerp(q.copy(focus), near)
    camera.position.copy(look).addScaledVector(forward, -distance / now.zoom)
    camera.updateMatrixWorld()
  }
  function aim() {
    const m = models[selected]
    if (m) focus.copy(m.group.position).setY(m.group.position.y + (m.group.userData.hanging ? HANG : 0) + m.item.h * 0.45)
    else focus.set(0, 60, 0)
  }

  // ---- Drawing, only when something changed -----------------------------------------------------
  let frame = 0,
    stale = true,
    last = 0,
    slow = 0,
    frames = 0,
    dead = false,
    width = 0,
    height = 0
  function project2d(r: Ruler) {
    if (r.label.hidden) return
    q.copy(r.at).project(camera)
    const x = ((q.x + 1) / 2) * width,
      y = ((1 - q.y) / 2) * height
    r.label.style.visibility = Math.abs(q.x) < 0.98 && Math.abs(q.y) < 0.96 ? '' : 'hidden'
    r.label.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`
  }
  function draw(time: number) {
    frame = 0
    if (dead || !width || !height || !shell) return
    const dt = last ? Math.min(0.1, (time - last) / 1000) : 0.016,
      k = still ? 1 : 1 - Math.exp(-dt * 11)
    let moving = false
    for (const key of ['angle', 'tilt', 'zoom'] as const) {
      const gap = goal[key] - now[key]
      if (Math.abs(gap) < 0.002) now[key] = goal[key]
      else {
        now[key] += gap * k
        moving = true
      }
    }
    frameRoom()
    for (const wall of wallNames) {
      const { group, materials } = shell.walls[wall],
        opacity = seen(wall, camera.position)
      group.visible = opacity > 0.02
      for (const m of materials) {
        const clearer = opacity < 0.99
        if (m.transparent !== clearer) {
          m.transparent = clearer
          m.needsUpdate = true
        }
        m.opacity = opacity
      }
    }
    // Dimensions sit along the two edges nearest the viewer.
    const sz = camera.position.z >= 0 ? 1 : -1,
      sx = camera.position.x >= 0 ? 1 : -1,
      z = sz * (plan.d / 2 + 24),
      x = sx * (plan.w / 2 + 24)
    span(size.w, -plan.w / 2, z, plan.w / 2, z, plan.w, -2, 1.3)
    span(size.d, x, -plan.d / 2, x, plan.d / 2, plan.d, -2, 1.3)
    // While a piece moves, only its own clearances are labelled.
    size.w.label.hidden = size.d.label.hidden = !!live
    if (stale) {
      stale = false
      contact.render(plan.w, plan.d)
    }
    renderer.render(scene, camera)
    ;[size.w, size.d, ...clear].forEach(project2d)
    canvas.dataset.view = [goal.angle, goal.tilt, goal.zoom].map((v) => v.toFixed(3)).join(',')
    canvas.dataset.frames = String(++frames)
    // Slow graphics get fewer pixels instead of a stuttering drag.
    if (last && time - last > 48 && time - last < 400) slow++
    else slow = Math.max(0, slow - 1)
    if (slow > 6 && ratio > 1) {
      ratio = Math.max(1, ratio * 0.75)
      slow = 0
      resize()
    }
    last = moving ? time : 0
    if (moving) schedule()
  }
  function schedule() {
    if (!frame && !dead) frame = requestAnimationFrame(draw)
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    schedule()
  }

  // ---- Pointer: drag a piece, or orbit around the room ------------------------------------------
  const ray = new T.Raycaster(),
    pointer = new T.Vector2(),
    grip = new T.Plane(),
    hitAt = new T.Vector3()
  const touches = new Map<number, { x: number; y: number }>()
  let drag: { id: number; index: number; from: T.Vector3; x: number; y: number; next: Plan | null } | null = null,
    orbit: { id: number; x: number; y: number } | null = null,
    pinch = 0
  function aimRay(e: { clientX: number; clientY: number }) {
    const r = canvas.getBoundingClientRect()
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
    ray.setFromCamera(pointer, camera)
  }
  function hit(e: PointerEvent) {
    aimRay(e)
    let best: { index: number; point: T.Vector3; distance: number } | null = null
    // Real shapes first. Thin stems and gaps fall back to the piece's box.
    for (const proxies of [false, true]) {
      models.forEach(({ group }, index) => {
        for (const m of group.children) {
          if (m.userData.fixture || (m.name === 'proxy') !== proxies) continue
          const h = ray.intersectObject(m, false)[0]
          if (h && (!best || h.distance < best.distance)) best = { index, point: h.point, distance: h.distance }
        }
      })
      if (best) break
    }
    return best as { index: number; point: T.Vector3 } | null
  }
  function stopDrag() {
    if (!drag) return
    drag = null
    live = null
    canvas.style.cursor = ''
    layout(plan)
    schedule()
  }
  const spread = () => {
    const [a, b] = [...touches.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  function down(e: PointerEvent) {
    if (e.button) return
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touches.size === 2) {
      stopDrag()
      orbit = null
      pinch = spread() / goal.zoom
      return
    }
    if (drag || orbit) return
    canvas.setPointerCapture(e.pointerId)
    const found = hit(e)
    if (!found) {
      orbit = { id: e.pointerId, x: e.clientX, y: e.clientY }
      return
    }
    // Slide on the level where the piece was gripped so it stays under the finger.
    grip.set(new T.Vector3(0, 1, 0), -found.point.y)
    drag = { id: e.pointerId, index: found.index, from: found.point.clone(), x: e.clientX, y: e.clientY, next: null }
    canvas.style.cursor = 'grabbing'
    pick(found.index)
  }
  function move(e: PointerEvent) {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch && touches.size === 2) {
      goal.zoom = now.zoom = T.MathUtils.clamp(spread() / pinch, 0.7, 3.2)
      return schedule()
    }
    if (drag?.id === e.pointerId) {
      if (!drag.next && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return
      const t = plan.items[drag.index]
      aimRay(e)
      if (!t || !ray.ray.intersectPlane(grip, hitAt)) return
      selected = drag.index
      drag.next = live = movePiece(plan, drag.index, t.x + hitAt.x - drag.from.x, t.z + hitAt.z - drag.from.z, db)
      layout(live)
      return schedule()
    }
    if (orbit?.id === e.pointerId) {
      goal.angle = now.angle = now.angle - (e.clientX - orbit.x) * 0.008
      goal.tilt = now.tilt = T.MathUtils.clamp(now.tilt + (e.clientY - orbit.y) * 0.005, 0.08, 1.4)
      orbit.x = e.clientX
      orbit.y = e.clientY
      return schedule()
    }
    if (e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = hit(e) ? 'move' : ''
  }
  function lift(e: PointerEvent) {
    touches.delete(e.pointerId)
    if (touches.size < 2) pinch = 0
    if (orbit?.id === e.pointerId) orbit = null
    if (drag?.id !== e.pointerId) return
    const { next, index } = drag,
      before = plan
    drag = null
    live = null
    canvas.style.cursor = ''
    if (e.type === 'pointerup' && next && next !== before) {
      // The plan returns through update(). Keep the piece where it was released until then.
      layout(next)
      drop(next, index)
    } else layout(plan)
    schedule()
  }
  const wheel = (e: WheelEvent) => {
    // A plain wheel keeps scrolling the page. Trackpad pinch arrives with ctrlKey.
    if (!e.ctrlKey) return
    e.preventDefault()
    goal.zoom = T.MathUtils.clamp(goal.zoom * Math.exp(-e.deltaY * 0.01), 0.7, 3.2)
    schedule()
  }
  // The page may scroll from the empty floor, never while a piece is held.
  const hold = (e: TouchEvent) => {
    if ((drag || pinch) && e.cancelable) e.preventDefault()
  }
  const escape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') stopDrag()
  }
  const lost = (e: Event) => {
    e.preventDefault()
    if (!dead) fail()
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', lift)
  canvas.addEventListener('pointercancel', lift)
  canvas.addEventListener('lostpointercapture', lift)
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('touchstart', hold, { passive: false })
  canvas.addEventListener('touchmove', hold, { passive: false })
  canvas.addEventListener('webglcontextlost', lost)
  window.addEventListener('keydown', escape)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)

  return {
    update(next: Plan, items: Item[]) {
      const key = JSON.stringify([next.w, next.d, next.floor, next.openings, obstructions(next, items).map((h) => h.door)])
      const same = db === items
      plan = next
      db = items
      if (key !== room) {
        room = key
        buildShell()
      }
      if (!same) {
        models.forEach((m) => release(m.group))
        models = []
      }
      sync()
      if (selected >= plan.items.length) selected = -1
      layout(plan)
      aim()
      schedule()
    },
    select(i: number) {
      selected = plan.items[i] ? i : -1
      aim()
      mark(live ?? plan)
      schedule()
    },
    refresh: schedule,
    act(key: string) {
      if (key === 'reset') Object.assign(goal, START)
      else if (key === 'in' || key === 'out')
        goal.zoom = T.MathUtils.clamp(goal.zoom * (key === 'in' ? 1.25 : 0.8), 0.7, 3.2)
      else goal.angle += key === 'cw' ? 0.4 : -0.4
      last = 0
      schedule()
    },
    dispose() {
      dead = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', lift)
      canvas.removeEventListener('pointercancel', lift)
      canvas.removeEventListener('lostpointercapture', lift)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('touchstart', hold)
      canvas.removeEventListener('touchmove', hold)
      canvas.removeEventListener('webglcontextlost', lost)
      window.removeEventListener('keydown', escape)
      contact.dispose()
      shell?.textures.forEach((t) => t.dispose())
      ;[...scene.children].forEach(release)
      sun.dispose()
      owned.forEach((o) => o.dispose())
      labels.replaceChildren()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
