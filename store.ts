import { validBoards, validOpenings, rooms, migrate, initial, catalog, pins, fit, type State } from './domain'
import { validReturns } from './returns'
import { validArrival } from './arrival'
let db: IDBDatabase
let writable = false
// A legacy full-record save must never replay inventory from an older tab.
const stockKey = (s: State) => JSON.stringify(s.db.map((v) => [v.stock, v.stockRevision ?? 0]))
let expectedStock = ''
let epoch = 'initial'
const epochKey = 'inventory:head'
// Keep a small tombstone for each superseded stock snapshot. A stale add
// collides and aborts the WHOLE transaction, including the queued document
// put. Synchronous enqueue + commit lets the browser finish on page unload.
function guardStock(store: IDBObjectStore, token: string, changed: boolean) {
  const guard = 'inventory:retired:' + token
  store.add(1, guard)
  if (!changed) {
    store.delete(guard)
    return token
  }
  const next = crypto.randomUUID()
  store.put(next, epochKey)
  return next
}
function valid(s: State) {
  const ids = (a: number[], max: number) =>
    Array.isArray(a) && a.every((i) => Number.isInteger(i) && i >= 0 && i < max)
  return (
    s.version === 3 &&
    validBoards(s) &&
    s.points.length === pins.length &&
    s.points.every(
      (p, i) => p.variantId === pins[i].variantId && p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1,
    ) &&
    s.db.length >= catalog.length &&
    s.db.length % 2 === 0 &&
    s.designs.every(
      (d) =>
        validOpenings(d.plan) &&
        typeof d.name === 'string' &&
        d.plan.items.every((t) => fit(t, d.plan, s.db)),
    ) &&
    s.collections.every((c) => typeof c.name === 'string' && ids(c.ids, s.db.length)) &&
    s.db.every(
      (v, i) =>
        v.id === i &&
        v.p === Math.floor(i / 2) &&
        (i < catalog.length
          ? v.s === catalog[i].s
          : !!(s.stores[v.s] && v.model !== undefined && catalog[v.model * 2] && s.reviews[v.p])) &&
        Array.isArray(v.name) &&
        [v.w, v.d, v.h, v.price, v.stock].every((n) => Number.isSafeInteger(n) && n >= 0),
    ) &&
    s.stores.length === 4 &&
    s.stores.every((t) => Number.isInteger(t.rate) && Number.isInteger(t.shipping)) &&
    ids(s.saved, s.db.length) &&
    ids(s.follow, 4) &&
    ids(s.hidden, s.db.length / 2) &&
    ids(s.compare, s.db.length) &&
    ids(s.liked, rooms.length) &&
    ids(s.covers, rooms.length) &&
    s.covers.length === rooms.length &&
    new Set(s.covers).size === rooms.length &&
    validOpenings(s.plan) &&
    s.plan.w >= 100 &&
    s.plan.d >= 100 &&
    s.plan.items.every((t) => fit(t, s.plan, s.db)) &&
    Array.isArray(s.messages) &&
    s.messages.every((m) => s.db[m.id]) &&
    Array.isArray(s.log) &&
    s.photos &&
    s.cart &&
    Array.isArray(s.orders) &&
    s.orders.every(
      (o) =>
        Number.isFinite(o.date) &&
        validArrival(o.arrival) &&
        o.parts.every((p) => validReturns(p) && p.lines.every((v) => s.db[v.id] && v.name) && s.stores[p.s]),
    )
  )
}
export async function load() {
  return new Promise<State>((resolve, reject) => {
    const r = indexedDB.open('daar-v1', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('demo')
    r.onerror = r.onblocked = () => reject()
    r.onsuccess = () => {
      db = r.result
      const store = db.transaction('demo').objectStore('demo')
      const head = store.get(epochKey)
      const read = store.get(1)
      read.onerror = () => reject()
      read.onsuccess = () => {
        try {
          const s = migrate(read.result ?? initial())
          if (valid(s)) {
            writable = true
            epoch = head.result ?? 'initial'
            expectedStock = stockKey(s)
            resolve(s)
          } else reject()
        } catch {
          reject()
        }
      }
    }
  })
}
export function save(s: State, onError: () => void, done: () => void) {
  try {
    if (!writable) {
      onError()
      return
    }
    const tx = db.transaction('demo', 'readwrite')
    const store = tx.objectStore('demo')
    try {
      const key = stockKey(s)
      const next = guardStock(store, epoch, key !== expectedStock)
      store.put(s, 1)
      tx.commit()
      epoch = next
      expectedStock = key
    } catch (error) {
      try {
        tx.abort()
      } catch {
        /* inactive */
      }
      throw error
    }
    tx.onabort = () => {
      writable = false
      onError()
    }
    tx.oncomplete = done
  } catch {
    onError()
  }
}

export function currentSnapshot() {
  return new Promise<State | undefined>((resolve, reject) => {
    const req = db.transaction('demo', 'readonly').objectStore('demo').get(1)
    req.onerror = () => reject()
    req.onsuccess = () => resolve(req.result)
  })
}

// Read, validate and write under the same IndexedDB lock across tabs.
export function updateBag(change: (latest: State) => boolean, homeWrite = false) {
  return transact(change,homeWrite,homeWrite)
}
// Callers of this operation adopt the entire returned snapshot, including on conflict.
export function updateInventory(change: (latest: State) => boolean) {
  return transact(change, true)
}
function transact(change: (latest: State) => boolean, adopt = false, homeWrite = false) {
  return new Promise<{ latest: State; applied: boolean }>((resolve, reject) => {
    if (!writable) {
      reject()
      return
    }
    const tx = db.transaction('demo', 'readwrite')
    const store = tx.objectStore('demo')
    const head = store.get(epochKey)
    const read = store.get(1)
    tx.onabort = () => reject()
    read.onsuccess = () => {
      try {
        const latest = migrate(read.result ?? initial())
        if (!valid(latest)) throw Error()
        let token = head.result ?? 'initial'
        const previous = stockKey(latest)
        const applied = change(latest)
        if (applied) {
          if (homeWrite || stockKey(latest) !== previous) token = guardStock(store, token, true)
          store.put(latest, 1)
          tx.commit()
        }
        tx.oncomplete = () => {
          if (adopt && (!homeWrite || applied)) {
            epoch = token
            expectedStock = stockKey(latest)
          }
          resolve({ latest, applied })
        }
      } catch {
        tx.abort()
      }
    }
  })
}

// Retire the old epoch even when the incoming stock happens to match.
export async function replaceLocal(state: State) {
  if (!writable || !valid(state)) throw Error('Invalid DAAR state')
  const tx = db.transaction('demo', 'readwrite')
  const store = tx.objectStore('demo')
  const head = store.get(epochKey)
  writable = false
  await new Promise<void>((resolve, reject) => {
    tx.onabort = () => {
      writable = true
      reject(Error('DAAR restore failed'))
    }
    tx.oncomplete = () => resolve()
    head.onsuccess = () => {
      try {
        guardStock(store, head.result ?? 'initial', true)
        store.put(state, 1)
        tx.commit()
      } catch { tx.abort() }
    }
  })
}
