import { useState, useEffect, useRef } from 'react'
import { Check, Printer, Undo2, PackageCheck } from 'lucide-react'
import type { Props } from './Furnish'
import type { House } from './homePlan'
import { model } from './domain'
import { productImage } from './productImage'
import { checklist, pack, unpack, packingKey } from './packing'
import './packing.css'

type Tools = Pick<Props, 's' | 'nav' | 'T' | 'N' | 'size'>
export function Packing(props: Tools) {
  const { s, T, nav } = props
  const house = s.home
  if (!house?.rooms.some((r) => r.slots.length))
    return (
      <div className="packing packEmpty" data-testid="packing">
        <PackageCheck />
        <h1>{T('قائمة الانتقال', 'Moving checklist')}</h1>
        <p>
          {T(
            'أضف غرفة بتصميم محفوظ إلى خطة البيت لتظهر قطعها هنا.',
            'Add a room from a saved design to your home plan to start packing.',
          )}
        </p>
        <button className="primary" onClick={() => nav('/home-plan')}>
          {T('فتح خطة البيت', 'Open home plan')}
        </button>
      </div>
    )
  return <PackingList {...props} house={house} />
}

function PackingList({ house, s, T, N, size, nav }: Tools & { house: House }) {
  const key = packingKey(house.id)
  function read() {
    try {
      const raw = localStorage.getItem(key)
      try {
        return { raw, checked: unpack(house, raw), error: '' }
      } catch {
        return { raw, checked: new Set<string>(), error: 'corrupt' }
      }
    } catch {
      return { raw: null, checked: new Set<string>(), error: 'read' }
    }
  }
  const [data, set] = useState(read)
  const [remaining, filter] = useState(false)
  const [history, push] = useState<string[]>([])
  const [notice, say] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const filterBtn = useRef<HTMLButtonElement>(null)
  function refresh() {
    set(read())
    push([])
    say('')
  }
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === key || e.key === null) {
        refresh()
        say('sync')
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key, house])
  const rooms = checklist(house, data.checked)
  const total = rooms.reduce((n, r) => n + r.items.length, 0)
  const done = rooms.reduce((n, r) => n + r.done, 0)
  const roomPhoto = Math.floor(model(s.db[rooms.find((r) => r.items.length)!.items[0].id]) / 3)
  function change(uid: string, undo = false) {
    const next = new Set(data.checked)
    if (next.has(uid)) next.delete(uid)
    else next.add(uid)
    try {
      if (localStorage.getItem(key) !== data.raw) {
        refresh()
        say('sync')
        return
      }
      const raw = pack(house, next)
      localStorage.setItem(key, raw)
      set({ raw, checked: next, error: '' })
      push(undo ? history.slice(0, -1) : [...history, uid])
      say(undo ? 'undo' : '')
      if (remaining && next.has(uid) && !undo) {
        const controls = Array.from(
          root.current!.querySelectorAll<HTMLInputElement>('.packItem:not(.isDone) input'),
        )
        const i = controls.findIndex((c) => c.value === uid)
        const move = controls[i + 1] ?? controls[i - 1] ?? filterBtn.current
        requestAnimationFrame(() => move?.focus())
      }
    } catch {
      say('failed')
    }
  }
  function clearDamaged() {
    if (
      !confirm(
        T('مسح علامات التجهيز التالفة لهذا البيت فقط؟', 'Clear damaged packing marks for this home only?'),
      )
    )
      return
    try {
      if (localStorage.getItem(key) === data.raw) localStorage.removeItem(key)
      refresh()
    } catch {
      say('failed')
    }
  }
  const progress = (count: number, length: number) => (
    <span className="packRatio">
      {N(count)} {T('من', 'of')} {N(length)}
    </span>
  )
  return (
    <div className={'packing' + (remaining ? ' onlyRemaining' : '')} data-testid="packing" ref={root}>
      <div className="packTop">
        <button onClick={() => nav('/home-plan')}>
          <span aria-hidden="true">{s.en ? '←' : '→'}</span>
          {T('خطة البيت', 'Home plan')}
        </button>
        <button disabled={!!data.error} onClick={() => window.print()}>
          <Printer />
          {T('طباعة القائمة كاملة', 'Print full list')}
        </button>
      </div>
      <div className="packHero">
        <div>
          <h1>{T('قائمة الانتقال', 'Moving checklist')}</h1>
          <div
            className="packSummary"
            aria-live="polite"
            data-testid="packing-progress"
            data-packed={done}
            data-total={total}
          >
            {data.error ? (
              T('التقدّم غير متاح', 'Progress unavailable')
            ) : (
              <>
                {progress(done, total)} <span>{T('تم تجهيزها', 'packed')}</span>
                <span>
                  {done === total
                    ? T('اكتمل التجهيز', 'All packed')
                    : T('المتبقي ', 'Remaining ') + N(total - done)}
                </span>
              </>
            )}
          </div>
          {!data.error && <progress max={total} value={done} aria-label={T('تقدّم البيت', 'Home progress')} />}
        </div>
        <img src={'/scene-' + roomPhoto + '-480.webp'} alt="" />
      </div>
      <p className="packNote">
        {T(
          'علامات التجهيز محفوظة على هذا الجهاز فقط، ولا تغيّر الشراء أو الاستلام.',
          'Packing is saved on this device only. Purchases and deliveries stay unchanged.',
        )}
      </p>
      {data.error ? (
        <div className="packIssue" role="alert">
          {data.error === 'corrupt'
            ? T('تعذّرت قراءة علامات التجهيز المحفوظة.', 'Saved packing marks are damaged.')
            : T('اسمح بالتخزين المحلي ثم أعد المحاولة.', 'Allow local storage and retry.')}
          <button onClick={refresh}>{T('إعادة المحاولة', 'Retry')}</button>
          {data.error === 'corrupt' && (
            <button onClick={clearDamaged}>{T('مسح العلامات التالفة', 'Clear damaged marks')}</button>
          )}
        </div>
      ) : (
        <>
          <div className="packActions">
            <button aria-pressed={remaining} ref={filterBtn} onClick={() => filter(!remaining)}>
              <span>{remaining && <Check />}</span>
              {T('المتبقي فقط', 'Remaining only')}
            </button>
            <button
              disabled={!history.length}
              className="packUndo"
              onClick={() => change(history.at(-1)!, true)}
            >
              <Undo2 />
              {T('تراجع', 'Undo')}
            </button>
          </div>
          {notice && (
            <div className="packNotice" aria-live="polite" role={notice === 'failed' ? 'alert' : undefined}>
              {notice === 'failed'
                ? T(
                    'لم يُحفظ التغيير. تحقق من مساحة الجهاز وأعد المحاولة.',
                    'Change not saved. Check device storage and try again.',
                  )
                : notice === 'sync'
                  ? T(
                      'تحدّثت القائمة من تبويب آخر. راجع العلامات.',
                      'Checklist updated in another tab. Check the marks.',
                    )
                  : T('تم التراجع', 'Undone')}
            </div>
          )}
          <div className="packRooms">
            {rooms.map(({ room, items, done: count }) => (
              <section key={room.id} className="packRoom" data-room={room.id}>
                <div className="packRoomTitle">
                  <h2>
                    <bdi>{room.name}</bdi>
                  </h2>
                  {progress(count, items.length)}
                </div>
                <progress value={count} max={items.length || 1} aria-label={room.name} />
                {items.map(({ uid, position, id, done: packed }) => {
                  const v = s.db[id]
                  return (
                    <label key={uid} className={'packItem' + (packed ? ' isDone' : '')} data-unit={uid}>
                      <input type="checkbox" value={uid} checked={packed} onChange={() => change(uid)} />
                      <img loading="lazy" src={s.photos[id] || productImage(s, v)} alt="" />
                      <span>
                        <strong>
                          {N(position)} · {v.name[+s.en]}
                        </strong>
                        <small>{size(v)}</small>
                      </span>
                      <span className="packMark">{packed && <Check />}</span>
                    </label>
                  )
                })}
                {remaining && count === items.length && (
                  <p className="packComplete">
                    <Check />
                    {T('اكتمل تجهيز الغرفة', 'Room fully packed')}
                  </p>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
