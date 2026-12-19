import { useState, useRef } from 'react'
import { type State, shops } from './domain'
import { productImage } from './productImage'
import { actual, applyCounts, countLine, matches } from './inventory'
import { updateInventory } from './store'
import './inventory.css'

export function Inventory({
  s,
  seller,
  exit,
  adopt,
}: {
  s: State
  seller: number
  exit: () => void
  adopt: (s: State) => void
}) {
  const en = s.en,
    L = +en,
    T = (ar: string, eng: string) => (en ? eng : ar),
    N = (n: number) => n.toLocaleString(en ? 'en' : 'ar-EG')
  const [fields, set] = useState<Record<number, string>>({})
  const [conflicts, flag] = useState<Record<number, string>>({})
  const [different, filter] = useState(false),
    [review, show] = useState(false),
    [busy, wait] = useState(false),
    [failed, fail] = useState(false),
    [saved, done] = useState(0)
  const [active, setActive] = useState(-1)
  const [checked, acknowledge] = useState(false)
  const root = useRef<HTMLElement>(null),
    lock = useRef(false)
  const rows = s.db
    .filter((v) => v.s === seller)
    .map((v) => {
      const raw = fields[v.id] ?? '',
        qty = actual(raw)
      return {
        v,
        raw,
        qty,
        invalid: Number.isNaN(qty),
        delta: qty === null || Number.isNaN(qty) ? 0 : qty - v.stock,
      }
    })
  const invalid = rows.some((r) => r.invalid),
    changed = rows.filter((r) => r.delta),
    pending = rows.filter((r) => r.qty === null)
  const lines = changed.map((r) => countLine(r.v, r.qty!))
  const plus = changed.reduce((n, r) => n + Math.max(r.delta, 0), 0),
    minus = changed.reduce((n, r) => n - Math.min(r.delta, 0), 0)
  const sold = changed.filter((r) => r.qty === 0).length
  const blocked = invalid || !lines.length || !!Object.keys(conflicts).length || busy
  const shown = rows.filter((r) =>
    review ? !!r.delta : !different || active === r.v.id || r.delta || r.invalid || conflicts[r.v.id],
  )
  function focus(sel: string) {
    requestAnimationFrame(() => {
      const el = root.current?.querySelector<HTMLElement>(sel)
      el?.focus({ preventScroll: true })
      el?.scrollIntoView({ block: 'center', behavior: 'instant' })
    })
  }
  function reset() {
    setActive(-1)
    set({})
    flag({})
    show(false)
    filter(false)
    fail(false)
    done(0)
  }
  async function confirm() {
    if (!review || !checked || blocked || lock.current) return
    lock.current = true
    wait(true)
    fail(false)
    try {
      const { latest, applied } = await updateInventory((current) => applyCounts(current, seller, lines))
      adopt(latest)
      if (applied) {
        reset()
        done(lines.length)
        focus('.countNotice')
      } else {
        const stale: Record<number, string> = {},
          remaining = { ...fields }
        for (const r of rows) {
          if (r.qty === null || matches(latest.db[r.v.id], seller, countLine(r.v, r.qty))) continue
          stale[r.v.id] = N(r.v.stock) + ' / ' + r.raw
          delete remaining[r.v.id]
        }
        set(remaining)
        flag(stale)
        show(false)
        filter(false)
        focus('.countConflict')
      }
    } catch {
      fail(true)
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return (
    <section className="stocktake" ref={root}>
      <div className="countHead">
        <div>
          <strong>
            {shops[seller][L]} · {T('متجر تجريبي', 'Demo shop')}
          </strong>
          <h1>{review ? T('مراجعة الجرد', 'Review stocktake') : T('جرد المخزون', 'Stocktake')}</h1>
        </div>
        <button disabled={busy} onClick={exit}>
          {T('لوحة الصانع', 'Seller dashboard')}
        </button>
      </div>
      {saved > 0 && (
        <div className="countNotice" tabIndex={-1} aria-live="polite">
          {T('حُفظ المخزون فقط. عدد المقاسات المعدّلة ', 'Stock saved. Sizes updated ')}
          {N(saved)}
        </div>
      )}
      {Object.keys(conflicts).length > 0 && (
        <div tabIndex={-1} role="alert" className="countConflict">
          {T(
            'تغيّر المخزون. لم نعدّل أي مقاس. أعد عدّ المقاسات المحدّدة أو استبعدها ثم راجع الدفعة.',
            'Stock changed. Nothing was saved. Recount the flagged sizes or skip them, then review again.',
          )}
        </div>
      )}
      {failed && (
        <p role="alert">{T('تعذّر الحفظ. حاول مجددًا.', 'Could not save. Check local storage and retry.')}</p>
      )}
      <div className="countLayout">
        <aside className="countSummary">
          <strong>
            {review
              ? T('تغييرات المخزون فقط', 'Stock changes only')
              : T('المقاسات المعدودة', 'Sizes counted')}{' '}
            <bdi>
              {review
                ? N(lines.length)
                : N(rows.length - pending.length - rows.filter((r) => r.invalid).length) +
                  ' / ' +
                  N(rows.length)}
            </bdi>
          </strong>
          <div className="countStats">
            <span>
              {T('زيادة', 'Added')}
              <b>{N(plus)}</b>
            </span>
            <span>
              {T('نقص', 'Removed')}
              <b>{N(minus)}</b>
            </span>
            <span>
              {T('نفاد', 'Sold out')}
              <b>{N(sold)}</b>
            </span>
          </div>
          {review ? (
            <>
              <p>
                {T('لن تتغيّر الأسعار أو القسائم أو الصور.', 'Prices, coupons and images stay unchanged.')}
              </p>
              <label className="countAck">
                <input
                  type="checkbox"
                  className="countCheck"
                  checked={checked}
                  disabled={busy}
                  onChange={(e) => acknowledge(e.target.checked)}
                />
                {T('راجعت الأعداد الجديدة', 'I checked the new counts')}
              </label>
              <div className="countActions">
                <button
                  disabled={busy}
                  onClick={() => {
                    show(false)
                    focus('.countReview')
                  }}
                >
                  {T('تعديل', 'Edit')}
                </button>
                <button disabled={!checked || blocked} className="primary countApply" onClick={confirm}>
                  {T('تأكيد الجرد', 'Confirm counts')}
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                {T(
                  'اترك الخانة فارغة للإبقاء على الرصيد. أدخل ٠ عند النفاد.',
                  'Leave blank to keep stock. Enter 0 for sold out.',
                )}
              </p>
              <div className="countActions">
                <button className="countReset" onClick={reset}>
                  {T('إلغاء', 'Cancel')}
                </button>
                <button
                  className="primary countReview"
                  disabled={blocked}
                  onClick={() => {
                    show(true)
                    acknowledge(false)
                    focus('.countCheck')
                  }}
                >
                  {T('مراجعة', 'Review')} ({N(lines.length)})
                </button>
              </div>
            </>
          )}
        </aside>
        <div className="countItems">
          {!review && (
            <div className="countTools">
              <label>
                <input type="checkbox" checked={different} onChange={(e) => filter(e.target.checked)} />
                {T('الفروق فقط', 'Differences only')}
              </label>
              <button
                disabled={!pending.length}
                onClick={() => {
                  filter(false)
                  focus('[data-count="' + pending[0]?.v.id + '"]')
                }}
              >
                {T('التالي بلا عدّ', 'Next uncounted')}
              </button>
            </div>
          )}
          {!shown.length && <p>{T('لا توجد فروق.', 'No differences.')}</p>}
          {[...new Set(shown.map((r) => r.v.p))].map((p) => {
            const group = shown.filter((r) => r.v.p === p),
              first = group[0].v
            return (
              <article key={p} className="countPiece">
                <div className="countProduct">
                  <img src={s.photos[first.id] || productImage(s, first)} alt="" />
                  <h2>{first.name[L]}</h2>
                </div>
                {group.map(({ v, raw, invalid, delta, qty }) => {
                  const size = [v.w, v.d, v.h].map(N).join(' × ')
                  const stale = conflicts[v.id]
                  function clear() {
                    const copy = { ...conflicts }
                    delete copy[v.id]
                    flag(copy)
                  }
                  return (
                    <div key={v.id} className={'countRow' + (stale ? ' flagged' : '')}>
                      <div>
                        <bdi dir="ltr">{size}</bdi> {T('سم', 'cm')}
                        <small>
                          {T('الحالي', 'Current')} · {N(v.stock)}
                        </small>
                      </div>
                      {review ? (
                        <strong>
                          {T('الجديد', 'New')} · {N(qty!)}
                        </strong>
                      ) : (
                        <label>
                          {T('الفعلي', 'Actual')}
                          <input
                            inputMode="numeric"
                            autoComplete="off"
                            data-count={v.id}
                            aria-label={first.name[L] + ' ' + size + ' ' + T('العدد الفعلي', 'Actual count')}
                            placeholder="—"
                            aria-invalid={invalid}
                            value={raw}
                            onFocus={() => setActive(v.id)}
                            onBlur={() => setActive(-1)}
                            onChange={(e) => {
                              const value = e.target.value
                              set({ ...fields, [v.id]: value })
                              done(0)
                              fail(false)
                              if (stale && value.trim()) clear()
                            }}
                          />
                        </label>
                      )}
                      <span aria-live="polite" className={delta < 0 || invalid ? 'countLow' : ''}>
                        {invalid ? (
                          T('عدد صحيح ٠–٩٩٩', 'Whole number 0–999')
                        ) : qty === null ? (
                          T('بلا عدّ', 'Uncounted')
                        ) : !delta ? (
                          T('مطابق', 'Matches')
                        ) : (
                          <>
                            {qty === 0 && T('نفاد · ', 'Sold out · ')}
                            <bdi dir="ltr">
                              {delta > 0 ? '+' : '−'}
                              {N(Math.abs(delta))}
                            </bdi>
                          </>
                        )}
                      </span>
                      {stale && (
                        <div className="recount">
                          {T('الرصيد السابق / عدّك', 'Previous / your count')} <bdi>{stale}</bdi>
                          <button onClick={clear}>{T('استبعاد', 'Skip')}</button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
