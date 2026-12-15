import { createContext, useContext, useRef, useState, useEffect } from 'react'
import { X, Undo2, Check, ShoppingBag } from 'lucide-react'
import { box, shops, published, saveDesign, type Plan } from './domain'
import { prepare, estimate, type Phase, type Schedule } from './stages'
import { BagDelta } from './BagDelta'
import { save } from './store'
import { OpeningLayer } from './Openings'
import { productImage } from './Products'
import type { Props } from './Furnish'
import './stages.css'
import { deliveries, validLinks } from './receipts'
import { DeliveryReview } from './DeliveryReview'
import { ShippingReview } from './ShippingReview'
import { PackageCheck, Truck, LockKeyhole, LockKeyholeOpen } from 'lucide-react'

export const RefreshBag = createContext<() => void>(() => {})
type Input = Pick<Props, 's' | 'money' | 'T' | 'N'> & {
  index: number
  plan: Plan
  close: () => void
  created?: (i: number) => void
}
export function Stages({ s, money, T, N, index, plan, close, created }: Input) {
  const design = s.designs[index],
    p = design?.plan ?? plan,
    L = +s.en
  const [{ value, changed, repriced, invalid, removed }] = useState(() =>
    prepare(s, p, design?.schedule, index),
  )
  const [shipping, compareShipping] = useState(false),
    [expired, expire] = useState(false)
  const [review, track] = useState(false)
  const units = deliveries(s, index)

  const [resolved, resolve] = useState(false)
  const needsReview = !resolved && (invalid.length > 0 || removed > 0)
  const [d, set] = useState(value),
    [history, stack] = useState<Schedule[]>([]),
    [selected, pick] = useState(0)
  const linked = units.find((u) => u.key === d.links?.[selected]?.key)
  const [name, rename] = useState(''),
    [busy, wait] = useState(false),
    [message, say] = useState('')
  const [phase, preview] = useState<'now' | 'later' | null>(null)
  const panel = useRef<HTMLDialogElement>(null)
  const refresh = useContext(RefreshBag)
  const title = T('خطة التأثيث', 'Furnishing plan')
  const [baseline, snapshot] = useState(value)
  const dirty = JSON.stringify(d) !== JSON.stringify(baseline)
  const stale =
    expired ||
    needsReview ||
    ((changed || repriced) &&
      design?.schedule?.layout !== undefined &&
      (design.schedule.layout !== d.layout || design.schedule.market !== d.market))
  function choose(i: number) {
    pick(i)
    const el = panel.current?.querySelector('.stPicker')
    if (
      el &&
      (el.getBoundingClientRect().top < 100 || el.getBoundingClientRect().bottom > window.innerHeight)
    )
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
  const phases: Phase[] = ['owned', 'now', 'later']
  const names = {
    owned: T('عندي بالفعل', 'Already own'),
    now: T('أشتري الآن', 'Buy now'),
    later: T('لاحقًا', 'Later'),
  }
  const q = estimate(s, d)
  const numbers = d.ids.map((_, i) => i)
  useEffect(() => {
    const el = panel.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    if (!dirty) return
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  function leave() {
    if (
      !busy &&
      (!dirty || confirm(T('تجاهل تغييرات الخطة غير المحفوظة؟', 'Discard unsaved changes to this plan?')))
    )
      close()
  }
  function update(next: Schedule) {
    stack([...history.slice(-49), d])
    set(next)
    say('')
  }
  function write() {
    if (busy || expired) return
    if (!validLinks(d, deliveries(s, index))) {
      say(T('راجع ربط المشتريات.', 'Check purchase links.'))
      return
    }
    const draft = { ...s, designs: [...s.designs] }
    let i = index
    {
      if (!design) {
        if (!saveDesign(draft, name, p)) {
          say(T('اكتب اسمًا جديدًا للتصميم.', 'Enter a unique design name.'))
          return
        }
        draft.designs.push(draft.designs.shift()!)
        i = draft.designs.length - 1
      }
      draft.designs[i] = { ...draft.designs[i], schedule: d }
    }
    wait(true)
    say('')
    save(
      draft,
      () => {
        wait(false)
        say(T('تعذّر الحفظ، حاول ثانية.', 'Could not save. Retry.'))
      },
      () => {
        wait(false)
        {
          s.designs = draft.designs
          resolve(true)
          snapshot(d)
          if (!design) created?.(i)
          say(T('حُفظت الخطة', 'Plan saved'))
        }
      },
    )
  }
  const balance = q.balance
  return (
    <dialog
      className="staging"
      ref={panel}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        leave()
      }}
    >
      <div className="stHead">
        <div>
          <small>{design?.name ?? T('مخطط العمل', 'Working plan')}</small>
          <h2>{title}</h2>
        </div>
        <button
          className="stUndo"
          aria-label={T('تراجع', 'Undo')}
          disabled={busy || !history.length}
          onClick={() => {
            set(history.at(-1)!)
            stack(history.slice(0, -1))
            say('')
          }}
        >
          <Undo2 />
        </button>
        <button
          className="primary stSave"
          disabled={busy || expired || (!d.ids.length && !removed)}
          onClick={() => write()}
        >
          {T('حفظ الخطة', 'Save plan')}
        </button>
        <button className="stExit" disabled={busy} aria-label={T('إغلاق', 'Close')} onClick={leave}>
          <X />
        </button>
      </div>
      <div className="stMsg" aria-live="polite">
        {message || (dirty ? T('تغييرات غير محفوظة', 'Unsaved changes') : '')}
      </div>
      {!design && (
        <label className="stName">
          {T('احفظ الخطة مع نسخة جديدة باسم', 'Save with a new design named')}{' '}
          <input value={name} maxLength={50} onChange={(e) => rename(e.target.value)} />
        </label>
      )}
      {needsReview && (
        <div className="delAlert" role="alert">
          {invalid.length > 0 &&
            T(
              'توقّف ربط القطع التالية بسبب إرجاع أو عدم توفر الوحدة، ونُقلت إلى لاحقًا. ',
              'Links stopped due to a return or unavailable unit. Moved to Later · ',
            )}
          {invalid.map(N).join(' · ')}{' '}
          {removed > 0 &&
            T('روابط ستُفك لحذف قطع أو تغيّر مقاسها · ', 'Links released for removed or resized pieces · ') +
              N(removed)}
        </div>
      )}
      {expired && (
        <p className="delAlert">
          {T('تغيّرت البيانات. أعد تحميل الصفحة قبل الحفظ.', 'Data changed. Reload before saving.')}
        </p>
      )}
      {stale && !expired && (
        <p className="stWarn">
          {changed &&
            T(
              'تغيّر التصميم. راجع توزيع القطع. الإضافات الجديدة مؤجّلة. ',
              'Layout changed. Review assignments. New pieces start in Later. ',
            )}
          {repriced &&
            T(
              'تغيّرت الأسعار أو الشحن أو التوفر أو قائمة القطع. ',
              'Prices, shipping, availability or items changed. ',
            )}
          {T('راجع الخطة واحفظها قبل الإضافة.', 'Review and save before adding.')}
        </p>
      )}
      {d.ids.length > 0 && (
        <button className="delLaunch" disabled={busy} onClick={() => track(true)}>
          <PackageCheck />
          {T('متابعة المشتريات', 'Track purchases')}
          <span>
            {T('من الطلبات', 'From orders')} · {N(d.links?.filter(Boolean).length ?? 0)}
          </span>
        </button>
      )}
      {shipping && (
        <ShippingReview
          {...{ s, d, T, N, money }}
          expired={() => expire(true)}
          close={() => compareShipping(false)}
          apply={(next) => {
            update(next)
            compareShipping(false)
            say(
              T(
                'تم التجميع في المسودة. احفظ الخطة للاحتفاظ به.',
                'Combined in draft. Save the plan to keep it.',
              ),
            )
            panel.current?.scrollTo(0, 0)
          }}
        />
      )}
      {review && (
        <DeliveryReview
          {...{ s, T, N, money, d, units }}
          close={() => track(false)}
          apply={(next) => {
            update(next)
            say(
              T(
                'طُبّقت المعاينة. احفظ الخطة لتثبيت التغييرات.',
                'Preview applied. Save the plan to keep changes.',
              ),
            )
            panel.current?.scrollTo(0, 0)
          }}
        />
      )}
      {!d.ids.length ? (
        <p>{T('لا توجد قطع في هذا التصميم.', 'No furniture in this design.')}</p>
      ) : (
        <div className="stGrid">
          <section>
            <div className="stMap">
              <svg
                className="stSvg"
                viewBox={[-14, -14, p.w + 28, p.d + 28].join(' ')}
                style={{ aspectRatio: (p.w + 28) / (p.d + 28) }}
                aria-label={title}
              >
                <defs>
                  <pattern id="stLines" width="20" height="20" patternUnits="userSpaceOnUse">
                    <path d="M20 0H0V20" stroke="#d7e3de" fill="none" />
                  </pattern>
                </defs>
                <rect width={p.w} height={p.d} fill="white" />
                <rect width={p.w} height={p.d} fill="url(#stLines)" stroke="#36594b" strokeWidth={3} />
                <OpeningLayer plan={p} db={s.db} />
                {p.items.map((t, i) => {
                  const b = box(t, s.db),
                    v = s.db[t.id]
                  return (
                    <g
                      key={i}
                      tabIndex={0}
                      role="button"
                      aria-label={N(i + 1) + ' ' + v.name[L] + ' · ' + names[d.steps[i]]}
                      aria-pressed={i === selected}
                      className={d.steps[i]}
                      onClick={() => choose(i)}
                      onKeyDown={(e) => {
                        if (['Enter', ' '].includes(e.key)) {
                          e.preventDefault()
                          choose(i)
                        }
                      }}
                      transform={'translate(' + (t.x + b.w / 2) + ' ' + (t.z + b.d / 2) + ')'}
                    >
                      <rect
                        x={-v.w / 2}
                        y={-v.d / 2}
                        width={v.w}
                        height={v.d}
                        transform={'rotate(' + t.a + ')'}
                        rx={v.w === v.d ? v.w : 9}
                        fill={v.color}
                        fillOpacity={0.28}
                        stroke={v.color}
                        strokeWidth={2}
                      />
                      <circle r={18} fill="currentColor" stroke="white" strokeWidth={2} />
                      <text y={6} fill="white" textAnchor="middle" fontWeight="bold" fontSize={19}>
                        {N(i + 1)}
                      </text>
                    </g>
                  )
                })}
              </svg>
              <div className="stLegend">
                {phases.map((a) => (
                  <span className={a} key={a}>
                    {names[a]} · {N(d.steps.filter((t) => t === a).length)}
                  </span>
                ))}
              </div>
            </div>
            <div className="stBudget">
              <label>
                {T('ميزانية الآن (ر.س.)', 'Now budget (SAR)')}
                <input
                  type="number"
                  min="0"
                  step=".01"
                  inputMode="decimal"
                  placeholder="—"
                  value={d.budget === null ? '' : d.budget / 100}
                  onChange={(e) => {
                    const n = +e.target.value
                    if (n >= 0 && n < 1e10)
                      update({ ...d, budget: e.target.value === '' ? null : Math.round(n * 100) })
                  }}
                />
              </label>
              <div aria-live="polite">
                {balance !== null && (
                  <strong className={balance < 0 ? 'later' : ''}>
                    {balance < 0 ? T('العجز', 'Over budget') : T('المتبقي', 'Remaining')}{' '}
                    {money(Math.abs(balance))}
                  </strong>
                )}
              </div>
            </div>
            <div className="stCosts">
              {(['now', 'later'] as const).map((a) => (
                <div key={a}>
                  <small>{names[a]}</small>
                  <strong>{money(q[a].total)}</strong>
                  <small>
                    {T('منها شحن', 'Incl. shipping')} {money(q[a].shipping)}
                  </small>
                  <button
                    className={'review' + a}
                    disabled={busy || stale || !d.steps.includes(a)}
                    onClick={() => {
                      preview(a)
                      say('')
                    }}
                  >
                    <ShoppingBag />
                    {T('معاينة السلة', 'Review bag')}
                  </button>
                </div>
              ))}
            </div>
          </section>
          <section>
            <div className="stChosen">
              {(() => {
                const v = s.db[d.ids[selected]]
                return (
                  <>
                    <img src={productImage(s, v)} alt="" />
                    <div>
                      <strong>
                        {N(selected + 1)} · {v.name[L]}
                      </strong>
                      <small>
                        {shops[v.s][L]} ·{' '}
                        <bdi dir="ltr">
                          {N(v.w)} × {N(v.d)} {T('سم', 'cm')}
                        </bdi>{' '}
                        · {money(v.price)}
                      </small>
                    </div>
                  </>
                )
              })()}
            </div>
            {d.steps[selected] === 'owned' && (
              <div className="delSource">
                {linked
                  ? T('من الطلب ', 'From order ') +
                    '#' +
                    linked.order +
                    ' · ' +
                    T('وحدة ', 'Unit ') +
                    N(linked.unit)
                  : T('ملكية يدوية', 'Manual ownership')}
                {linked && <button onClick={() => track(true)}>{T('تعديل الربط', 'Edit link')}</button>}
              </div>
            )}
            {d.steps[selected] !== 'owned' && (
              <button
                className="shipLock"
                disabled={busy}
                aria-pressed={!!d.fixed?.[selected]}
                onClick={() => {
                  const fixed = d.ids.map((_, i) => (i === selected ? !d.fixed?.[i] : !!d.fixed?.[i]))
                  update({ ...d, fixed: fixed.some(Boolean) ? fixed : undefined })
                }}
              >
                {d.fixed?.[selected] ? <LockKeyhole /> : <LockKeyholeOpen />}
                {d.fixed?.[selected]
                  ? T('إلغاء تثبيت القطعة', 'Unlock piece')
                  : T('تثبيت القطعة في مرحلتها', 'Keep piece in this stage')}{' '}
                {N(selected + 1)}
              </button>
            )}
            <div className="stPicker">
              {phases.map((a) => (
                <button
                  key={a}
                  className={a}
                  disabled={busy || !!linked || !!d.fixed?.[selected]}
                  aria-pressed={d.steps[selected] === a}
                  onClick={() => {
                    if (d.steps[selected] !== a)
                      update({ ...d, steps: d.steps.map((t, j) => (j === selected ? a : t)) })
                  }}
                >
                  {d.steps[selected] === a && <Check />}
                  {names[a]}
                </button>
              ))}
            </div>
            <div className="stRows">
              {[...new Set(d.ids)].map((id) => {
                const v = s.db[id],
                  group = numbers.filter((i) => d.ids[i] === id)
                return (
                  <div className="stRow" key={id}>
                    <img src={productImage(s, v)} alt="" />
                    <div>
                      <b>
                        {v.name[L]} × {N(group.length)}
                      </b>
                      <small>
                        {N(v.w)} × {N(v.d)} {T('سم', 'cm')} · {money(v.price)}
                      </small>
                      {group.some((i) => d.links?.[i]) && (
                        <small className="delGood">
                          {T('من الطلبات', 'From orders')} ·{' '}
                          {group
                            .filter((i) => d.links?.[i])
                            .map((i) => N(i + 1))
                            .join(' · ')}
                        </small>
                      )}
                      {q.once.unavailable.includes(id) && (
                        <small className="later">
                          {published(s, v)
                            ? T('المتاح حاليًا ', 'Current stock ') + N(v.stock)
                            : T('غير متاح', 'Unavailable')}
                        </small>
                      )}
                    </div>
                    <div>
                      {group.map((i) => (
                        <button
                          key={i}
                          className={d.steps[i] + (d.fixed?.[i] ? ' isFixed' : '')}
                          aria-pressed={selected === i}
                          aria-label={N(i + 1) + ' ' + v.name[L] + ' · ' + names[d.steps[i]]}
                          onClick={() => choose(i)}
                        >
                          {N(i + 1)}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
            {q.makers.length > 0 && (
              <button className="shipLaunch" disabled={busy || stale} onClick={() => compareShipping(true)}>
                <Truck />
                {T('تجميع الشحنات', 'Combine shipments')}
                <span>
                  {T('شحن مكرّر', 'Repeat fees')} · {money(q.extra)}
                </span>
              </button>
            )}
            <div className="stFees">
              <div className="stFull">
                {T('المرحلتان', 'Both stages')} {money(q.now.total + q.later.total)} ·{' '}
                {T('دفعة واحدة', 'Together')} {money(q.once.total)}
              </div>
              <strong>
                {T('الشحن الإضافي', 'Extra shipping')} +{money(q.extra)}
              </strong>
              <table>
                <thead>
                  <tr>
                    {[
                      T('الصانع', 'Maker'),
                      T('الآن', 'Now'),
                      names.later,
                      T('دفعة واحدة', 'Together'),
                      T('الفرق', 'Extra'),
                    ].map((a) => (
                      <th key={a}>{a}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {q.makers.map((m) => (
                    <tr key={m.id}>
                      <td>{shops[m.id][L]}</td>
                      {[m.now, m.later, m.once, m.extra].map((f, i) => (
                        <td key={i}>{N(f / 100)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <small>
                {T(
                  'بالريال قبل قسائم السلة. الأسعار والمخزون تقديرية ولا تُحجز.',
                  'SAR before bag coupons. Current estimates only. No stock reserved.',
                )}
              </small>
            </div>
          </section>
        </div>
      )}
      {phase && (
        <BagDelta
          {...{ s, d, index, phase, T, N, money, refresh }}
          close={() => preview(null)}
          expire={() => expire(true)}
        />
      )}
    </dialog>
  )
}
