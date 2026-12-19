import { useRef, useEffect, useState } from 'react'
import { X, PackageCheck, Truck, Undo2 } from 'lucide-react'
import type { Props } from './Furnish'
import { shops } from './domain'
import { productImage } from './productImage'
import { estimate, type Schedule } from './stages'
import { assign, type Unit } from './receipts'
import './delivery.css'

type Input = Pick<Props, 's' | 'T' | 'N' | 'money'> & {
  units: Unit[]
  d: Schedule
  apply: (next: Schedule) => void
  close: () => void
}
export function DeliveryReview({ s, T, N, money, d, units, apply, close }: Input) {
  const el = useRef<HTMLDialogElement>(null)
  const [draft, set] = useState(d),
    [filter, only] = useState(false)
  const L = +s.en,
    title = T('متابعة المشتريات', 'Track purchases')
  useEffect(() => {
    const dialog = el.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const rows = units.filter((u) => d.ids.includes(u.v.id))
  const linked = (u: Unit) => draft.links?.findIndex((l) => l?.key === u.key) ?? -1
  const options = (u: Unit) =>
    draft.ids
      .map((id, i) => ({ id, i }))
      .filter(({ id, i }) => id === u.v.id && (draft.steps[i] !== 'owned' || linked(u) === i))
  const available = rows.filter((u) => u.eligible && linked(u) < 0 && options(u).length)
  const shown = filter ? available : rows
  const linkedCount = draft.links?.filter(Boolean).length ?? 0
  const manual = draft.steps.filter((a) => a === 'owned').length - linkedCount
  const before = estimate(s, d),
    after = estimate(s, draft)
  const total = (q: typeof before) => q.now.total + q.later.total
  const changed = d.ids.filter((_, i) => d.links?.[i]?.key !== draft.links?.[i]?.key).length
  return (
    <dialog
      className="delivery"
      ref={el}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        close()
      }}
      aria-label={title}
    >
      <div className="delTop">
        <div>
          <small>{T('خطة التأثيث', 'Furnishing plan')}</small>
          <h2>{title}</h2>
        </div>
        <button aria-label={T('إغلاق', 'Close')} onClick={close}>
          <X />
        </button>
      </div>
      <div className="delBody">
        <aside className="delStats">
          <h3>
            <PackageCheck />
            {T('المِلك بعد الربط', 'Ownership preview')}
          </h3>
          <div className="delLine">
            <span>{T('يدوي', 'Manual')}</span>
            <b>{N(manual)}</b>
          </div>
          <div className="delLine">
            <span>{T('من الطلبات', 'From orders')}</span>
            <b>{N(linkedCount)}</b>
          </div>
          <progress aria-label={T('المملوك', 'Owned')} value={manual + linkedCount} max={d.ids.length || 1} />
          <div className="delLine">
            <span>{T('القطع المتبقية', 'Still needed')}</span>
            <b>{N(d.ids.length - manual - linkedCount)}</b>
          </div>
          <div className="delImpact" aria-live="polite">
            <small>{T('تكلفة المرحلتين مع الشحن', 'Both stages with shipping')}</small>
            <strong>{money(total(after))}</strong>{' '}
            {total(after) !== total(before) && <s>{money(total(before))}</s>}
          </div>
          <p>
            {T(
              'اختر رقم القطعة المطابقة. طبّق المعاينة ثم احفظ الخطة. تبقى الطلبات والسلة كما هي.',
              'Choose a matching piece number. Apply, then save your plan. Orders and bag stay unchanged.',
            )}
          </p>
        </aside>
        <section className="delList">
          <div className="delFilters">
            <button aria-pressed={!filter} onClick={() => only(false)}>
              {T('كل الوحدات', 'All units')} · {N(rows.length)}
            </button>
            <button aria-pressed={filter} onClick={() => only(true)}>
              {T('متاحة للربط', 'Ready to link')} · {N(available.length)}
            </button>
          </div>
          {!shown.length && <p>{T('لا توجد وحدات مطابقة هنا.', 'No matching units here.')}</p>}
          {shown.map((u) => {
            const i = linked(u),
              opts = options(u)
            const label =
              u.status === 'returned'
                ? T('مُرجع', 'Returned')
                : u.status === 'held'
                  ? T('إرجاع قيد المعالجة', 'Return in progress')
                  : u.status === 'transit'
                    ? T('لم يُستلم', 'Not delivered')
                    : u.other
                      ? T('مرتبط بـ ', 'Linked to ') + u.other
                      : i >= 0
                        ? T('مرتبط', 'Linked')
                        : T('مُستلَم', 'Delivered')
            return (
              <div key={u.key} className={'delUnit ' + (i >= 0 ? 'isLinked' : '')} data-key={u.key}>
                <img src={productImage(s, s.db[u.v.id])} alt="" />
                <div>
                  <small>
                    {shops[u.maker][L]} · <bdi dir="ltr">#{u.order}</bdi> · {T('وحدة', 'Unit')} {N(u.unit)}
                  </small>
                  <b>{u.v.name[L]}</b>{' '}
                  <small>
                    <bdi dir="ltr">
                      {N(u.v.w)} × {N(u.v.d)} {T('سم', 'cm')}
                    </bdi>
                  </small>
                </div>
                <div>
                  <span className={u.eligible ? 'delGood' : 'delMuted'}>
                    {u.status === 'transit' && <Truck />}
                    {label}
                  </span>
                  {u.eligible &&
                    (opts.length ? (
                      <select
                        aria-label={u.v.name[L] + ' ' + u.key}
                        value={i}
                        onChange={(e) => {
                          const next = assign(draft, units, u.key, +e.target.value)
                          if (next) {
                            set(next)
                            only(false)
                          }
                        }}
                      >
                        <option value={-1}>
                          {i >= 0 ? T('فك الربط', 'Unlink') : T('اختر قطعة', 'Choose piece')}
                        </option>
                        {opts.map(({ i: k }) => (
                          <option key={k} value={k}>
                            {T('قطعة', 'Piece')} {N(k + 1)} ·{' '}
                            {draft.steps[k] === 'now'
                              ? T('الآن', 'Now')
                              : draft.steps[k] === 'later'
                                ? T('لاحقًا', 'Later')
                                : T('مملوكة', 'Owned')}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <small>{T('لا توجد قطعة شاغرة', 'No free match')}</small>
                    ))}
                </div>
              </div>
            )
          })}
          {rows.some((u) => u.status === 'held' || u.status === 'returned') && (
            <p className="delNote">
              {T(
                'تُستبعد الوحدات المختارة للإرجاع. في الطلبات القديمة بلا أرقام تُستبعد آخر الوحدات أولًا.',
                'Selected returns are excluded. Older returns without unit numbers exclude the last copies first.',
              )}
            </p>
          )}
        </section>
      </div>
      <div className="delActions">
        <button className="delReset" disabled={!changed} onClick={() => set(d)}>
          <Undo2 />
          {T('إعادة ضبط', 'Reset')}
        </button>
        <button
          className="primary delApply"
          disabled={!changed}
          onClick={() => {
            apply(draft)
            close()
          }}
        >
          {T('تطبيق على الخطة', 'Apply to plan')} ({N(changed)})
        </button>
      </div>
    </dialog>
  )
}
