import { useEffect, useRef, useState } from 'react'
import { Truck, X, ArrowRight, ArrowLeft, Check } from 'lucide-react'
import { shops } from './domain'
import type { Props } from './Furnish'
import type { Schedule } from './stages'
import { currentSnapshot } from './store'
import { confirmShipment, marketKey, recommended, shipmentOptions, type Destination } from './shipping'
import { productImage } from './productImage'
import './shipping.css'

type Input = Pick<Props, 's' | 'money' | 'T' | 'N'> & {
  d: Schedule
  close: () => void
  apply: (next: Schedule) => void
  expired: () => void
}
export function ShippingReview({ s, T, N, money, d, close, apply, expired }: Input) {
  const el = useRef<HTMLDialogElement>(null)
  const makers = [
    ...new Set(d.ids.filter((_, i) => d.steps[i] !== 'owned' && !d.links?.[i]).map((id) => s.db[id].s)),
  ]
  const start =
    makers.find((m) => !shipmentOptions(s, d, m, recommended(s, d, m)).reason) ??
    makers.find((m) => shipmentOptions(s, d, m, 'now').reason !== 'single') ??
    makers[0]
  const [maker, choose] = useState(start)
  const [to, move] = useState<Destination>(() => recommended(s, d, start))
  const [key] = useState(() => marketKey(s, d))
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  const L = +s.en
  const q = shipmentOptions(s, d, maker, to)
  const { before: a, after: b, reason } = q
  const other = to === 'now' ? 'later' : 'now'
  const alternate = shipmentOptions(s, d, maker, other)
  const labels = { now: T('تجميع الآن', 'Combine now'), later: T('تجميع لاحقًا', 'Combine later') }
  const title = T('تجميع الشحنات', 'Combine shipments')
  const nums = (items: number[]) => items.map((i) => N(i + 1)).join(' · ')
  const blocked = {
    single: T('لا توجد شحنتان لهذا الصانع.', 'This maker has no split shipment.'),
    none: T('لا توجد رسوم شحن يمكن توفيرها.', 'No shipping fee to save.'),
    transit:
      T('طلب بنفس المقاس لم يصل بعد. راجع القطع ', 'Matching order in transit. Check pieces ') +
      nums(q.transit),
    fixed: T('يتطلب التجميع نقل قطع مثبّتة · ', 'Combining would move fixed pieces · ') + nums(q.fixed),
    stock:
      T('الكمية المجمّعة غير متاحة للقطع · ', 'Insufficient combined stock for pieces · ') + nums(q.shortage),
    budget: T('ميزانية الآن لا تكفي. الحد المطلوب ', 'Now budget too low. Minimum needed '),
  }
  useEffect(() => {
    const node = el.current!
    node.showModal()
    return () => node.close()
  }, [])
  async function confirm() {
    if (busy || reason) return
    wait(true)
    try {
      const snapshot = await currentSnapshot()
      const next = snapshot && confirmShipment(snapshot, d, maker, to, key)
      if (!next) {
        expired()
        fail(
          T(
            'تغيّرت البيانات. أعد تحميل الصفحة لمراجعة الأسعار والمخزون قبل التطبيق.',
            'Data changed. Reload to review prices and availability before applying.',
          ),
        )
        return
      }
      apply(next)
    } catch {
      fail(
        T('تعذّر التحقق من البيانات. أغلق المعاينة وحاول ثانية.', 'Could not verify data. Close and retry.'),
      )
    } finally {
      wait(false)
    }
  }
  const amount = (n: number | null) =>
    n === null ? (
      '—'
    ) : n < 0 ? (
      <span className="shipLoss">
        {T('عجز', 'Short')} {money(-n)}
      </span>
    ) : (
      money(n)
    )
  const rows: [string, number | null, number | null][] = [
    [T('الآن', 'Now'), a.now.total, b.now.total],
    [T('لاحقًا', 'Later'), a.later.total, b.later.total],
    [
      T('الشحن ضمن المجموع', 'Shipping included'),
      a.now.shipping + a.later.shipping,
      b.now.shipping + b.later.shipping,
    ],
    [T('مجموع المرحلتين', 'Both stages'), a.now.total + a.later.total, b.now.total + b.later.total],
    [T('المتبقي الآن', 'Budget left now'), a.balance, b.balance],
  ]
  const name = { now: T('الآن', 'Now'), later: T('لاحقًا', 'Later'), owned: '' }
  return (
    <dialog
      ref={el}
      className="shipReview"
      aria-label={title}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="shipHead">
        <Truck />
        <h2>{title}</h2>
        <button className="shipClose" aria-label={T('إغلاق', 'Close')} disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      <div className="shipBody">
        <div>
          <label className="shipShop">
            {T('الصانع', 'Maker')}
            <select
              value={maker}
              disabled={busy}
              onChange={(e) => {
                choose(+e.target.value)
                move(recommended(s, d, +e.target.value))
              }}
            >
              {makers.map((m) => (
                <option key={m} value={m}>
                  {shops[m][L]}
                </option>
              ))}
            </select>
          </label>
          <div className="shipChoice">
            {(['now', 'later'] as const).map((dest) => (
              <button
                key={dest}
                className={'ship-' + dest}
                aria-pressed={to === dest}
                disabled={busy}
                onClick={() => move(dest)}
              >
                {to === dest && <Check />}
                {labels[dest]}
              </button>
            ))}
          </div>
          <div className="shipPieces">
            {q.group.map((i) => {
              const v = s.db[d.ids[i]],
                moving = q.moving.includes(i) && reason !== 'single'
              return (
                <div key={i} className={moving ? 'moving' : ''} data-piece={i + 1}>
                  <img src={productImage(s, v)} alt="" />
                  <div>
                    <b>
                      {N(i + 1)} · {v.name[L]}
                    </b>
                    <small>
                      <bdi dir="ltr">
                        {N(v.w)} × {N(v.d)} {T('سم', 'cm')}
                      </bdi>{' '}
                      · {money(v.price)}
                    </small>
                  </div>
                  <span>
                    {d.fixed?.[i] ? (
                      T('مثبّت', 'Fixed')
                    ) : q.transit.includes(i) ? (
                      T('في الطريق', 'In transit')
                    ) : (
                      <>
                        {name[d.steps[i]]}
                        {moving && (
                          <>
                            {s.en ? <ArrowRight /> : <ArrowLeft />}
                            {name[to]}
                          </>
                        )}
                      </>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
        <div aria-live="polite">
          <div className="shipSaving">
            <div>
              <small>
                {reason
                  ? T('فرق الشحن التقديري', 'Estimated fee difference')
                  : T('الوفر الفعلي من الشحن', 'Actual shipping saving')}
              </small>
              <strong>{money(q.saving)}</strong>
            </div>
            <div>
              <small>
                {to === 'later'
                  ? T('دفع مؤجّل', 'Payment deferred')
                  : T('الزيادة في دفعة الآن', 'Extra due now')}
              </small>
              <strong>{money(to === 'later' ? q.deferred : b.now.total - a.now.total)}</strong>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>{T('التكلفة', 'Cost')}</th>
                <th>{T('قبل', 'Before')}</th>
                <th>{T('بعد', 'After')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, x, y]) => (
                <tr key={label}>
                  <th>{label}</th>
                  <td>{amount(x)}</td>
                  <td>{amount(y)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <small>
            {T(
              'تغيير موعد الدفع لا يخفض سعر القطع. التقدير قبل القسائم.',
              'Timing does not reduce item prices. Estimates exclude coupons.',
            )}
          </small>
        </div>
      </div>
      {(error || reason) && (
        <div className="shipBlock" role="alert">
          {error ||
            (reason && (
              <>
                <span>
                  {blocked[reason]}
                  {reason === 'budget' && money(b.now.total)}
                </span>
                {!alternate.reason && <button onClick={() => move(other)}>{labels[other]}</button>}
              </>
            ))}
        </div>
      )}
      <div className="shipActions">
        <span>
          {T('المسودة فقط. السلة والطلبات دون تغيير.', 'Draft only. Bag and orders stay unchanged.')}
        </span>
        <button className="primary shipApply" disabled={busy || !!reason || !!error} onClick={confirm}>
          {T('تأكيد النقل', 'Confirm move')}
        </button>
      </div>
    </dialog>
  )
}
