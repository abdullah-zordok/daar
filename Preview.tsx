import React, { useEffect, useRef } from 'react'
import { RotateCw, RotateCcw, ZoomIn, ZoomOut, Scan } from 'lucide-react'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { box, supports, type Plan, type Item } from './domain'

// Procedural corduroy, tiled at a fixed pitch on the rounded upholstery.
function weave() {
  const data = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < 128 * 128; i++) {
    const ridge = 0.5 + 0.5 * Math.cos((i * Math.PI) / 8)
    const v = 90 + 145 * ridge ** 0.55 + 16 * (((i * 117) % 113) / 113)
    data.set([v, v, v, 255], 4 * i)
  }
  const tex = new T.DataTexture(data, 128, 128)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}
function furniture(v: Item, fabric: T.Texture) {
  const group = new T.Group()
  const { w, d, h, color: c } = v,
    p = v.model ?? v.p
  function mesh(geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) {
    const m = new T.Mesh(geometry, material)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    group.add(m)
    return m
  }
  const paint = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.72 })
  function block(
    a: number,
    b: number,
    l: number,
    x: number,
    y: number,
    z: number,
    color: string,
    r = 1,
    cloth = false,
  ) {
    const geo = new RoundedBoxGeometry(a, b, l, cloth ? 6 : 2, Math.min(r, a / 2, b / 2, l / 2))
    const mat = paint(color)
    if (cloth) {
      const uv = geo.attributes.uv
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, (uv.getX(i) * Math.max(a, l * 0.7)) / 14, (uv.getY(i) * b) / 11)
      mat.map = mat.bumpMap = fabric
      mat.bumpScale = 0.22
      mat.roughness = 1
    }
    return mesh(geo, mat, x, y, z)
  }
  function disc(radius: number, height: number, y: number, color: string, x = 0, z = 0) {
    return mesh(new T.CylinderGeometry(radius, radius, height, 48), paint(color), x, y, z)
  }
  if (p === 12) {
    block(w, h * 0.39, d, 0, h * 0.805, 0, c, 9, true)
    block(w * 0.91, 3, d * 0.86, 0, h * 0.59, 0, '#67381f')
    block(w * 0.89, 2, d * 0.84, 0, h * 0.23, 0, '#75432b')
    for (const x of [-1, 1])
      for (const z of [-1, 1]) disc(1.7, h * 0.6, h * 0.3, '#55321e', x * w * 0.44, z * d * 0.4)
  } else if (p === 13) {
    disc(w / 2, 2, 1, c)
    disc(1.4, h, h / 2, c)
    for (let i = 0; i < 5; i++) {
      const side = i % 2 ? 1 : -1,
        y = h * (0.54 + 0.09 * i)
      const path = new T.CatmullRomCurve3([
        new T.Vector3(0, y, 0),
        new T.Vector3(side * w * 0.16, y + 8, 0),
        new T.Vector3(side * w * 0.39, y + 16, 0),
        new T.Vector3(side * w * 0.4, y + 20, 0),
      ])
      mesh(new T.TubeGeometry(path, 18, 0.95, 8, false), paint(c), 0, 0, 0)
    }
  } else if (p === 14) {
    const profile = [
      [0.01, 0],
      [0.43, 0],
      [0.43, 0.045],
      [0.23, 0.6],
      [0.26, 0.64],
      [0.5, 0.92],
      [0.5, 1],
      [0.001, 1],
    ].map(([r, y]) => new T.Vector2(w * r, y * h))
    mesh(
      new T.LatheGeometry(profile, 56),
      new T.MeshPhysicalMaterial({ color: c, roughness: 0.28, clearcoat: 0.6 }),
      0,
      0,
      0,
    )
  } else if (p === 15) {
    disc(w / 2, 5, h - 2.5, c)
    disc(w * 0.185, h - 5, (h - 5) / 2, '#663822')
    for (let i = 0; i < 40; i++) {
      const angle = (Math.PI * i) / 20
      disc(w * 0.015, h - 5, (h - 5) / 2, c, w * 0.184 * Math.sin(angle), w * 0.184 * Math.cos(angle))
    }
  } else if (p === 16) {
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const leg = mesh(
          new T.CylinderGeometry(2.4, 1.55, h * 0.49, 14),
          paint('#754029'),
          x * w * 0.34,
          h * 0.243,
          z * d * 0.34,
        )
        leg.rotation.z = x * 0.105
      }
    block(w, h * 0.18, d, 0, h * 0.54, 0, c, 7, true)
    for (const side of [-1, 1]) block(6, h * 0.36, 7, side * w * 0.425, h * 0.72, -d * 0.13, c, 3, true)
    const arc = new T.CatmullRomCurve3(
      Array.from(
        { length: 23 },
        (_, i) =>
          new T.Vector3(
            Math.cos((i * Math.PI) / 22) * w * 0.426,
            0,
            -Math.sin((i * Math.PI) / 22) * d * 0.42,
          ),
      ),
    )
    const back = mesh(new T.TubeGeometry(arc, 48, w * 0.07, 16, false), paint(c), 0, h * 0.88, 0)
    back.scale.y = (h * 0.12) / (w * 0.07)
  } else if (p === 17) {
    mesh(
      new T.CylinderGeometry(w * 0.045, w * 0.5, h * 0.8, 64),
      new T.MeshPhysicalMaterial({ color: c, roughness: 0.21, clearcoat: 0.65 }),
      0,
      193,
      0,
    )
    disc(w * 0.5, 1, 193 - h * 0.4, c)
    disc(w * 0.05, h * 0.2, 193 + h * 0.5, c)
    disc(0.55, 46, 216 + h * 0.6, '#18201f')
  } else if ([0, 3].includes(p)) {
    const arm = Math.min(w * 0.195, h * 0.27)
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        disc(arm * 0.36, h * 0.13, h * 0.065, '#573827', x * (w * 0.5 - arm * 0.76), z * d * 0.37)
    block(w * 0.96, h * 0.26, d * 0.91, 0, h * 0.22, 0, c, h * 0.12, true)
    block(w * 0.94, h * 0.82, d * 0.34, 0, h * 0.58, -d * 0.315, c, h * 0.17, true).rotation.x = -0.11
    const seats = p === 3 ? 3 : 1,
      sw = (w - arm * 2) / seats
    for (let i = 0; i < seats; i++)
      block(
        sw + 0.6,
        h * 0.31,
        d * 0.72,
        (i - (seats - 1) / 2) * sw,
        h * 0.36,
        d * 0.14,
        c,
        h * 0.145,
        true,
      )
    for (const side of [-1, 1])
      block(arm, h * 0.62, d * 0.94, (side * (w - arm)) / 2, h * 0.415, d * 0.022, c, arm * 0.49, true)
  } else if ([1, 8, 11].includes(p)) {
    const shadeH = Math.min(h * 0.39, w * 0.5),
      top = p === 11 ? 205 : h
    const shade = mesh(
      new T.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
      new T.MeshPhysicalMaterial({ color: c, roughness: 0.26, clearcoat: 0.45, side: T.DoubleSide }),
      0,
      top - shadeH,
      0,
    )
    shade.scale.set(w / 2, shadeH, d / 2)
    disc(w * 0.49, 0.65, top - shadeH, '#57271a')
    mesh(
      new T.SphereGeometry(w * 0.11, 24, 12),
      new T.MeshBasicMaterial({ color: 0xffb051 }),
      0,
      top - shadeH,
      0,
    )
    if (p !== 11) {
      disc(w * 0.315, 2, 1, '#222625')
      disc(1.05, top - shadeH, (top - shadeH) / 2, '#181f20')
    } else disc(0.6, 80, 245, '#131a17')
  } else if ([7, 10].includes(p)) {
    for (const x of [-1, 1])
      for (const z of [-1, 1]) block(4, h * 0.49, 4, x * w * 0.39, h * 0.245, z * d * 0.39, '#202724')
    block(w, h * 0.13, d, 0, h * 0.48, 0, c, 6, p === 7)
    block(w, h * 0.52, 9, 0, h * 0.74, -d * 0.4, c, 5, p === 7)
  } else if ([4, 6, 9].includes(p)) {
    if (p === 4) {
      disc(w / 2, 6, h - 3, c)
      disc(w * 0.26, h - 6, (h - 6) / 2, c)
    } else {
      block(w, 6, d, 0, h - 3, 0, c, 3)
      for (const x of [-0.36, 0.36]) block(w * 0.12, h - 5, d * 0.7, w * x, (h - 5) / 2, 0, c)
    }
  } else if (p === 5) disc(w / 2, h, h / 2, c)
  else {
    block(w, h * 0.91, d, 0, h * 0.545, 0, c, 2)
    block(w * 0.91, h * 0.1, d * 0.9, 0, h * 0.05, 0, '#482c1d')
    for (let i = 1; i < w / 3; i++) block(1.9, h * 0.86, 1.5, -w / 2 + i * 3, h * 0.54, d / 2, c, 0.6)
  }
  return group
}
type Props = {
  plan: Plan
  db: Item[]
  index: number
  pick: (i: number) => void
  en: boolean
  fallback: () => void
}
export default function Preview({ plan, db, index, pick, en, fallback }: Props) {
  const ref = useRef<HTMLCanvasElement>(null),
    action = useRef((key: string) => {}),
    angle = useRef(-0.21),
    zoom = useRef(1),
    highlight = useRef((i: number) => {})
  useEffect(() => {
    const canvas = ref.current!
    let renderer: T.WebGLRenderer
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true })
    } catch {
      fallback()
      return
    }
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 4000),
      fabric = weave()
    scene.background = new T.Color(0xe6ecea)
    const light = new T.DirectionalLight(0xffffff, 2.45)
    scene.add(new T.HemisphereLight(0xffffff, 0xa9b5ac, 1.65), light, light.target)
    const floor = new T.Mesh(
      new T.BoxGeometry(plan.w, 6, plan.d),
      new T.MeshStandardMaterial({ color: plan.floor, roughness: 0.9 }),
    )
    floor.position.y = -3
    floor.receiveShadow = true
    scene.add(floor)
    const models = plan.items.map((q, i) => {
      const g = furniture(db[q.id], fabric),
        b = box(q, db)
      const base = plan.items.find((t) => supports(t, q, db))
      g.position.set(q.x + b.w / 2 - plan.w / 2, base ? db[base.id].h : 0, q.z + b.d / 2 - plan.d / 2)
      g.rotation.y = (-q.a * Math.PI) / 180
      g.traverse((m) => (m.userData.index = i))
      scene.add(g)
      return g
    })
    const bounds = new T.Box3(),
      corners: T.Vector3[] = []
    for (const g of models.length ? models : [floor]) {
      const b = new T.Box3().setFromObject(g)
      bounds.union(b)
      for (const x of [b.min.x, b.max.x])
        for (const y of [b.min.y, b.max.y])
          for (const z of [b.min.z, b.max.z]) corners.push(new T.Vector3(x, y, z))
    }
    const center = bounds.getCenter(new T.Vector3()),
      range = bounds.getSize(new T.Vector3()).length() * 0.72 + 20
    light.position.copy(center).add(new T.Vector3(-460, 650, 280))
    light.target.position.copy(center)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    light.castShadow = true
    Object.assign(light.shadow.camera, {
      left: -range,
      right: range,
      top: range,
      bottom: -range,
      far: 2400,
    })
    light.shadow.camera.updateProjectionMatrix()
    light.shadow.mapSize.set(1024, 1024)
    light.shadow.normalBias = 0.22
    light.shadow.radius = 3
    const markers = models.map((g, i) => {
      const v = db[plan.items[i].id],
        ring = new T.Mesh(
          new T.RingGeometry(0.94, 1, 72),
          new T.MeshBasicMaterial({ color: 0x00705a, side: T.DoubleSide }),
        )
      ring.scale.set(v.w * 0.68, v.d * 0.68, 1)
      ring.rotation.x = -Math.PI / 2
      ring.position.y = 0.25
      g.add(ring)
      return ring
    })
    let frame = 0
    function draw() {
      const width = canvas.clientWidth,
        height = canvas.clientHeight
      if (!width || !height) return
      camera.position
        .copy(center)
        .add(
          new T.Vector3(
            Math.sin(angle.current),
            models.length ? 0.37 : 0.85,
            Math.cos(angle.current),
          ).multiplyScalar(1350),
        )
      camera.lookAt(center)
      camera.updateMatrixWorld()
      const projected = new T.Box3().setFromPoints(
        corners.map((p) => p.clone().applyMatrix4(camera.matrixWorldInverse)),
      )
      const span = projected.getSize(new T.Vector3()),
        mid = projected.getCenter(new T.Vector3()),
        aspect = width / height
      const radius = (Math.max(span.y, span.x / aspect) * 0.58) / zoom.current
      Object.assign(camera, {
        left: mid.x - radius * aspect,
        right: mid.x + radius * aspect,
        top: mid.y + radius,
        bottom: mid.y - radius,
      })
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      canvas.dataset.view = [angle.current, zoom.current].join(',')
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(draw)
    }
    highlight.current = (i) => {
      markers.forEach((m, j) => (m.visible = j === i))
      schedule()
    }
    highlight.current(index)
    action.current = (key) => {
      if (key === 'reset') {
        angle.current = -0.21
        zoom.current = 1
      } else if (key === 'in' || key === 'out')
        zoom.current = T.MathUtils.clamp(zoom.current * (key === 'in' ? 1.22 : 1 / 1.22), 0.45, 3)
      else angle.current += key === 'cw' ? 0.34 : -0.34
      schedule()
    }
    let start = 0,
      initial = 0
    canvas.onpointerdown = (e) => {
      start = e.clientX
      initial = angle.current
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove = (e) => {
      if (canvas.hasPointerCapture(e.pointerId)) {
        angle.current = initial - (e.clientX - start) * 0.012
        schedule()
      }
    }
    canvas.onpointerup = (e) => {
      if (Math.abs(e.clientX - start) > 4) return
      const ray = new T.Raycaster()
      ray.setFromCamera(
        new T.Vector2(
          (e.offsetX / canvas.clientWidth) * 2 - 1,
          1 - (e.offsetY / canvas.clientHeight) * 2,
        ),
        camera,
      )
      const hit = ray.intersectObjects(models, true).find((x) => x.object.userData.index != null)
      if (hit) pick(hit.object.userData.index)
    }
    const resize = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      renderer.setSize(width * 1.35, height * 1.35, false)
      schedule()
    })
    resize.observe(canvas)
    return () => {
      resize.disconnect()
      cancelAnimationFrame(frame)
      canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = null
      scene.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry.dispose()
          m.material.dispose()
        }
      })
      fabric.dispose()
      light.shadow.dispose()
      renderer.dispose()
    }
  }, [plan, db])
  useEffect(() => highlight.current(index), [index])
  return (
    <div className="viewport">
      <canvas ref={ref} aria-label={en ? 'Drag to orbit' : 'اسحب لتدوير المشهد'} />
      <div className="camera" dir="ltr">
        {(
          [
            ['ccw', 'تدوير المشهد لليسار', 'Orbit left', RotateCcw],
            ['cw', 'تدوير المشهد لليمين', 'Orbit right', RotateCw],
            ['out', 'تصغير', 'Zoom out', ZoomOut],
            ['in', 'تقريب', 'Zoom in', ZoomIn],
            ['reset', 'إعادة ضبط الكاميرا', 'Reset camera', Scan],
          ] as const
        ).map(([key, ar, label, Icon]) => (
          <button
            type="button"
            key={key}
            aria-label={en ? label : ar}
            title={en ? label : ar}
            onClick={() => action.current(key)}
          >
            <Icon />
          </button>
        ))}
      </div>
    </div>
  )
}
