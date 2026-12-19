import { useState, useRef, useEffect } from 'react'
import { ShoppingBag, X, Check } from 'lucide-react'
import { shops, key, type State } from './domain'
import type { Props } from './Furnish'
import { addPhase, reviewPhase, estimate, type Schedule } from './stages'
import { productImage } from './productImage'
import { deliveries, validLinks } from './receipts'
import { updateBag } from './store'
import './bagDelta.css'
type Input = Pick<Props, 's' | 'T' | 'N' | 'money'> & {
  phase: 'now' | 'later'
  d: Schedule
  index: number
  close: () => void
  refresh: () => void
  expire: () => void
}
export function BagDelta({ phase, d, index, s, T, N, money, close, refresh, expire }: Input) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, wait] = useState(false),
    [alt, simulate] = useState(false)
  const [status, report] = useState<'review' | 'added' | 'changed' | 'expired' | 'failed'>('review')
  const [r, replace] = useState(() => reviewPhase(s, d, phase))
  const q = estimate(s, d),
    view = alt ? r.alternative : r.actual,
    L = +s.en
  const units = deliveries(s, index)
  const added = status === 'added'
  const title = T('مراجعة السلة', 'Review bag')
  const extra = s.db.filter((v) => s.cart[key(v)] && !r.ids.includes(v.id))
  const blocked = busy || alt || !r.allowed || added || status === 'changed' || status === 'expired'
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  async function confirm() {
    if (blocked) return
    wait(true)
    try {
      const { latest, applied } = await updateBag(
        (current) => validLinks(d, deliveries(current, index)) && addPhase(current, d, phase, r.token),
      )
      if (applied) {
        s.cart = latest.cart
        report('added')
        refresh()
      } else {
        const unchanged = (x: State) =>
          JSON.stringify([x.db, x.stores, x.hidden, x.reviews, x.orders, x.designs])
        if (unchanged(latest) === unchanged(s)) {
          s.cart = latest.cart
          s.coupon = latest.coupon
          replace(reviewPhase(s, d, phase))
          report('changed')
          refresh()
        } else {
          report('expired')
          expire()
        }
      }
    } catch {
      report('failed')
    } finally {
      wait(false)
      dialog.current?.scrollTo(0, 0)
    }
  }
  const flag = (yes: boolean) => (yes ? T('مفعّلة', 'On') : T('متوقفة', 'Off'))
  const messages = {
    review: !r.count ? T('كل الكميات موجودة في السلة.', 'All quantities are in the bag.') : '',
    added: T('أُضيف الناقص فقط. لم يُنفّذ طلب.', 'Missing pieces added. No order placed.'),
    changed: T(
      'تغيّرت السلة أو القسائم في تبويب آخر. لم نضف شيئًا. راجع المبالغ المحدّثة.',
      'Bag or coupons changed in another tab. Nothing added. Review the updated amounts.',
    ),
    expired: T(
      'تغيّرت المنتجات أو الخطة. لم نضف شيئًا. أعد تحميل الصفحة.',
      'Items or plan changed. Nothing added. Reload this page.',
    ),
    failed: T('تعذّر حفظ السلة. حاول مجددًا.', 'Could not save the bag. Try again.'),
  }
  return (
    <dialog
      ref={dialog}
      className="stReview delta"
      aria-label={title}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="deltaHead">
        <ShoppingBag />
        <h2>{title}</h2>
        <button className="deltaClose" aria-label={T('إغلاق', 'Close')} disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      <p className={'deltaMsg ' + status} aria-live="polite">
        {messages[status]}
        {status === 'changed' && (
          <button className="ack" disabled={alt} onClick={() => report('review')}>
            {T('راجعت التغييرات', 'Reviewed changes')}
          </button>
        )}
      </p>
      <div className="deltaBody">
        <div>
          <div className="deltaBill">
            <small>
              {added
                ? T('الزيادة المؤكدة', 'Added to total')
                : alt
                  ? T('زيادة افتراضية', 'Simulated increase')
                  : T('الزيادة في إجمالي السلة', 'Increase in bag total')}
            </small>
            <strong className="deltaIncrease">
              {view.increase > 0 ? '+' : ''}
              {money(view.increase)}
            </strong>
            <div>
              <span>
                {T('قبل الإضافة', 'Before')}
                <b>{money(view.before)}</b>
              </span>
              <span>
                {T('بعد الإضافة', 'After')}
                <b className="deltaTotal">{money(view.total)}</b>
              </span>
            </div>
          </div>
          {!added && (
            <div className="deltaToggle">
              {[false, true].map((sim) => (
                <button
                  key={String(sim)}
                  className={sim ? 'simulate' : 'actual'}
                  disabled={busy}
                  aria-pressed={alt === sim}
                  onClick={() => simulate(sim)}
                >
                  {alt === sim && <Check />}
                  {sim ? (
                    s.coupon ? (
                      T('جرّب دون قسائم', 'Try without coupons')
                    ) : (
                      T('جرّب القسائم', 'Try coupons')
                    )
                  ) : (
                    <>
                      {T('قسائم السلة', 'Bag coupons')} · {flag(s.coupon)}
                    </>
                  )}
                </button>
              ))}
            </div>
          )}
          {alt && (
            <small className="simNotice">
              {view.total === r.actual.total && T('لا يختلف الإجمالي. ', 'No change to the total. ')}
              {T(
                'تجربة فقط. ارجع إلى قسائم السلة للتأكيد.',
                'Preview only. Return to bag coupons to confirm.',
              )}
            </small>
          )}
          <table>
            <thead>
              <tr>
                {[
                  T('الصانع', 'Maker'),
                  T('قطع', 'Goods'),
                  T('شحن', 'Delivery'),
                  T('فرق الخصم', 'Discount'),
                  T('الزيادة', 'Increase'),
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.makers.map((m) => (
                <tr key={m.maker}>
                  <th>{shops[m.maker][L]}</th>
                  {[m.goods, m.shipping, -m.discount, m.increase].map((n, i) => (
                    <td key={i}>
                      <bdi dir="ltr">
                        {n < 0 ? '−' : ''}
                        {N(Math.abs(n) / 100)}
                      </bdi>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <small>
            {T(
              'الفروقات بالريال. يُقرّب الخصم لكل صانع على كامل مشترياته.',
              'Changes in SAR. Discounts round on each maker’s full subtotal.',
            )}
          </small>
          {view.makers
            .filter((m) => m.shared)
            .map((m) => (
              <small key={m.maker} className="shared">
                {shops[m.maker][L]} ·{' '}
                {T('الشحن محسوب في السلة الحالية', 'Shipping already included in your bag')}
              </small>
            ))}
        </div>
        <div className="deltaStage">
          <div className="deltaEstimate">
            <b>
              {phase === 'now' ? T('أشتري الآن', 'Buy now') : T('لاحقًا', 'Later')} ·{' '}
              {T('قبل القسائم', 'Before coupons')}
            </b>
            <strong>{money(q[phase].total)}</strong>
            {phase === 'now' && d.budget !== null && (
              <small>
                {T('ميزانية المرحلة', 'Stage budget')} {money(d.budget)} ·{' '}
                {q.balance! < 0 ? T('عجز', 'Short') : T('متبقٍ', 'Left')} {money(Math.abs(q.balance!))}
              </small>
            )}
          </div>
          {r.rows.map(({ v, bag, missing, blocked }) => (
            <div key={v.id} className="stReviewItem">
              <img src={productImage(s, v)} alt="" />
              <b>
                {v.name[L]} ·{' '}
                <bdi dir="ltr">
                  {N(v.w)} × {N(v.d)}
                </bdi>{' '}
                {T('سم', 'cm')}
              </b>
              <small>
                {T('المطلوب', 'Needed')} {N(v.qty)} · {T('بالسلة', 'In bag')} {N(added ? bag + missing : bag)}{' '}
                · {added ? T('أُضيف', 'Added') : T('ينقص', 'Missing')} {N(missing)}
              </small>
              {blocked && (
                <small className="later">{T('غير متاح بهذه الكمية', 'Unavailable at this quantity')}</small>
              )}
              {!added && missing > 0 && units.some((u) => u.status === 'transit' && u.v.id === v.id) && (
                <small className="delAlert">
                  {T(
                    'طلب مماثل في الطريق. تحقّق قبل الإضافة.',
                    'Matching order in transit. Check before adding.',
                  )}
                </small>
              )}
            </div>
          ))}
          {!!extra.length && (
            <details className="deltaKept">
              <summary>
                {T('خارج المرحلة · بلا تغيير', 'Outside stage · unchanged')} ({N(extra.length)})
              </summary>
              {extra.map((v) => (
                <small key={v.id}>
                  {v.name[L]} · {N(v.w)} × {N(v.d)} · {N(s.cart[key(v)])}
                </small>
              ))}
            </details>
          )}
          <small>
            {T(
              'إذا تكرّر المقاس في المرحلتين، أكمل الأولى قبل الثانية.',
              'For sizes shared across stages, finish the first before adding the second.',
            )}
          </small>
        </div>
      </div>
      {!!view.blocked.length && (
        <p role="alert" className="deltaProblem">
          {T('راجع توفر هذه الأصناف قبل الإضافة', 'Check availability before adding')} ·{' '}
          {view.blocked.map((v) => v.name[L] + ' ' + N(v.w)).join(' · ')}
        </p>
      )}
      <div className="deltaActions">
        <span>
          {alt ? (
            T('المعاينة فقط', 'Preview only')
          ) : (
            <>
              {T('الإجمالي', 'Total')} · {money(view.total)}
            </>
          )}
        </span>
        <button className="primary stAdd" disabled={blocked} onClick={confirm}>
          {added ? T('تمت الإضافة', 'Added') : T('أضف الناقص', 'Add missing') + ' (' + N(r.count) + ')'}
        </button>
      </div>
    </dialog>
  )
}
