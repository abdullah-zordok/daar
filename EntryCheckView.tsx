import { useEffect, useRef, useState } from 'react'
import { DoorOpen, Plus, Trash2, Undo2, Check, ChevronDown } from 'lucide-react'
import type { Props } from './Furnish'
import type { Room } from './homePlan'
import { productImage } from './productImage'
import {
  entryKey,
  parseRoute,
  newRoute,
  parcel,
  newGate,
  measure,
  inspect,
  type Route,
  type Parcel,
} from './entryCheck'
import './entry.css'

type Tools = Pick<Props, 'T' | 'N' | 's' | 'size' | 'nav'>
type Result = ReturnType<typeof inspect>
function read(key: string) {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    return { raw, route: newRoute(), error: 'read' }
  }
  try {
    return { raw, route: parseRoute(raw), error: '' }
  } catch {
    return { raw, route: newRoute(), error: 'damage' }
  }
}
export function EntryCheck(props: Tools) {
  const { s, T, nav } = props
  const rooms = s.home?.rooms.filter((r) => r.slots.length) ?? []
  const [id, select] = useState<string>(() => history.state?.entryRoom ?? '')
  const room = rooms.find((r) => r.id === id) ?? rooms[0]
  if (!room)
    return (
      <section className="entry entryEmpty" data-testid="entry-check">
        <DoorOpen />
        <h1>{T('فحص المداخل', 'Entry check')}</h1>
        <p>
          {T(
            'أضف غرفة فيها قطع أثاث إلى خطة البيت، ثم افحص مقاسات التغليف هنا.',
            'Add a furnished room to your home plan, then check its package sizes here.',
          )}
        </p>
        <button className="primary" onClick={() => nav('/home-plan')}>
          {T('فتح خطة البيت', 'Open home plan')}
        </button>
      </section>
    )
  return <RoomCheck {...props} key={room.id} room={room} rooms={rooms} select={select} />
}
function RoomCheck({
  s,
  T,
  N,
  size,
  room,
  rooms,
  select,
}: Tools & { room: Room; rooms: Room[]; select: (id: string) => void }) {
  const key = entryKey(s.home!.id, room.id)
  const [base, reset] = useState(() => read(key))
  const [route, set] = useState(base.route)
  const [undo, stack] = useState<Route[]>([])
  const [filter, restrict] = useState(false)
  const [active, open] = useState(room.slots[0].uid)
  const [note, say] = useState('')
  const [busy, wait] = useState(false)
  const group = useRef('')
  const lock = useRef(false)
  const dirty = JSON.stringify(route) !== JSON.stringify(base.route)
  const cm = T('سم', 'cm')
  const axes = [T('العرض', 'Width'), T('العمق', 'Depth'), T('الارتفاع', 'Height')]
  const names = {
    incomplete: T('غير مكتمل', 'Incomplete'),
    fits: T('يناسب الفتحات', 'Fits openings'),
    blocked: T('متعثر', 'Blocked'),
  }
  const rows = room.slots.map(({ uid }, i) => {
    const b = route.boxes[uid] ?? parcel()
    return { uid, i, b, v: s.db[room.plan.items[i].id], result: inspect(route, b) }
  })
  const blocked = rows.filter((x) => x.result.status === 'blocked')
  const fits = rows.filter((x) => x.result.status === 'fits').length
  const allowed = () =>
    !dirty ||
    confirm(T('تجاهل قياسات هذه الغرفة غير المحفوظة؟', 'Discard unsaved measurements for this room?'))
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === key || !e.key) say('conflict')
    }
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('storage', sync)
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('beforeunload', warn)
    }
  }, [key, dirty])
  function edit(next: Route, field = '') {
    if (lock.current) return
    if (!field || field !== group.current) stack([...undo.slice(-49), route])
    // A partial edit must never unmount the focused field under the blocked-only filter.
    if (filter && next.boxes !== route.boxes && inspect(next, next.boxes[active]).status !== 'blocked')
      restrict(false)
    group.current = field
    set(next)
    if (note !== 'conflict') say('')
  }
  function reload() {
    if (!allowed()) return
    const data = read(key)
    reset(data)
    set(data.route)
    stack([])
    say('')
    restrict(false)
    group.current = ''
  }
  async function save() {
    if (lock.current || note === 'conflict') return
    lock.current = true
    wait(true)
    const write = () => {
      if (localStorage.getItem(key) !== base.raw) {
        say('conflict')
        return
      }
      const raw = JSON.stringify(route)
      localStorage.setItem(key, raw)
      reset({ raw, route, error: '' })
      say('saved')
    }
    try {
      if (navigator.locks) await navigator.locks.request(key, write)
      else write()
    } catch {
      say('failed')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  function number(
    label: string,
    value: string,
    field: string,
    apply: (text: string) => Route,
    optional = false,
  ) {
    const invalid = !!value && measure(value, optional) === null
    return (
      <label>
        {label}
        <input
          name={field}
          inputMode="decimal"
          dir="ltr"
          placeholder={optional ? '0' : '—'}
          maxLength={10}
          aria-invalid={invalid}
          value={value}
          disabled={busy}
          onBlur={() => (group.current = '')}
          onChange={(e) => edit(apply(e.target.value), field)}
        />
        {invalid && (
          <small>
            {T('رقم موجب، منزلة عشرية واحدة حتى ١٠٠٠٠', 'Positive, up to 10,000 with one decimal')}
          </small>
        )}
      </label>
    )
  }
  function outcome(result: Result) {
    if (result.status === 'incomplete')
      return (
        <p className="ecMissing">
          {T(
            'أكمل قياسات التغليف والفتحات لإظهار النتيجة.',
            'Complete the package and opening measurements to check fit.',
          )}
        </p>
      )
    const { best, choices, pad } = result
    const { tight } = best
    const gate = route.gates[tight.index]
    const w = measure(gate.width)!,
      h = measure(gate.height)!
    const scale = Math.min(108 / Math.max(w, best.width + 2 * pad), 112 / Math.max(h, best.height + 2 * pad))
    const gap = (n: number) =>
      (n < 0 ? T('ينقص ', 'Short ') : T('متبقٍّ ', 'Spare ')) + N(Math.abs(n) / 10) + ' ' + cm
    return (
      <div
        className={'ecOutcome ' + result.status}
        data-testid="entry-result"
        data-state={result.status}
        data-gap-mm={tight.gap}
        data-opening={tight.index + 1}
      >
        <div className="ecDisplay">
          <svg className="ecDiagram" viewBox="0 0 128 136" aria-hidden="true">
            <rect
              x={64 - (w * scale) / 2}
              y={124 - h * scale}
              width={w * scale}
              height={h * scale}
              fill="white"
              stroke="currentColor"
              strokeWidth="2"
            />
            <rect
              x={64 - (best.width / 2 + pad) * scale}
              y={124 - (best.height + pad * 2) * scale}
              width={(best.width + 2 * pad) * scale}
              height={(best.height + 2 * pad) * scale}
              strokeDasharray="4 3"
              fill="none"
              stroke="currentColor"
            />
            <rect
              x={64 - (best.width * scale) / 2}
              y={124 - (best.height + pad) * scale}
              width={best.width * scale}
              height={best.height * scale}
              fill="currentColor"
              fillOpacity=".24"
              stroke="currentColor"
            />
            <path stroke="currentColor" d="M4 124H124" />
          </svg>
          <div>
            <strong aria-live="polite">
              {names[result.status]} · {gap(tight.gap)}
            </strong>
            <div>
              {T('أضيق نقطة', 'Tightest opening')} · {N(tight.index + 1)} <bdi>{gate.name}</bdi>
            </div>
            <small>
              {T('واجهة الصندوق', 'Box face')} ·{' '}
              <bdi dir="ltr">
                {N(best.width / 10)} × {N(best.height / 10)} {cm}
              </bdi>
            </small>
            <small>
              {T('عرض', 'Width')} · {gap(tight.dx)}
              <br />
              {T('ارتفاع', 'Height')} · {gap(tight.dy)}
            </small>
          </div>
        </div>
        <details>
          <summary>
            {T('اتجاهات المرور', 'Orientations')} · {N(choices.filter((c) => c.tight.gap >= 0).length)}{' '}
            {T('من', 'of')} {N(choices.length)}
          </summary>
          <small>
            {T(
              'البعد الأفقي × الرأسي، والفرق عند أضيق نقطة لكل اتجاه.',
              'Horizontal × vertical, with clearance at each orientation’s limiting opening.',
            )}
          </small>
          {choices.map((c) => (
            <div key={c.x + '-' + c.y} className={c.tight.gap < 0 ? 'ecChoice blocked' : 'ecChoice'}>
              <span>
                {axes[c.x]} × {axes[c.y]}
                <small dir="ltr">
                  {N(c.width / 10)} × {N(c.height / 10)} {cm}
                </small>
              </span>
              <span>
                {gap(c.tight.gap)}
                <small>
                  {T('فتحة', 'Opening')} {N(c.tight.index + 1)} <bdi>{route.gates[c.tight.index].name}</bdi>
                </small>
              </span>
            </div>
          ))}
        </details>
      </div>
    )
  }
  return (
    <div className="entry" data-testid="entry-check">
      <div className="ecHead">
        <div>
          <h1>{T('فحص المداخل', 'Entry check')}</h1>
          <p>
            {T(
              'قارن الصندوق المغلّف بفتحات الطريق إلى الغرفة.',
              'Check the packed box against each opening on the way to the room.',
            )}
          </p>
        </div>
        <label>
          {T('الغرفة', 'Room')}
          <select
            disabled={busy}
            value={room.id}
            onChange={(e) => {
              if (!allowed()) return
              history.replaceState({ ...history.state, entryRoom: e.target.value }, '')
              select(e.target.value)
            }}
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="ecActions">
        <span aria-live="polite">
          {dirty
            ? T('غير محفوظ', 'Unsaved')
            : base.raw
              ? T('محفوظ محليًا', 'Saved locally')
              : T('على هذا الجهاز', 'On this device')}
        </span>
        <button
          className="ecUndo"
          disabled={busy || !undo.length}
          onClick={() => {
            set(undo.at(-1)!)
            stack(undo.slice(0, -1))
            group.current = ''
            restrict(false)
            if (note !== 'conflict') say('')
          }}
        >
          <Undo2 />
          {T('تراجع', 'Undo')}
        </button>
        <button className="primary ecSave" disabled={busy || !dirty || note === 'conflict'} onClick={save}>
          <Check />
          {T('حفظ', 'Save')}
        </button>
      </div>
      {(base.error || note === 'conflict' || note === 'failed') && (
        <div role="alert" className="ecError">
          {note === 'conflict'
            ? T(
                'تغيّرت القياسات في تبويب آخر. لم تُكتب مسودتك.',
                'Measurements changed in another tab. Your draft was not written.',
              )
            : note === 'failed'
              ? T('تعذر الحفظ. تحقق من التخزين ثم حاول مجددًا.', 'Save failed. Check storage and retry.')
              : T('تعذّرت قراءة القياسات المحلية.', 'Cannot read local measurements.')}
          <button onClick={reload}>{T('قراءة المحفوظ', 'Load saved')}</button>
          {base.error === 'damage' && (
            <button
              onClick={() => {
                if (
                  !confirm(
                    T('مسح القياسات التالفة لهذه الغرفة فقط؟', 'Clear damaged measurements for this room?'),
                  )
                )
                  return
                try {
                  if (localStorage.getItem(key) === base.raw) localStorage.removeItem(key)
                  reload()
                } catch {
                  say('failed')
                }
              }}
            >
              {T('مسح التالف', 'Clear damaged data')}
            </button>
          )}
        </div>
      )}
      {!base.error && (
        <>
          <p className="ecLimit">
            {T(
              'تقدير باتجاه ثابت عبر الفتحات فقط. لا يحسب الانعطاف أو مساحة الممر ولا يضمن النقل.',
              'Estimate for a fixed orientation through the openings only. Turns and corridor space are not checked. Passage is not guaranteed.',
            )}
          </p>
          <div className="ecBody">
            <section className="ecRoute">
              <h2>
                <DoorOpen />
                {T('مسار الدخول', 'Entry route')}
              </h2>
              <p>
                {T(
                  'قِس العرض والارتفاع الصافيين لكل فتحة بالسنتيمتر.',
                  'Measure clear width and height in centimetres at each opening.',
                )}
              </p>
              {route.gates.map((g, i) => {
                const update = (patch: Partial<typeof g>) => ({
                  ...route,
                  gates: route.gates.map((v, j) => (i === j ? { ...v, ...patch } : v)),
                })
                return (
                  <fieldset className="ecGate" key={i}>
                    <legend>
                      {T('فتحة', 'Opening')} {N(i + 1)}
                    </legend>
                    <div className="ecGateName">
                      <input
                        maxLength={45}
                        dir="auto"
                        aria-label={T('اسم الفتحة ', 'Opening name ') + N(i + 1)}
                        placeholder={T('اسم اختياري', 'Optional name')}
                        value={g.name}
                        onBlur={() => (group.current = '')}
                        onChange={(e) => edit(update({ name: e.target.value }), 'g' + i)}
                      />
                      {route.gates.length > 1 && (
                        <button
                          disabled={busy}
                          aria-label={T('حذف فتحة ', 'Remove opening ') + N(i + 1)}
                          onClick={() => edit({ ...route, gates: route.gates.filter((_, j) => j !== i) })}
                        >
                          <Trash2 />
                        </button>
                      )}
                    </div>
                    <div className="ecFields">
                      {number(axes[0], g.width, 'gate-w-' + i, (width) => update({ width }))}
                      {number(axes[2], g.height, 'gate-h-' + i, (height) => update({ height }))}
                    </div>
                  </fieldset>
                )
              })}
              <button
                className="ecAdd"
                disabled={busy}
                onClick={() => edit({ ...route, gates: [...route.gates, newGate()] })}
              >
                <Plus />
                {T('إضافة فتحة', 'Add opening')}
              </button>
              {number(
                T('هامش لكل جانب (سم) · اختياري', 'Margin per side (cm) · optional'),
                route.margin,
                'margin',
                (margin) => ({ ...route, margin }),
                true,
              )}
            </section>
            <section className="ecPieces">
              <div className="ecListTitle">
                <h2>
                  {T('الصناديق', 'Boxes')} · {N(rows.length)}
                </h2>
                <button
                  className="ecFilter"
                  aria-pressed={filter}
                  onClick={() => {
                    restrict(!filter)
                    if (!filter && blocked.length) open(blocked[0].uid)
                  }}
                >
                  {filter && <Check />}
                  {T('المتعثر فقط', 'Blocked only')} · {N(blocked.length)}
                </button>
              </div>
              <p>
                {T(
                  'أدخل أبعاد التغليف الفعلية بالسنتيمتر. مقاس الأثاث للمرجع فقط.',
                  'Enter actual package dimensions in cm. Furniture sizes are for reference only.',
                )}
              </p>
              <div className="ecCounts" aria-live="polite">
                {names.fits} {N(fits)} · {names.incomplete} {N(rows.length - fits - blocked.length)}
              </div>
              {filter && !blocked.length && (
                <p>
                  {T(
                    'لا توجد صناديق متعثرة بين القياسات المكتملة.',
                    'No blocked boxes among completed measurements.',
                  )}
                </p>
              )}
              {(filter ? blocked : rows).map(({ uid, i, b, v, result }) => {
                function update(next: Partial<Parcel>) {
                  return { ...route, boxes: { ...route.boxes, [uid]: { ...b, ...next } } }
                }
                return (
                  <article className="ecBox" key={uid} data-unit={uid} data-state={result.status}>
                    <button
                      className="ecToggle"
                      aria-expanded={active === uid}
                      onClick={() => open(active === uid ? '' : uid)}
                    >
                      <img src={productImage(s, v)} alt="" loading="lazy" />
                      <span>
                        <b>
                          {N(i + 1)} · {v.name[+s.en]}
                        </b>
                        <small>{size(v)}</small>
                      </span>
                      <em>{names[result.status]}</em>
                      <ChevronDown />
                    </button>
                    {active === uid && (
                      <div className="ecEditor">
                        <div className="ecFields">
                          {number(axes[0], b.width, 'box-w-' + i, (width) => update({ width }))}
                          {number(axes[1], b.depth, 'box-d-' + i, (depth) => update({ depth }))}
                          {number(axes[2], b.height, 'box-h-' + i, (height) => update({ height }))}
                        </div>
                        <label className="ecTilt">
                          <input
                            type="checkbox"
                            checked={b.tilt}
                            onChange={() => edit(update({ tilt: !b.tilt }))}
                          />
                          {T(
                            'يسمح التغليف بوضع الصندوق على جانبه',
                            'Packaging permits laying this box on its side',
                          )}
                        </label>
                        {outcome(result)}
                      </div>
                    )}
                  </article>
                )
              })}
            </section>
          </div>
        </>
      )}
    </div>
  )
}
