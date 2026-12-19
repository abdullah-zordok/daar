import { useState, useRef, type ReactNode } from 'react'
import { Undo2, Check, PackageCheck, ClipboardCheck, X } from 'lucide-react'
import { returnImpact } from './returnImpact'
import './unitReturn.css'
import { shops } from './domain'
import type { Shipment, Item, State } from './domain'
import {
  balance,
  claimValue,
  decide,
  estimate,
  reasons,
  receive,
  requestReturn,
  retained,
  reviewLegacy,
  type Claim,
} from './returns'

type Props = {
  p: Shipment
  order: number
  role: string
  s: State
  seller: number
  commit: (msg?: string) => void
  money: (n: number) => ReactNode
  photo: (v: Item) => ReactNode
  T: (ar: string, en: string) => string
  N: (v: number) => string
}
export function Returns({ p, order, role, s, seller, commit, money, photo, T, N }: Props) {
  const L = +s.en
  const [open, show] = useState(false),
    [chosen, choose] = useState(-1),
    [qty, count] = useState(1),
    [reason, why] = useState(-1)
  const anchor = useRef<HTMLDivElement>(null)
  const available = p.lines.filter((v) => balance(p, v.id).available > 0)
  const line = available.find((v) => v.id === chosen) ?? available[0]
  const [picked, selectUnits] = useState<number[] | null>(null)
  const { units, targets } =
    line && open
      ? returnImpact(s, order, p, line.id, [])
      : { units: [] as number[], targets: new Map<number, { name: string; piece: number }>() }
  const selected = picked ?? (targets.size && qty < units.length ? [] : units.slice(-qty))
  const effects = line && open ? returnImpact(s, order, p, line.id, selected).designs : []
  const ready = selected.length === qty && selected.every((n) => units.includes(n))
  const gap =
    ready && effects.reduce((n, f) => n + f.pieces.length, 0) === qty
      ? effects.reduce((n, f) => n + f.extra, 0) - estimate(p, line.id, qty)!
      : null
  function reset() {
    selectUnits(null)
    choose(-1)
    count(1)
    why(-1)
  }
  const records = p.returns ?? []
  const left = retained(p)
  const dimensions = (v: Item) => (
    <bdi>
      {N(v.w)} × {N(v.d)} {T('سم', 'cm')}
    </bdi>
  )
  function finish(msg: string) {
    show(false)
    reset()
    commit(msg)
    requestAnimationFrame(() => anchor.current?.focus())
  }
  const review = (r?: Claim) => (
    <Review
      key={r ? records.indexOf(r) : -1}
      T={T}
      submit={(approved, note) => {
        if (!(r ? decide(p, r, approved, note) : reviewLegacy(p, approved, note))) return
        const label = approved ? T('قُبل الإرجاع', 'Return approved') : T('رُفض الإرجاع', 'Return declined')
        s.log.unshift(
          '#' +
            order +
            '-' +
            (p.s + 1) +
            ' · ' +
            (r ? p.lines.find((v) => v.id === r.id)!.name[L] + ' × ' + N(r.qty) : reasons[4][L]) +
            ' · ' +
            label +
            ' · ' +
            note,
        )
        finish(label)
      }}
    />
  )
  const reference = (
    <div className="returnRef">
      {shops[p.s][L]} · {T('شحنة', 'Shipment')}{' '}
      <bdi>
        #{order}-{p.s + 1}
      </bdi>
    </div>
  )
  const title = T('طلب إرجاع', 'Request a return')
  const statuses = {
    pending: T('قيد المراجعة', 'Under review'),
    approved: T('بانتظار استلام الصانع', 'Awaiting maker receipt'),
    declined: T('رُفض الإرجاع', 'Return declined'),
    received: T('استلم الصانع المرتجع', 'Return received'),
  }
  if (p.step < 3) return null
  return (
    <div className="returns" ref={anchor} tabIndex={-1} aria-label={T('المرتجعات', 'Returns')} role="group">
      {p.step >= 4 && (
        <div className="returnSlip">
          {T('طلب قديم لكامل الشحنة', 'Legacy whole-shipment return')}
          {p.step === 4 && role === 'admin' && review()}
        </div>
      )}
      {role === 'buyer' &&
        line &&
        (!open ? (
          <button className="startReturn" onClick={() => show(true)}>
            <Undo2 size={18} />
            {title}
          </button>
        ) : (
          <form
            className="returnSlip"
            onSubmit={(e) => {
              e.preventDefault()
              if (ready && requestReturn(p, line.id, qty, reason, selected))
                finish(T('أُرسل الطلب للمراجعة', 'Sent for review'))
            }}
          >
            {reference}
            <div className="returnHead">
              <strong>
                <Undo2 size={19} />
                {title}
              </strong>
              <button
                type="button"
                aria-label={T('إلغاء', 'Cancel')}
                onClick={() => {
                  reset()
                  show(false)
                  requestAnimationFrame(() => anchor.current?.focus())
                }}
              >
                <X size={19} />
              </button>
            </div>
            <div className="returnPick">
              {photo(line)}
              <label>
                {T('القطعة والمقاس بالسم', 'Item and size in cm')}
                <select
                  autoFocus
                  name="item"
                  value={line.id}
                  onChange={(e) => {
                    selectUnits(null)
                    choose(+e.target.value)
                    count(1)
                  }}
                >
                  {available.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name[L]} · {N(v.w)} × {N(v.d)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="returnFields">
              <label>
                {T('الكمية', 'Quantity')}
                <select
                  name="units"
                  value={qty}
                  onChange={(e) => {
                    selectUnits(null)
                    count(+e.target.value)
                  }}
                >
                  {Array.from({ length: balance(p, line.id).available }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {N(i + 1)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {T('سبب الإرجاع', 'Reason for return')}
                <select
                  name="reason"
                  required
                  aria-describedby={reason < 0 ? 'reason-' + order + '-' + p.s : undefined}
                  value={reason < 0 ? '' : reason}
                  onChange={(e) => why(+e.target.value)}
                >
                  <option value="" disabled>
                    {T('اختر السبب', 'Choose a reason')}
                  </option>
                  {reasons.slice(0, 4).map((pair, i) => (
                    <option key={i} value={i}>
                      {pair[L]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {line.qty > 1 && (
              <div className="unitPanel" role="group" aria-label={T('أرقام الوحدات', 'Unit numbers')}>
                <div className="unitTitle">
                  <b>{T('اختر ما ستُرجعه', 'Choose units to return')}</b>
                  <span>
                    {N(selected.length)} / {N(qty)}
                  </span>
                </div>
                <div className="unitOptions">
                  {units.map((n) => {
                    const target = targets.get(n),
                      active = selected.includes(n)
                    return (
                      <button
                        type="button"
                        key={n}
                        data-unit={n}
                        aria-pressed={active}
                        disabled={!active && qty > 1 && selected.length === qty}
                        onClick={() =>
                          selectUnits(
                            active ? selected.filter((x) => x !== n) : qty === 1 ? [n] : [...selected, n],
                          )
                        }
                      >
                        <b>
                          {T('وحدة', 'Unit')} {N(n)} {active && <Check />}
                        </b>
                        <span>
                          {target ? (
                            <>
                              <bdi>{target.name}</bdi> · {T('قطعة', 'Piece')} {N(target.piece)}
                            </>
                          ) : (
                            T('غير مرتبطة', 'Not linked')
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            <div className="unitImpact" aria-live="polite">
              {effects.map((f) => (
                <div key={f.name}>
                  <strong>
                    <bdi>{f.name}</bdi> · {T('لاحقًا', 'Later')} +{money(f.extra)}
                  </strong>
                  <span>
                    {T(
                      'يُعلّق الربط عند الإرسال. يشمل تقدير اليوم شحنًا إضافيًا قدره ',
                      'Link paused on submission. Today’s estimate includes extra shipping of ',
                    )}
                    {money(f.shipping)}
                  </span>
                </div>
              ))}
              {!ready && (
                <span>{T('حدّد العدد المطلوب من الوحدات.', 'Select the requested number of units.')}</span>
              )}
              {ready && s.home?.rooms.map(room => room.slots.some(slot =>
                selected.some(n => slot.receipt === [order,p.s,line.id,n].join('/'))
              ) && <div key={room.id}><bdi>{room.name}</bdi> · {T('سيعود الاحتياج إلى خطة البيت بعد استلام المرتجع.','This room’s need reopens once the return is received.')}</div>)}
              {ready && !effects.length && (
                <span>
                  {T('لن تتغيّر تكلفة التصاميم المحفوظة.', 'Saved design costs will stay the same.')}
                </span>
              )}
            </div>
            <div className="returnSum" aria-live="polite">
              <div>
                {T('قيمة القطع', 'Item value')}
                {money(line.price * qty)}
              </div>
              <div>
                {T('حصة الخصم', 'Discount share')}
                {money(line.price * qty - estimate(p, line.id, qty)!)}
              </div>
              <strong>
                {T('قيمة الإرجاع', 'Return value')}
                {money(estimate(p, line.id, qty)!)}
              </strong>
              <div>
                {T('المتبقي من هذه القطعة', 'Units kept after return')}
                <bdi>{N(balance(p, line.id).available - qty)}</bdi>
              </div>
            </div>
            {gap !== null && (
              <div className="unitGap">
                {gap < 0
                  ? T('فائض بعد التعويض', 'Left after replacement')
                  : T('المطلوب فوق قيمة الإرجاع', 'Extra to replace after refund')}
                <b>{money(Math.abs(gap))}</b>
              </div>
            )}
            <div className="returnHint">
              {T(
                'لا تشمل قيمة الإرجاع شحن الطلب الأصلي. محاكاة بلا تحويل مالي.',
                'Refund excludes original shipping. Demo only, no money moves.',
              )}
            </div>
            {reason < 0 && (
              <small className="reasonHint" id={'reason-' + order + '-' + p.s}>
                {T('اختر سبب الإرجاع لتفعيل الإرسال.', 'Choose a return reason to enable submission.')}
              </small>
            )}
            <button className="primary" disabled={reason < 0 || !ready}>
              {T('إرسال للمراجعة', 'Submit for review')}
            </button>
          </form>
        ))}
      {records
        .slice()
        .reverse()
        .map((r) => {
          const v = p.lines.find((v) => v.id === r.id)!
          const rejected = r.status === 'declined',
            done = r.status === 'received'
          if (role === 'admin' && r.status !== 'pending') return null
          return (
            <div key={records.indexOf(r)} className={'returnSlip ' + r.status}>
              {reference}
              <div className="returnHead">
                <strong>
                  <Undo2 size={18} />
                  {T('إرجاع', 'Return')} <bdi>R{records.indexOf(r) + 1}</bdi>
                </strong>
                <b>{statuses[r.status]}</b>
              </div>
              <div className="returnItem">
                {photo(v)}
                <div>
                  <strong>
                    {v.name[L]} × {N(r.qty)}
                  </strong>
                  <div>{dimensions(v)}</div>
                  {r.units && (
                    <small className="unitReceipt">
                      {T('أرقام الوحدات', 'Unit numbers')} · {r.units.map(N).join('، ')}
                    </small>
                  )}
                </div>
                <strong>{money(claimValue(p, r))}</strong>
              </div>
              <ol className="trail">
                <li>
                  <Check size={18} />
                  <div>
                    <b>{T('طلب المشتري', 'Buyer request')}</b>
                    <div>{reasons[r.reason][L]}</div>
                  </div>
                </li>
                <li className={r.status === 'pending' ? 'waiting' : ''}>
                  <ClipboardCheck size={18} />
                  <div>
                    <b>
                      {rejected
                        ? T('رفض المشرف', 'Declined by admin')
                        : r.note
                          ? T('موافقة المشرف', 'Approved by admin')
                          : T('مراجعة المشرف', 'Admin review')}
                    </b>
                    {r.note && <div dir="auto">{r.note}</div>}
                  </div>
                </li>
                {!rejected && (
                  <li className={done ? '' : 'waiting'}>
                    <PackageCheck size={18} />
                    <div>
                      <b>{T('استلام الصانع وفحص القطع', 'Maker receipt and inspection')}</b>
                      {done && (
                        <div>
                          {T('أُعيد للمخزون', 'Restocked')} {N(r.good!)} · {T('غير صالح', 'Unsellable')}{' '}
                          {N(r.qty - r.good!)}
                        </div>
                      )}
                    </div>
                  </li>
                )}
              </ol>
              {role === 'admin' && review(r)}
              {role === 'seller' && done && (
                <div className="returnHint">
                  {T('المخزون الحالي لهذا المقاس', 'Current stock for this size')} · {N(s.db[v.id].stock)}
                </div>
              )}
              {role === 'seller' && r.status === 'approved' && (
                <Inspection
                  T={T}
                  N={N}
                  qty={r.qty}
                  submit={(good) => {
                    if (receive(p, r, good, s.db, seller))
                      finish(T('سُجّل الاستلام والفحص', 'Inspection recorded'))
                  }}
                />
              )}
            </div>
          )
        })}
      {records.some((r) => r.status === 'received') && (
        <div className="returnSum retained">
          <div>
            {T('المرتجعات المستلمة', 'Received returns')}
            {money(p.total - p.shipping - left.goods)}
          </div>
          <strong>
            {role === 'seller'
              ? T('صافي القطع المحتفظ بها', 'Retained goods after fees')
              : T('القطع المحتفظ بها دون الشحن', 'Kept goods excl. shipping')}
            {money(role === 'seller' ? left.net : left.goods)}
          </strong>
        </div>
      )}
    </div>
  )
}

function Review({ T, submit }: { T: Props['T']; submit: (approve: boolean, note: string) => void }) {
  const [note, set] = useState('')
  return (
    <div className="reviewReturn">
      <label>
        {T('سبب القرار', 'Decision reason')}
        <textarea
          name="decision"
          required
          dir="auto"
          value={note}
          maxLength={160}
          rows={2}
          placeholder={T('وضّح القرار للمشتري والصانع', 'Explain the decision to both parties')}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="actions">
        <button className="primary" disabled={!note.trim()} onClick={() => submit(true, note.trim())}>
          {T('قبول الإرجاع', 'Approve return')}
        </button>
        <button disabled={!note.trim()} onClick={() => submit(false, note.trim())}>
          {T('رفض الإرجاع', 'Decline return')}
        </button>
      </div>
    </div>
  )
}
function Inspection({
  T,
  N,
  qty,
  submit,
}: {
  T: Props['T']
  N: Props['N']
  qty: number
  submit: (good: number) => void
}) {
  const [good, set] = useState(-1)
  return (
    <form
      className="inspection"
      onSubmit={(e) => {
        e.preventDefault()
        submit(good)
      }}
    >
      <label>
        {T('الكمية الصالحة للبيع بعد الفحص', 'Resellable units after inspection')}
        <select name="good" required value={good < 0 ? '' : good} onChange={(e) => set(+e.target.value)}>
          <option value="" disabled>
            {T('اختر الكمية', 'Select quantity')}
          </option>
          {Array.from({ length: qty + 1 }, (_, i) => (
            <option key={i} value={i}>
              {N(i)} {T('صالح', 'resellable')} · {N(qty - i)} {T('غير صالح', 'unsellable')}
            </option>
          ))}
        </select>
      </label>
      <div className="returnHint">
        {T('تضاف الكمية الصالحة فقط للمخزون عند التأكيد.', 'Only resellable units will return to stock.')}
      </div>
      <button className="primary" disabled={good < 0}>
        {T('تأكيد الاستلام والفحص', 'Confirm receipt and inspection')}
      </button>
    </form>
  )
}
