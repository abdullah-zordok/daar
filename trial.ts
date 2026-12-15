import {
  box,
  fit,
  overlap,
  clearPath,
  blocksDoor,
  saveDesign,
  type Place,
  type Plan,
  type Item,
  type State,
} from './domain.ts'

export const ADD = -1,
  SKIP = -2
export type TrialRow = { piece: Place; placed: boolean; source: number; board: number }
export function matches(base: Plan, ids: number[], db: Item[]) {
  const used = new Set<number>()
  return ids.map((id, i) => {
    const exact = base.items.findIndex((v, k) => v.id === id && !used.has(k))
    if (exact >= 0) {
      used.add(exact)
      return exact
    }
    // An extra copy or a different size needs an explicit choice.
    return base.items.some((t) => db[t.id].p === db[id].p) ||
      ids.slice(0, i).some((n) => db[n].p === db[id].p)
      ? SKIP
      : ADD
  })
}
export function footprint(base: Plan, rows: TrialRow[]): Plan {
  return { ...base, items: rows.filter((r) => r.placed).map((r) => ({ ...r.piece })) }
}
export function locate(base: Plan, rows: TrialRow[], index: number, db: Item[]) {
  const t = rows[index].piece
  const others = footprint(
    base,
    rows.filter((_, i) => i !== index),
  )
  for (const a of [t.a, (t.a + 90) % 360]) {
    const b = box({ ...t, a }, db)
    const start = fit(
      {
        ...t,
        a,
        ...(!rows[index].placed
          ? { x: Math.round((base.w - b.w) / 2), z: Math.round((base.d - b.d) / 2) }
          : {}),
      },
      base,
      db,
    )
    if (!start) continue
    const next = clearPath({ ...base, items: [...others.items, start] }, others.items.length, db)
    if (next) return next.items.at(-1)!
  }
  return null
}
export function trialRows(base: Plan, ids: number[], choices: number[], db: Item[]) {
  const rows: TrialRow[] = base.items.map((piece, source) => ({
    piece: { ...piece },
    placed: true,
    source,
    board: -1,
  }))
  const seen = new Set<number>()
  ids.forEach((id, i) => {
    const k = choices[i]
    if (k === SKIP) return
    if (k === ADD) {
      rows.push({ piece: { id, x: 0, z: 0, a: 0 }, placed: false, board: i, source: -1 })
      return
    }
    if (!base.items[k] || seen.has(k)) throw Error('Invalid match')
    seen.add(k)
    const r = rows[k]
    r.board = i
    if (id !== r.piece.id) {
      const t = fit({ ...r.piece, id }, base, db)
      r.placed = !!t
      r.piece = t ?? { ...r.piece, id }
    }
  })
  rows.forEach((r, i) => {
    if (r.placed) return
    const found = locate(base, rows, i, db)
    if (found) {
      r.piece = found
      r.placed = true
    }
  })
  return rows
}
export function inspectTrial(base: Plan, rows: TrialRow[], db: Item[]) {
  return rows.map(({ piece: t, placed }, i) => {
    const bounded = fit(t, base, db)
    const outside = !bounded || bounded.x !== t.x || bounded.z !== t.z
    const doors = placed
      ? (base.openings ?? []).flatMap((o, j) => (blocksDoor(base, o, t, db) ? [j] : []))
      : []
    const clashes = placed
      ? rows.flatMap((other, j) =>
          i !== j && other.placed && overlap({ ...base, items: [t, other.piece] }, db) ? [j] : [],
        )
      : []
    const tooBig = !bounded && !fit({ ...t, a: t.a + 90 }, base, db)
    return {
      outside,
      doors,
      clashes,
      tooBig,
      status: !placed ? 'missing' : outside || doors.length || clashes.length ? 'conflict' : 'ok',
    }
  })
}
export function saveTrial(s: State, name: string, base: Plan, rows: TrialRow[]) {
  if (!rows.length || inspectTrial(base, rows, s.db).some((h) => h.status !== 'ok')) return false
  return saveDesign(s, name, footprint(base, rows))
}
