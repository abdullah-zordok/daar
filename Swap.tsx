import React, { useState } from 'react'
import { Check, TriangleAlert, ArrowLeftRight } from 'lucide-react'
import { box, replacements, estimate, shops, type Item, type State, type Plan } from './domain'
import { OpeningLayer } from './Openings'
import { obstructions } from './domain'
import { productImage } from './productImage'
type Props = {
  state: State
  plan: Plan
  idx: number
  apply: (plan: Plan) => void
  close: () => void
  money: (n: number) => React.ReactNode
  size: (v: Item) => React.ReactNode
}
export function Swap({ state: s, plan, idx, apply, close, money, size }: Props) {
  const T = (ar: string, en: string) => (s.en ? en : ar),
    L = +s.en,
    N = (n: number) => n.toLocaleString(T('ar-SA', 'en-US'))
  const [choice, set] = useState(-1)
  const options = replacements(s, plan, idx)
  const result = options.find((o) => o.v.id === choice) ?? options[0]
  if (!result)
    return (
      <p>
        {T('لا يوجد بديل منشور لهذه القطعة حاليًا.', 'No published alternatives for this piece yet.')}
      </p>
    )
  const current = s.db[plan.items[idx].id],
    before = estimate(s, plan),
    { v, after, inside, conflict, available, affordable, allowed, next } = result
  const issue = [
    !inside && T('يتجاوز حدود الغرفة', 'Outside room'),
    result.blocked && T('يعوق فتح الباب', 'Blocks the door swing'),
    conflict && T('يتداخل مع قطعة أخرى', 'Overlaps another piece'),
    !available && T('الكمية غير متاحة', 'Not enough stock'),
    !affordable && T('يتجاوز الميزانية', 'Over budget'),
  ]
    .filter(Boolean)
    .join(' · ')
  function piece(item: Item, label: string) {
    return (
      <div className="swPiece">
        <img src={s.photos[item.id] || productImage(s, item)} alt={item.name[L]} />
        <div>
          <small>
            {label} · {shops[item.s][L]}
          </small>
          <h3>{item.name[L]}</h3>
          <small>{size(item)}</small>
          {money(item.price)}
        </div>
      </div>
    )
  }
  function marker(q: Plan['items'][number], style: string, i: number) {
    const b = box(q, s.db)
    return (
      <rect
        key={i}
        x={q.x}
        y={q.z}
        width={b.w}
        height={b.d}
        fill={style === 'old' ? 'none' : style === 'new' ? (allowed ? '#005342' : '#b63820') : '#9baea6'}
        rx={4}
        stroke={style === 'old' ? '#b63820' : '#fff'}
        strokeDasharray={style === 'old' ? '6 4' : undefined}
        strokeWidth={3}
      />
    )
  }
  return (
    <div className="swap">
      <select
        aria-label={T('اختر البديل', 'Choose alternative')}
        value={v.id}
        onChange={(e) => set(+e.target.value)}
      >
        {options.map((o) => (
          <option key={o.v.id} value={o.v.id}>
            {o.v.name[L]} · {N(o.v.w)} {T('سم', 'cm')} · {N(o.v.price / 100)} {T('ر.س.', 'SAR')}{' '}
            {o.allowed && o.affordable ? '✓' : ''}
          </option>
        ))}
      </select>
      <div className="swPair">
        {piece(current, T('الحالي', 'Current'))}
        <ArrowLeftRight />
        {piece(v, T('البديل', 'Alternative'))}
      </div>
      <div className="swBody" aria-live="polite">
        <div className="swPreview">
          <svg
            viewBox={[-10, -10, plan.w + 20, plan.d + 20].join(' ')}
            role="img"
            aria-label={T('معاينة موضع البديل', 'Alternative footprint')}
          >
            <rect width={plan.w} height={plan.d} fill="#e5ebe8" stroke="#607268" strokeWidth={2} />
            {next.items.map((q, i) => (i === idx ? null : marker(q, 'base', i)))}
            {marker(next.items[idx], 'new', -1)}
            {marker(plan.items[idx], 'old', -2)}
            <OpeningLayer plan={next} db={s.db} />
          </svg>
          <small>{T('الخط المتقطّع للمقاس السابق', 'Dashes mark the previous footprint')}</small>
        </div>
        <div className="swFigures">
          <table>
            <thead>
              <tr>
                <th>{T('المخطط', 'Plan')}</th>
                <th>{T('قبل', 'Before')}</th>
                <th>{T('بعد', 'After')}</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['قيمة القطع', 'Furniture', 'cost'],
                  ['الشحنات', 'Shipments', 'shipments'],
                  ['الشحن', 'Shipping', 'shipping'],
                  ['مع التوصيل', 'Delivered', 'total'],
                ] as const
              ).map(([ar, en, k]) => (
                <tr key={k}>
                  <th>{T(ar, en)}</th>
                  <td>{k === 'shipments' ? N(before[k]) : money(before[k])}</td>
                  <td>{k === 'shipments' ? N(after[k]) : money(after[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <small>{T('تقدير لطلب مستقل قبل القسائم.', 'Separate order estimate, before coupons.')}</small>
          {plan.budget !== undefined && (
            <small>
              {T('ميزانية القطع', 'Furniture budget')} {money(plan.budget)}
            </small>
          )}
        </div>
      </div>
      <div className={issue ? 'swStatus warning' : 'swStatus'}>
        {issue ? <TriangleAlert /> : <Check />}
        {issue ||
          (obstructions(next, s.db).length
            ? T(
                'البديل مناسب، توجد قطعة أخرى تعوق الباب',
                'Replacement fits, another piece blocks the door',
              )
            : obstructions(plan, s.db).length
              ? T('البديل يحرّر مسار الباب', 'Replacement clears door swing')
              : T('يناسب المساحة دون تداخل', 'Fits without overlap'))}
        {before.total !== after.total && (
          <strong>
            {before.total > after.total ? T('توفير', 'Save') : T('زيادة', 'Extra')}{' '}
            {money(Math.abs(before.total - after.total))}
          </strong>
        )}
      </div>
      <div className="swActions">
        <button onClick={close}>{T('إلغاء', 'Cancel')}</button>
        <button className="primary" disabled={!allowed} onClick={() => apply(next)}>
          {affordable
            ? T('استبدال القطعة', 'Apply swap')
            : T('استبدال رغم التجاوز', 'Apply over budget')}
        </button>
      </div>
    </div>
  )
}
