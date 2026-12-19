// Dimensions stay as typed until measured. Calculations use integer millimetres.
export type Gate = { name: string; width: string; height: string }
export type Parcel = { width: string; depth: string; height: string; tilt: boolean }
export type Route = { gates: Gate[]; margin: string; boxes: Record<string, Parcel> }
export const newGate = (): Gate => ({ name: '', width: '', height: '' })
export const newRoute = (): Route => ({ gates: [newGate()], margin: '', boxes: {} })
export const parcel = (): Parcel => ({ width: '', depth: '', height: '', tilt: false })
export const entryKey = (house: string, room: string) => 'daar:entry:v1:' + house + ':' + room

export function parseRoute(text: string | null): Route {
  if (text === null) return newRoute()
  const v: Route = JSON.parse(text)
  const field = (s: unknown) => typeof s === 'string'
  if (
    !v ||
    !field(v.margin) ||
    !Array.isArray(v.gates) ||
    !v.gates.length ||
    !v.gates.every((g) => g && field(g.name) && field(g.width) && field(g.height)) ||
    !v.boxes ||
    typeof v.boxes !== 'object' ||
    Array.isArray(v.boxes) ||
    !Object.values(v.boxes).every(
      (b) => b && field(b.width) && field(b.depth) && field(b.height) && typeof b.tilt === 'boolean',
    )
  )
    throw Error('invalid route')
  return v
}
export function measure(raw: string, optional = false): number | null {
  const text = raw
    .trim()
    .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15))
    .replace(/[٫,]/g, '.')
  if (!text && optional) return 0
  if (!/^\d+(?:\.\d)?$/.test(text)) return null
  const mm = Math.round(Number(text) * 10)
  return Number.isSafeInteger(mm) && mm <= 100000 && (mm > 0 || optional) ? mm : null
}
export function inspect(route: Route, box: Parcel) {
  const pad = measure(route.margin, true)
  const dims = [measure(box.width), measure(box.depth), measure(box.height)]
  const gates = route.gates.map((g) => ({ w: measure(g.width), h: measure(g.height) }))
  if (pad === null || !gates.length || gates.some((g) => !g.w || !g.h) || dims.includes(null))
    return { status: 'incomplete' } as const
  const pairs = [
    [0, 2],
    [1, 2],
  ]
  if (box.tilt) pairs.push([0, 1], [1, 0], [2, 0], [2, 1])
  const choices = pairs
    .map(([x, y]) => {
      const width = dims[x]!,
        height = dims[y]!
      const checks = gates.map(({ w, h }, index) => {
        const dx = w! - width - 2 * pad,
          dy = h! - height - 2 * pad
        return { index, dx, dy, gap: Math.min(dx, dy) }
      })
      const tight = checks.reduce((a, b) => (b.gap < a.gap ? b : a))
      return { x, y, width, height, checks, tight }
    })
    .sort((a, b) => b.tight.gap - a.tight.gap)
  // One orientation throughout. Passing different openings in different
  // orientations doesn't prove there is room to turn in between.
  const best = choices[0]
  return { status: best.tight.gap >= 0 ? 'fits' : 'blocked', choices, best, pad } as const
}
