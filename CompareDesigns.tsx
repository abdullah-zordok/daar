import { Stages } from './StageEntry'
import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowLeftRight, Pencil, TriangleAlert } from 'lucide-react'
import { box, model, shops, saveDesign, type Plan } from './domain'
import type { Props } from './Furnish'
import { OpeningLayer } from './Openings'
import { save } from './store'
import { productImage } from './productImage'
import { comparePlans } from './comparePlans'
import './compareDesigns.css'

type PairProps = Pick<Props, 's' | 'plan' | 'T' | 'N' | 'money' | 'editCopy' | 'commit'> & {
  initial?: number[]
  back: () => void
}
export function CompareDesigns({ s, plan, T, N, money, editCopy, commit, back, initial }: PairProps) {
  const [side, stage] = useState(-1)
  const L = +s.en
  const [pair, setPair] = useState(initial ?? [0, s.designs.length > 1 ? 1 : -1])
  const [active, show] = useState(0)
  const [id, pick] = useState(-1)
  const [target, open] = useState<Plan | null>(null)
  const [pending, saving] = useState(false),
    [failed, fail] = useState(false)
  const [name, rename] = useState('')
  const guard = useRef<HTMLDialogElement>(null)
  const tabs = useRef<HTMLDivElement>(null)
  const maps = useRef<HTMLDivElement>(null)
  const title = T('قارن تصميمين', 'Compare designs')
  const designs = [{ name: T('مخطط العمل', 'Working plan'), plan }, ...s.designs]
  const sides = pair.map((n) => designs[n + 1])
  if (!sides.every(Boolean))
    return (
      <>
        <h1>{title}</h1>
        <p>
          {T('احفظ تصميمًا أولًا للمقارنة بمخطط العمل.', 'Save a design to compare it with your working plan.')}
        </p>
        <button onClick={back}>{T('العودة', 'Back')}</button>
      </>
    )
  const comparison = comparePlans(s, sides[0].plan, sides[1].plan)
  const { variants, makers, quotes, width, depth } = comparison
  const selected = variants.find((r) => r.v.id === id) ?? variants.find((r) => r.delta) ?? variants[0]
  const label = (i: number) => (i === 0 ? T('أ', 'A') : T('ب', 'B'))
  const signed = (n: number) => (
    <bdi dir="ltr">
      {n > 0 ? '+' : n < 0 ? '−' : ''}
      {money(Math.abs(n))}
    </bdi>
  )
  const shortage = (n: number) => T('ينقص', 'Short') + ' ' + N(n)
  function changePair(i: number, next: number) {
    setPair(pair.map((k, j) => (j === i ? next : k)))
    pick(-1)
  }
  function switchTab(i: number) {
    show(i)
    requestAnimationFrame(() => maps.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' }))
  }
  function choose(next: number, fromList = false) {
    pick(next)
    if (fromList) {
      if (!sides[active].plan.items.some((t) => t.id === next)) show(1 - active)
      maps.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
  }
  function requestEdit(copy: Plan) {
    if (JSON.stringify(plan) === JSON.stringify(s.plan) || JSON.stringify(plan) === JSON.stringify(copy)) {
      editCopy(copy)
      return
    }
    open(copy)
    rename('')
    fail(false)
    guard.current?.showModal()
  }
  const shortList = variants.filter((r) => r.short.some(Boolean))
  const sameCounts = variants.every((r) => !r.delta)
  const changed = variants.reduce((sum, r) => sum + Math.max(0, r.delta), 0)
  const removed = variants.reduce((sum, r) => sum + Math.max(0, -r.delta), 0)
  return (
    <div className="duo">
      {side >= 0 && (
        <Stages
          {...{ s, T, N, money, plan }}
          index={pair[side]}
          created={(i) => changePair(side, i)}
          close={() => stage(-1)}
        />
      )}
      <div className="duoHead">
        <button aria-label={T('العودة', 'Back')} onClick={back}>
          {s.en ? <ArrowLeft /> : <ArrowRight />}
        </button>
        <h1>{title}</h1>
        <button className="flipPlans" onClick={() => setPair([pair[1], pair[0]])}>
          <ArrowLeftRight />
          {T('تبديل الجانبين', 'Swap sides')}
        </button>
      </div>
      <div className="duoTabs" role="tablist" ref={tabs} aria-label={title}>
        {sides.map((d, i) => (
          <button
            role="tab"
            id={'designTab' + i}
            aria-controls={'designPlane' + i}
            aria-selected={active === i}
            tabIndex={active === i ? 0 : -1}
            key={i}
            onClick={() => switchTab(i)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              e.preventDefault()
              switchTab(1 - i)
              tabs.current?.querySelectorAll('button')[1 - i].focus()
            }}
          >
            <b>{label(i)}</b>
            <span>{d.name}</span>
          </button>
        ))}
      </div>
      <div className="duoMaps" ref={maps}>
        {sides.map(({ plan: p }, i) => {
          const q = quotes[i],
            x = (width - p.w) / 2 + 12,
            z = (depth - p.d) / 2 + 12
          return (
            <div id={'designPlane' + i} className={'duoPlan ' + (active === i ? 'front' : '')} key={i}>
              <div className="duoPick">
                <b>{label(i)}</b>
                <select
                  aria-label={T('التصميم', 'Design') + ' ' + label(i)}
                  value={pair[i]}
                  onChange={(e) => changePair(i, +e.target.value)}
                >
                  {designs.map((d, j) => (
                    <option key={j} value={j - 1} disabled={pair[1 - i] === j - 1}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <button
                  className="openPlan"
                  aria-label={T('تحرير', 'Edit') + ' ' + sides[i].name}
                  onClick={() => requestEdit(p)}
                >
                  <Pencil />
                  {T('تحرير', 'Edit')}
                </button>
              </div>
              <div className="duoPaper">
                <svg
                  className="duoSvg"
                  viewBox={'0 0 ' + (width + 24) + ' ' + (depth + 24)}
                  style={{
                    aspectRatio: width + 24 + '/' + (depth + 24),
                    maxWidth: 'calc(35vh * ' + (width + 24) / (depth + 24) + ')',
                  }}
                  aria-label={sides[i].name}
                >
                  <defs>
                    <pattern id={'duoGrid' + i} width="20" height="20" patternUnits="userSpaceOnUse">
                      <path d="M20 0H0V20" stroke="#b1c6bd" strokeWidth="0.9" fill="none" />
                    </pattern>
                  </defs>
                  <g transform={'translate(' + x + ' ' + z + ')'}>
                    <rect width={p.w} height={p.d} fill="white" />
                    <rect
                      width={p.w}
                      height={p.d}
                      fill={'url(#duoGrid' + i + ')'}
                      stroke="#355c50"
                      strokeWidth="2"
                    />
                    {p.items.map((piece, k) => {
                      const v = s.db[piece.id],
                        b = box(piece, s.db),
                        on = piece.id === selected?.v.id
                      const n = variants.findIndex((r) => r.v.id === piece.id)
                      const seat = [0, 3, 7, 10, 12, 16].includes(model(v))
                      const round = [1, 4, 5, 8, 11, 13, 14, 15, 17].includes(model(v))
                      return (
                        <g
                          key={k}
                          role="button"
                          tabIndex={0}
                          data-id={piece.id}
                          aria-pressed={on}
                          aria-label={N(n + 1) + ' · ' + v.name[L] + ' · ' + N(k + 1)}
                          onClick={() => choose(piece.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              choose(piece.id)
                            }
                          }}
                          transform={'translate(' + (piece.x + b.w / 2) + ' ' + (piece.z + b.d / 2) + ')'}
                        >
                          <g
                            transform={'rotate(' + piece.a + ') translate(' + -v.w / 2 + ' ' + -v.d / 2 + ')'}
                          >
                            <rect
                              width={v.w}
                              height={v.d}
                              rx={round ? Math.max(v.w, v.d) : 6}
                              fill={v.color}
                              fillOpacity={on ? 1 : 0.66}
                              stroke={on ? '#005342' : '#274137'}
                              strokeWidth={on ? 4 : 1.5}
                            />
                            {seat ? (
                              <>
                                <rect
                                  x="4"
                                  y="4"
                                  rx="4"
                                  width={v.w - 8}
                                  height={v.d * 0.18}
                                  fill="#17211d"
                                  opacity=".45"
                                />
                                <rect
                                  x={v.w * 0.15}
                                  y={v.d * 0.25}
                                  rx="5"
                                  width={v.w * 0.7}
                                  height={v.d * 0.69}
                                  stroke="#223b34"
                                  strokeWidth="1"
                                  fill="white"
                                  fillOpacity=".18"
                                />
                              </>
                            ) : (
                              <path d={'M' + v.w * 0.3 + ' 5h' + v.w * 0.4} stroke="white" strokeWidth="2" />
                            )}
                            {on && (
                              <rect
                                x="4"
                                y="4"
                                width={Math.max(1, v.w - 8)}
                                height={Math.max(1, v.d - 8)}
                                rx={round ? 80 : 4}
                                stroke="#fff"
                                strokeWidth="2"
                                fill="none"
                                strokeDasharray="5 2"
                              />
                            )}
                          </g>
                        </g>
                      )
                    })}
                    <g pointerEvents="none">
                      <OpeningLayer plan={p} db={s.db} />
                      {p.items.map((piece, k) => {
                        const b = box(piece, s.db),
                          n = variants.findIndex((r) => r.v.id === piece.id),
                          on = selected?.v.id === piece.id
                        return (
                          <g
                            key={k}
                            transform={'translate(' + (piece.x + b.w / 2) + ' ' + (piece.z + b.d / 2) + ')'}
                          >
                            <circle
                              r="13"
                              fill={on ? '#005342' : 'white'}
                              stroke={on ? 'white' : '#17211d'}
                              strokeWidth="1.5"
                            />
                            <text
                              fontWeight="600"
                              fontSize="16"
                              y="5"
                              textAnchor="middle"
                              fill={on ? 'white' : '#17211d'}
                            >
                              {N(n + 1)}
                            </text>
                          </g>
                        )
                      })}
                    </g>
                  </g>
                </svg>
              </div>
              <button className="stLaunch" onClick={() => stage(i)}>
                {T('خطة التأثيث', 'Plan stages')}
              </button>
              <div className="duoMeta">
                <bdi dir="ltr">
                  {N(p.w)} × {N(p.d)} {T('سم', 'cm')}
                </bdi>
                <span>
                  {T('القطع', 'Units')} {N(p.items.length)}
                </span>
                <strong>{money(q.total)}</strong>
              </div>
            </div>
          )
        })}
      </div>
      <div className="duoCaption">
        <span>{T('مقياس موحّد · كل مربّع ٢٠ سم', 'Same scale · 20 cm grid')}</span>
        {selected && (
          <button
            className="jumpDiff"
            aria-live="polite"
            onClick={() => {
              const row = document.querySelector<HTMLButtonElement>('.diffItem[aria-pressed=true]')
              row?.focus({ preventScroll: true })
              row?.scrollIntoView({ block: 'center', behavior: 'instant' })
            }}
          >
            {selected.v.name[L]} · {label(0)} × {N(selected.counts[0])} / {label(1)} × {N(selected.counts[1])}{' '}
            · {T('التفاصيل', 'Details')}
          </button>
        )}
      </div>
      <div className="duoSummary">
        <div>
          <strong>
            {comparison.sameLayout
              ? T('نفس الأبعاد والفتحات وتوزيع القطع', 'Same dimensions, openings and layout')
              : sameCounts
                ? T('نفس القطع والكميات', 'Same items and quantities')
                : T('تغيّر الكميات', 'Quantity changes')}
          </strong>
          {!sameCounts && (
            <span>
              {T('إضافة', 'Added')} {N(changed)} · {T('استبعاد', 'Removed')} {N(removed)}
            </span>
          )}
        </div>
        <div>
          <span>{T('فرق الإجمالي من أ إلى ب', 'Total change from A to B')}</span>
          <strong>{signed(comparison.total)}</strong>
        </div>
      </div>
      {shortList.length > 0 && (
        <div className="duoAlert">
          <TriangleAlert />
          {T('نقص المخزون · يشمل التقدير كل القطع', 'Low stock · Estimate includes all units')}
        </div>
      )}

      <div className="duoDetails">
        <div className="duoList">
          <h2>{T('فروق القطع', 'Item differences')}</h2>
          {!variants.length && <p>{T('التصميمان بلا أثاث.', 'Both designs have no furniture.')}</p>}
          {variants.map(({ v, counts, delta, moved, cost, short }, n) => (
            <button
              key={v.id}
              className="diffItem"
              data-id={v.id}
              aria-pressed={selected === variants[n]}
              onClick={() => choose(v.id, true)}
            >
              <b>{N(n + 1)}</b>
              <img src={productImage(s, v)} alt="" />
              <span className="diffName">
                <strong>{v.name[L]}</strong>
                <small>
                  {shops[v.s][L]} ·{' '}
                  <bdi dir="ltr">
                    {N(v.w)} × {N(v.d)} {T('سم', 'cm')}
                  </bdi>
                </small>
                <span>
                  {label(0)} × {N(counts[0])} · {label(1)} × {N(counts[1])} · {money(v.price)}{' '}
                  {T('للوحدة', 'each')}
                </span>
                {!!moved && (
                  <small>
                    {T('تغيّر الموضع أو الدوران', 'Moved or rotated')} × {N(moved)}
                  </small>
                )}
                {short.map(
                  (qty, i) =>
                    qty > 0 && (
                      <span className="deficit" key={i}>
                        {label(i)} · {shortage(qty)}
                      </span>
                    ),
                )}
              </span>
              <span className="diffValue">
                {delta
                  ? (delta > 0 ? T('إضافة', 'Add') : T('استبعاد', 'Remove')) + ' ' + N(Math.abs(delta))
                  : T('نفس الكمية', 'Same quantity')}
                {signed(cost)}
              </span>
            </button>
          ))}
        </div>
        <div className="duoMakers">
          <h2>{T('التكلفة حسب الصانع', 'Cost by maker')}</h2>
          <small>
            {T(
              'الأسعار الحالية قبل القسائم. شحن واحد لكل صانع في كل تصميم.',
              'Current prices before coupons. Shipping is charged once per maker in each design.',
            )}
          </small>
          <table>
            <thead>
              <tr>
                <th>{T('البند', 'Cost')}</th>
                <th>{label(0)}</th>
                <th>{label(1)}</th>
                <th>{T('الفرق', 'Change')}</th>
              </tr>
            </thead>
            {makers.map((m) => (
              <tbody key={m.id}>
                <tr>
                  <th colSpan={4}>{shops[m.id][L]}</th>
                </tr>
                <tr>
                  <td>{T('الأثاث', 'Goods')}</td>
                  {m.goods.map((g, i) => (
                    <td key={i}>{money(g)}</td>
                  ))}
                  <td>{signed(m.goodsDelta)}</td>
                </tr>
                <tr>
                  <td>{T('الشحن', 'Shipping')}</td>
                  {m.shipping.map((g, i) => (
                    <td key={i}>{money(g)}</td>
                  ))}
                  <td>{signed(m.shippingDelta)}</td>
                </tr>
              </tbody>
            ))}
            <tfoot>
              <tr>
                <th>{T('الأثاث', 'Goods')}</th>
                {quotes.map((q, i) => (
                  <td key={i}>{money(q.cost)}</td>
                ))}
                <td>{signed(quotes[1].cost - quotes[0].cost)}</td>
              </tr>
              <tr>
                <th>{T('الشحن', 'Shipping')}</th>
                {quotes.map((q, i) => (
                  <td key={i}>{money(q.shipping)}</td>
                ))}
                <td>{signed(quotes[1].shipping - quotes[0].shipping)}</td>
              </tr>
              <tr>
                <th>{T('الإجمالي', 'Total')}</th>
                {quotes.map((q, i) => (
                  <td key={i}>{money(q.total)}</td>
                ))}
                <td>{signed(comparison.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      <dialog
        className="protectPlan"
        ref={guard}
        aria-label={T('حماية مخطط العمل', 'Protect working plan')}
        onCancel={(e) => {
          if (pending) e.preventDefault()
          else open(null)
        }}
      >
        <h2>{T('لديك تعديلات غير محفوظة', 'Unsaved changes')}</h2>
        <p>
          {T(
            'احفظ عملك كتصميم مستقل قبل فتح النسخة، أو ألغِ للعودة إلى المقارنة.',
            'Save your work as a separate design before opening a copy, or cancel to stay here.',
          )}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (
              !target ||
              !name.trim() ||
              s.designs.some((d) => d.name.toLowerCase() === name.trim().toLowerCase())
            )
              return
            if (pending) return
            const draft = { ...s, designs: [...s.designs] }
            if (!plan.items.length && !plan.openings?.length)
              draft.designs.unshift({ name: name.trim(), plan: structuredClone(plan) })
            else if (!saveDesign(draft, name, plan)) return
            saving(true)
            fail(false)
            save(
              draft,
              () => {
                saving(false)
                fail(true)
              },
              () => {
                s.designs = draft.designs
                guard.current?.close()
                editCopy(target)
              },
            )
          }}
        >
          <label>
            {T('اسم نسخة العمل', 'Working copy name')}
            <input
              name="backup"
              disabled={pending}
              required
              value={name}
              maxLength={50}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          {name.trim() && s.designs.some((d) => d.name.toLowerCase() === name.trim().toLowerCase()) && (
            <small role="alert">{T('الاسم مستخدم', 'Name already used')}</small>
          )}
          {failed && (
            <p role="alert">
              {T('تعذّر الحفظ. بقي مخطط العمل كما هو.', 'Save failed. Your working plan is unchanged.')}
            </p>
          )}
          <button
            className="primary"
            disabled={
              pending ||
              !name.trim() ||
              s.designs.some((d) => d.name.toLowerCase() === name.trim().toLowerCase())
            }
          >
            {T('احفظ عملي وافتح التصميم', 'Save work and open design')}
          </button>
          <button
            disabled={pending}
            type="button"
            onClick={() => {
              guard.current?.close()
              open(null)
            }}
          >
            {T('إلغاء', 'Cancel')}
          </button>
        </form>
      </dialog>
    </div>
  )
}
