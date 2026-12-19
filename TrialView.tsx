import { CompareDesigns } from './CompareDesigns'
import { useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Move,
  RotateCw,
  Undo2,
  TriangleAlert,
  Scan,
  Bookmark,
} from 'lucide-react'
import { box, fit, boardQuote, shops, published, model, type Place } from './domain'
import {
  ADD,
  SKIP,
  matches,
  footprint,
  inspectTrial,
  locate,
  trialRows,
  saveTrial,
  type TrialRow,
} from './trial'
import { OpeningLayer, openingLabel } from './Openings'
import { productImage } from './productImage'
import type { Props } from './Furnish'
import './trial.css'

export function Trial({
  s,
  ids,
  plan,
  T,
  N,
  money,
  size,
  commit,
  editCopy,
  back,
}: Props & { ids: number[]; back: () => void }) {
  const L = +s.en,
    db = s.db
  const [comparing, compare] = useState(false)
  const [source, setSource] = useState(-1)
  const [base, setBase] = useState(() => structuredClone(plan))
  const [choices, match] = useState(() => matches(base, ids, db))
  const [rows, update] = useState<TrialRow[] | null>(null)
  const [current, pick] = useState(0)
  const [past, history] = useState<{ rows: TrialRow[]; current: number }[]>([])
  const [name, rename] = useState(''),
    [message, notice] = useState(''),
    [saved, done] = useState('')
  const canvas = useRef<HTMLDivElement>(null)
  if (comparing)
    return (
      <CompareDesigns
        {...{ s, plan, T, N, money, commit, editCopy }}
        initial={[source < 0 ? -1 : source + 1, 0]}
        back={() => {
          compare(false)
          requestAnimationFrame(() =>
            document.querySelector<HTMLButtonElement>('.trialSuccess .compareStart')?.focus(),
          )
        }}
      />
    )
  const list = rows ?? base.items.map((piece, source) => ({ piece, placed: true, source, board: -1 }))
  const hits = inspectTrial(base, list, db),
    visible = footprint(base, list)
  const conflicts = hits.filter((h) => h.status === 'conflict').length,
    missing = hits.filter((h) => h.status === 'missing').length
  const q = boardQuote(
      s,
      visible.items.map((t) => t.id),
    ),
    before = boardQuote(
      s,
      base.items.map((t) => t.id),
    )
  const selected = list[current],
    t = selected?.piece,
    v = t && db[t.id]
  const work = T('مخطط العمل', 'Working plan')
  const sourceName = source === -1 ? work : s.designs[source + (saved ? 1 : 0)]?.name
  const header = T('جرّب اللوحة في غرفتي', 'Try board in my room')
  function setIndex(i: number) {
    pick(i)
    notice('')
  }
  function change(next: TrialRow[], index = current) {
    if (!rows) return
    history([...past.slice(-29), { rows, current }])
    update(next)
    setIndex(index)
  }
  function modify(piece: Place, placed = true) {
    const inside = fit(piece, base, db)
    if (placed && !inside) {
      notice(T('المقاس يتجاوز حدود الغرفة', 'Too large for these walls'))
      return
    }
    change(list.map((r, i) => (i === current ? { ...r, piece: inside ?? piece, placed } : r)))
  }
  function move(x: number, z: number) {
    if (!selected?.placed) return
    const next = fit({ ...t, x: Math.round(x), z: Math.round(z) }, base, db)
    if (!next || (next.x === t.x && next.z === t.z)) {
      notice(T('وصلت إلى الحدّ', 'At room boundary'))
      return
    }
    modify(next)
  }
  function focusMap() {
    canvas.current?.scrollIntoView({ block: 'nearest' })
    canvas.current?.focus({ preventScroll: true })
  }
  function findPlace() {
    const point = locate(base, list, current, db)
    if (!point) {
      notice(
        T(
          'لم نجد مكانًا خاليًا على الشبكة. حرّك قطعة أخرى أو جرّب مقاسًا مختلفًا.',
          'No free grid position found. Move another item or try another size.',
        ),
      )
      return
    }
    modify(point)
  }
  function resize(id: number) {
    const next = { ...t, id },
      a = box(t, db),
      b = box(next, db)
    const point = fit(
      { ...next, x: Math.round(t.x + (a.w - b.w) / 2), z: Math.round(t.z + (a.d - b.d) / 2) },
      base,
      db,
    )
    if (point && selected.placed) {
      modify(point)
      return
    }
    const draft = list.map((r, i) => (i === current ? { ...r, piece: next, placed: false } : r))
    const found = locate(base, draft, current, db)
    if (found) modify(found)
    else change(draft)
  }
  const detail = (i: number) => {
    const h = hits[i]
    if (h.status === 'missing')
      return h.tooBig
        ? T('أكبر من الغرفة بالاتجاهين', 'Too big in either orientation')
        : T('لم نجد موضعًا خاليًا', 'No clear position found')
    if (h.status === 'ok') return T('ملائمة', 'Fits')
    return [
      ...h.doors.map((k) => T('تعيق ', 'Blocks ') + openingLabel(base, k, s.en)),
      ...h.clashes.map((j) => T('تتداخل مع ', 'Overlaps ') + N(j + 1) + ' · ' + db[list[j].piece.id].name[L]),
      ...(h.outside ? [T('خارج الحدود', 'Outside room')] : []),
    ].join(' / ')
  }
  const start = () => {
    const draft = trialRows(base, ids, choices, db)
    const issues = inspectTrial(base, draft, db)
    update(draft)
    setIndex(
      Math.max(
        0,
        issues.findIndex((h) => h.status !== 'ok'),
      ),
    )
    history([])
    window.scrollTo(0, 0)
    requestAnimationFrame(focusMap)
  }
  function jump(status: string) {
    const indexes = hits.flatMap((h, i) => (h.status === status ? [i] : []))
    if (!indexes.length) return
    setIndex(indexes[(indexes.indexOf(current) + 1) % indexes.length])
    focusMap()
  }
  const delta = q.total - before.total
  const control = (i: number) => {
    const row = list[i],
      p = db[row.piece.id]
    return (
      <button
        key={i}
        className={'fitRow ' + hits[i].status}
        aria-pressed={i === current}
        onClick={() => {
          setIndex(i)
          if (innerWidth < 901) focusMap()
        }}
      >
        <b>{N(i + 1)}</b>
        <img src={productImage(s, p)} alt="" />
        <span>
          <strong>{p.name[L]}</strong>
          <small>
            {row.board < 0
              ? T('من المخطط', 'From plan')
              : row.source < 0
                ? T('إضافة', 'Added')
                : T('مطابقة', 'Matched')}{' '}
            · {N(p.w)} × {N(p.d)}
          </small>
          <span className="fitNote">{detail(i)}</span>
        </span>
        {hits[i].status === 'ok' ? <Check /> : <TriangleAlert />}
      </button>
    )
  }
  return (
    <div className="trial">
      <div className="trialHead">
        <button onClick={back}>
          {s.en ? <ArrowLeft /> : <ArrowRight />}
          {T('اللوحة', 'Board')}
        </button>
        <h1>{header}</h1>
      </div>
      <div className="trialDesk">
        <div className="trialMap" ref={canvas} tabIndex={-1}>
          <div className="trialTitle">
            <strong>{sourceName}</strong>
            <bdi dir="ltr">
              {N(base.w)} × {N(base.d)} {T('سم', 'cm')}
            </bdi>
          </div>
          <div className="trialFloor">
            <svg
              className="trialSvg"
              viewBox={'0 0 ' + base.w + ' ' + base.d}
              style={{
                aspectRatio: base.w + '/' + base.d,
                maxWidth: 'calc(var(--map-height) * ' + base.w / base.d + ')',
              }}
              aria-label={T('مسقط الغرفة', 'Floor plan')}
              onClick={(e) => {
                if (!rows || !t || saved) return
                const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                    e.currentTarget.getScreenCTM()!.inverse(),
                  ),
                  b = box(t, db)
                const next = { ...t, x: Math.round(point.x - b.w / 2), z: Math.round(point.y - b.d / 2) }
                modify(next)
              }}
            >
              <defs>
                <pattern id="trialGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M20 0H0V20" fill="none" stroke="#bacac3" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width={base.w} height={base.d} fill="url(#trialGrid)" />
              {list.map((row, i) => {
                if (!row.placed) return null
                const piece = row.piece,
                  b = box(piece, db),
                  item = db[piece.id],
                  bad = hits[i].status === 'conflict',
                  on = i === current
                return (
                  <g
                    key={i}
                    role="button"
                    tabIndex={0}
                    aria-pressed={on}
                    aria-label={N(i + 1) + ' ' + item.name[L] + ' · ' + detail(i)}
                    onClick={(e) => {
                      e.stopPropagation()
                      setIndex(i)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setIndex(i)
                      }
                      if (!rows || saved || !on || !e.key.startsWith('Arrow')) return
                      e.preventDefault()
                      move(
                        t.x + (e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0),
                        t.z + (e.key === 'ArrowUp' ? -10 : e.key === 'ArrowDown' ? 10 : 0),
                      )
                    }}
                    transform={'translate(' + piece.x + ' ' + piece.z + ')'}
                  >
                    <rect
                      width={b.w}
                      height={b.d}
                      rx="5"
                      fill={item.color}
                      fillOpacity={on ? 0.88 : 0.65}
                      stroke={bad ? '#b63820' : on ? '#005342' : '#4b6056'}
                      strokeWidth={on || bad ? 4 : 1.5}
                    />
                    <g
                      pointerEvents="none"
                      transform={
                        'translate(' +
                        b.w / 2 +
                        ' ' +
                        b.d / 2 +
                        ') rotate(' +
                        piece.a +
                        ') translate(' +
                        -item.w / 2 +
                        ' ' +
                        -item.d / 2 +
                        ')'
                      }
                      stroke="#17211d"
                      strokeWidth="1"
                      strokeOpacity=".55"
                    >
                      {[0, 3, 7, 10, 12, 16].includes(model(item)) ? (
                        <>
                          <rect
                            x="5"
                            y="5"
                            rx="5"
                            width={item.w - 10}
                            height={item.d * 0.19}
                            fill="#14221a"
                            fillOpacity=".35"
                          />
                          <rect
                            x={item.w * 0.16}
                            y={item.d * 0.26}
                            rx="5"
                            width={item.w * 0.68}
                            height={item.d * 0.68}
                            fill="#fff"
                            fillOpacity=".18"
                          />
                          {model(item) === 3 && (
                            <path d={'M' + item.w / 2 + ' ' + item.d * 0.26 + 'V' + item.d * 0.94} />
                          )}
                          {[0, 3].includes(model(item)) &&
                            [5, item.w * 0.86].map((x) => (
                              <rect
                                key={x}
                                x={x}
                                y={item.d * 0.26}
                                rx="3"
                                width={item.w * 0.09}
                                height={item.d * 0.62}
                                fill="#17211d"
                                fillOpacity=".27"
                              />
                            ))}
                        </>
                      ) : [1, 4, 5, 8, 11, 13, 14, 15, 17].includes(model(item)) ? (
                        <ellipse
                          cx={item.w / 2}
                          cy={item.d / 2}
                          rx={item.w * 0.46}
                          ry={item.d * 0.46}
                          fill="#fff"
                          fillOpacity=".17"
                        />
                      ) : (
                        <rect
                          x="4"
                          y="4"
                          width={item.w - 8}
                          height={item.d - 8}
                          rx="2"
                          fill="#fff"
                          fillOpacity=".12"
                        />
                      )}
                    </g>
                    {on && (
                      <rect
                        x="4"
                        y="4"
                        width={b.w - 8}
                        height={b.d - 8}
                        rx="3"
                        fill="none"
                        stroke="white"
                        strokeWidth="2"
                        strokeDasharray="6 3"
                      />
                    )}
                  </g>
                )
              })}
              <g pointerEvents="none">
                <OpeningLayer plan={visible} db={db} />
                {list.map(({ piece, placed }, i) => {
                  if (!placed) return null
                  const b = box(piece, db)
                  return (
                    <g
                      key={i}
                      transform={'translate(' + (piece.x + b.w / 2) + ' ' + (piece.z + b.d / 2) + ')'}
                    >
                      <circle
                        r="13"
                        fill={hits[i].status === 'conflict' ? '#b63820' : '#005342'}
                        stroke="white"
                        strokeWidth="2"
                      />
                      <text y="5" fontWeight="600" fontSize="15" textAnchor="middle" fill="white">
                        {N(i + 1)}
                      </text>
                    </g>
                  )
                })}
              </g>
            </svg>
          </div>
          <div className="scaleLine">
            <span>{T('كل مربّع ٢٠ سم', '20 cm grid')}</span>
            <span>{T('قياس تقريبي', 'Approximate')}</span>
          </div>
          {rows && (
            <div className="fitStats" aria-live="polite">
              <button disabled={list.length === conflicts + missing} onClick={() => jump('ok')}>
                {N(list.length - conflicts - missing)} {T('ملائمة', 'fit')}
              </button>
              <button disabled={!conflicts} onClick={() => jump('conflict')}>
                {N(conflicts)} {T('متعارضة', conflicts === 1 ? 'conflict' : 'conflicts')}
              </button>
              <button disabled={!missing} onClick={() => jump('missing')}>
                {N(missing)} {T('بلا موضع', 'unplaced')}
              </button>
            </div>
          )}
          {rows && selected && !saved && (
            <div className="trialControls">
              <div className={'fitRow ' + hits[current].status}>
                <b>{N(current + 1)}</b>
                <img src={productImage(s, v)} alt="" />
                <span>
                  <strong>{v.name[L]}</strong>
                  <small>
                    {shops[v.s][L]} · {size(v)}
                  </small>
                  <span className="fitNote" aria-live="polite">
                    {detail(current)}
                  </span>
                </span>
                {money(v.price)}
              </div>
              <div className="nudges" dir="ltr">
                {(
                  [
                    [0, -10, ArrowUp, 'أعلى', 'Up'],
                    [-10, 0, ArrowLeft, 'يسار', 'Left'],
                    [10, 0, ArrowRight, 'يمين', 'Right'],
                    [0, 10, ArrowDown, 'أسفل', 'Down'],
                  ] as const
                ).map(([x, z, Icon, ar, en]) => (
                  <button
                    key={en}
                    disabled={!selected.placed}
                    aria-label={T(ar, en)}
                    onClick={() => move(t.x + x, t.z + z)}
                  >
                    <Icon />
                  </button>
                ))}
                <button
                  aria-label={T('تدوير', 'Rotate')}
                  disabled={hits[current].tooBig}
                  onClick={() => modify({ ...t, a: (t.a + 90) % 360 }, selected.placed)}
                >
                  <RotateCw />
                </button>
                <button
                  aria-label={T('تراجع', 'Undo')}
                  disabled={!past.length}
                  onClick={() => {
                    const old = past.at(-1)!
                    update(old.rows)
                    setIndex(old.current)
                    history(past.slice(0, -1))
                  }}
                >
                  <Undo2 />
                </button>
              </div>
              <small>
                {T('انقر موضعًا أو تحرّك ١٠ سم بالأسهم.', 'Tap a position or move 10 cm with arrows.')}{' '}
                {selected.placed && (
                  <bdi dir="ltr">
                    {N(t.x)}, {N(t.z)} · {N(t.a)}°
                  </bdi>
                )}
              </small>

              <div className="fitActions">
                <button onClick={findPlace}>
                  <Move />
                  {T('موضع خالٍ', 'Find space')}
                </button>
                <select
                  name="fitSize"
                  aria-label={T('تغيير المقاس', 'Change size')}
                  value={t.id}
                  onChange={(e) => resize(+e.target.value)}
                >
                  {db
                    .filter((p) => p.p === v.p && (p.id === v.id || published(s, p)))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {N(p.w)} × {N(p.d)} · {N(p.price / 100)} {T('ر.س', 'SAR')}
                      </option>
                    ))}
                </select>
                <button
                  className="omit"
                  disabled={list.length === 1}
                  onClick={() =>
                    change(
                      list.filter((_, i) => i !== current),
                      Math.max(0, current - 1),
                    )
                  }
                >
                  {T('استبعاد', 'Exclude')}
                </button>
              </div>
              {message && <p role="alert">{message}</p>}
            </div>
          )}
        </div>
        <div className="trialSide">
          {!rows ? (
            <div className="matchPanel">
              <label>
                {T('اختر مخطط الغرفة', 'Choose a room plan')}
                <select
                  name="fitSource"
                  value={source}
                  onChange={(e) => {
                    const n = +e.target.value,
                      next = structuredClone(n === -1 ? plan : s.designs[n].plan)
                    setSource(n)
                    setBase(next)
                    match(matches(next, ids, db))
                    setIndex(0)
                  }}
                >
                  <option value="-1">{work}</option>
                  {s.designs.map((d, i) => (
                    <option key={i} value={i}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <h2>{T('راجع القطع والكميات', 'Review items and quantities')}</h2>
              <p>
                {T(
                  'كل صف لوحدة واحدة. تبقى القطع الأخرى في المخطط. اختر الإضافة صراحةً لتكرار قطعة.',
                  'One row per unit. Other furniture stays. Choose Add explicitly for extra copies.',
                )}
              </p>
              {ids.map((id, i) => {
                const item = db[id]
                return (
                  <label key={i} className="matchRow">
                    <img src={productImage(s, item)} alt="" />
                    <span>
                      {N(i + 1)} · {item.name[L]}
                      <small>{size(item)}</small>
                      {choices[i] >= 0 && base.items[choices[i]].id !== id && (
                        <small>
                          {T('بدل', 'Instead of')} {db[base.items[choices[i]].id].name[L]} ·{' '}
                          {N(db[base.items[choices[i]].id].w)} {T('سم', 'cm')}
                        </small>
                      )}
                    </span>
                    <select
                      name={'match' + i}
                      value={choices[i]}
                      onChange={(e) => {
                        const value = +e.target.value
                        match(choices.map((a, j) => (j === i ? value : a)))
                        if (value >= 0) setIndex(value)
                      }}
                    >
                      <option value={SKIP}>{T('تجاوز', 'Skip')}</option>
                      <option value={ADD}>{T('إضافة وحدة', 'Add one')}</option>
                      {base.items.map((p, k) => (
                        <option key={k} value={k} disabled={choices.some((a, j) => j !== i && a === k)}>
                          {p.id === id ? T('مطابقة', 'Match') : T('استبدال', 'Replace')} {N(k + 1)}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              })}
              <div className="matchCounts">
                {T('في المخطط', 'In plan')} {N(base.items.length)} · {T('مطابقة', 'Linked')}{' '}
                {N(choices.filter((k) => k >= 0).length)} · {T('إضافة', 'Add')}{' '}
                {N(choices.filter((k) => k === ADD).length)} · {T('تجاوُز', 'Skip')}{' '}
                {N(choices.filter((k) => k === SKIP).length)}
              </div>
              <button
                className="primary beginTrial"
                disabled={choices.every((k) => k === SKIP) && !base.items.length}
                onClick={start}
              >
                <Scan />
                {T('معاينة التوزيع', 'Preview layout')}
              </button>
              <small>
                {T(
                  'نبحث عن موضع متاح بخطوات ٥ سم. قد توجد ترتيبات أخرى.',
                  'We check positions in 5 cm steps. Other layouts may fit.',
                )}
              </small>
            </div>
          ) : (
            <>
              <details className="fitList" open>
                <summary>
                  {T('قطع المعاينة', 'Preview items')} ({N(list.length)}) · {money(q.total)}
                </summary>
                {list.map((_, i) => control(i))}
              </details>
              <div className="fitCost">
                <span>
                  {T('قيمة القطع الموضوعة', 'Placed items')}
                  {money(q.cost)}
                </span>
                <span>
                  {T('الشحن', 'Shipping')}
                  {money(q.shipping)}
                </span>
                <strong>
                  {T('الإجمالي', 'Total')}
                  {money(q.total)}
                </strong>
                <span>
                  {T('الفرق عن المخطط', 'Change vs plan')}
                  <span>
                    {delta > 0 ? '+' : ''}
                    {money(delta)}
                  </span>
                </span>
                {!!q.unavailable.length && (
                  <small>{T('يشمل التقدير كميات غير متاحة', 'Estimate includes unavailable units')}</small>
                )}
              </div>
              {saved ? (
                <div className="trialSuccess">
                  <strong>
                    <Check />
                    {T('حُفظت نسخة مستقلة', 'Independent copy saved')}
                  </strong>
                  <span dir="auto">{saved}</span>
                  <button className="primary" onClick={() => editCopy(visible)}>
                    {T('تحرير النسخة في المخطط', 'Edit copy in planner')}
                  </button>
                  <button
                    className="compareStart"
                    onClick={() => {
                      compare(true)
                      window.scrollTo(0, 0)
                    }}
                  >
                    {T('قارن تصميمين', 'Compare designs')}
                  </button>
                </div>
              ) : (
                <>
                  <button
                    className="reviewAgain"
                    onClick={() => {
                      if (
                        !past.length ||
                        confirm(T('العودة للمطابقة وإلغاء تحريك القطع؟', 'Review matches and discard moves?'))
                      ) {
                        update(null)
                        setIndex(0)
                        window.scrollTo(0, 0)
                      }
                    }}
                  >
                    {T('مراجعة المطابقة', 'Review matches')}
                  </button>
                  <form
                    className="trialSave"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!saveTrial(s, name, base, list)) {
                        notice(T('اختر اسمًا جديدًا للنسخة', 'Choose a unique name'))
                        return
                      }
                      done(name.trim())
                      commit(T('حُفظ التصميم', 'Design saved'))
                      requestAnimationFrame(() =>
                        document.querySelector('.trialSuccess')?.scrollIntoView({ block: 'nearest' }),
                      )
                    }}
                  >
                    <label>
                      {T('اسم النسخة الجديدة', 'New copy name')}
                      <input
                        name="copyName"
                        value={name}
                        required
                        maxLength={50}
                        onChange={(e) => {
                          rename(e.target.value)
                          notice('')
                        }}
                      />
                    </label>
                    {(missing > 0 || conflicts > 0) && (
                      <small>
                        {T(
                          'عالج التنبيهات أو استبعد القطع قبل الحفظ.',
                          'Resolve issues or exclude pieces before saving.',
                        )}
                      </small>
                    )}
                    {name.trim() &&
                      s.designs.some((d) => d.name.toLowerCase() === name.trim().toLowerCase()) && (
                        <small role="alert">{T('هذا الاسم مستخدم', 'Name already used')}</small>
                      )}
                    <button
                      className="primary"
                      disabled={
                        !!(missing || conflicts) ||
                        !name.trim() ||
                        s.designs.some((d) => d.name.toLowerCase() === name.trim().toLowerCase())
                      }
                    >
                      <Bookmark />
                      {T('حفظ نسخة مستقلة', 'Save independent copy')}
                    </button>
                  </form>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
