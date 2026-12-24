import { useState, type ReactNode } from 'react'
import {
  ArrowUp,
  ArrowDown,
  Printer,
  ArrowLeftRight,
  Bookmark,
  ShoppingBag,
  LayoutGrid,
  Check,
  Trash2,
} from 'lucide-react'
import {
  boardBag,
  boardOptions,
  boardQuote,
  materials,
  rooms,
  shops,
  published,
  saveBoard,
  type Item,
  type Plan,
  type State,
  type Furnishing,
} from './domain'
import { Trial } from './TrialView'
import { productImage } from './productImage'

export type Props = {
  editCopy: (plan: Plan) => void
  s: State
  plan: Plan
  param?: string
  nav: (p: string) => void
  commit: (msg?: string) => void
  T: (a: string, b: string) => string
  N: (n: number) => string
  money: (n: number) => ReactNode
  size: (v: Item) => ReactNode
}
export function Furnish({ s, param = '', plan, T, N, money, size, nav, commit, editCopy }: Props) {
  const [trying, preview] = useState(false)
  const L = +s.en
  const saved = s.boards.find((b) => String(b.id) === param)
  const room = /^r[0-9]+$/.test(param) ? Number(param.slice(1)) : -1
  const [ids, set] = useState<number[]>(
    () =>
      saved?.ids.slice() ??
      (param === 'plan'
        ? plan.items.map((q) => q.id)
        : s.points
            .slice(room * 3, room * 3 + 3)
            .map((q) => q.variantId)
            .filter((i) => published(s, s.db[i]))),
  )
  const [tone, paint] = useState<Furnishing['tone']>(saved?.tone ?? 'mist')
  const [name, rename] = useState(saved?.name ?? rooms[room]?.[L] ?? T('مخططي', 'My plan'))
  const [selected, pick] = useState(0),
    [swap, compare] = useState(-1),
    [error, fail] = useState(false)
  const title = T('لوحة التأثيث', 'Furnishing board'),
    library = T('لوحاتي', 'My boards')
  const image = (v: Item) => <img src={productImage(s, v)} alt={v.name[L]} />
  if (!param || !ids.length || (!saved && !rooms[room] && param !== 'plan'))
    return (
      <>
        <h1>{library}</h1>
        {param && <p role="alert">{T('اللوحة غير متاحة أو فارغة.', 'Board unavailable or empty.')}</p>}
        {!s.boards.length && (
          <p>{T('ابدأ من صورة غرفة أو افتح تصميمًا في المخطط.', 'Start with a room or open a saved plan.')}</p>
        )}
        <div className="actions">
          <button className="primary" onClick={() => nav('/rooms/0')}>
            {T('الغرف', 'Rooms')}
          </button>
          <button onClick={() => nav('/studio')}>{T('مخطط الغرفة', 'Room planner')}</button>
        </div>
        {s.boards.map((b) => (
          <div className="line boardEntry" key={b.id}>
            <button onClick={() => nav('/boards/' + b.id)}>
              {image(s.db[b.ids[0]])}
              <span>
                {b.name}
                <small>
                  {N(b.ids.length)} · {money(boardQuote(s, b.ids).total)}
                </small>
              </span>
            </button>
            <button
              aria-label={T('حذف', 'Delete') + ' ' + b.name}
              onClick={() => {
                if (confirm(T('حذف اللوحة؟', 'Delete board?'))) {
                  s.boards = s.boards.filter((q) => q !== b)
                  commit()
                }
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </>
    )
  if (trying)
    return (
      <Trial
        {...{ s, ids, plan, T, N, money, size, nav, commit, editCopy }}
        back={() => {
          preview(false)
          window.scrollTo(0, 0)
        }}
      />
    )
  const q = boardQuote(s, ids),
    v = s.db[ids[selected]]
  const options = boardOptions(s, ids, selected)
  const option = options[swap]
  const changed =
    saved &&
    (saved.shipping !== boardQuote(s, saved.ids).shipping ||
      saved.ids.some((id, i) => saved.prices[i] !== s.db[id].price))
  const delta = (n: number) => (
    <span>
      {n > 0 ? '+' : ''}
      {money(n)}
    </span>
  )
  const save = (copy = false) => {
    const b = saveBoard(s, name, ids, tone, copy ? 0 : saved?.id)
    if (!b) {
      fail(true)
      return
    }
    fail(false)
    commit(T('حُفظت اللوحة', 'Board saved'))
    if (b.id !== saved?.id) nav('/boards/' + b.id)
  }
  const select = (i: number) => {
    pick(i)
    compare(-1)
  }
  const move = (i: number) => {
    const next = ids.slice()
    next.splice(i, 0, ...next.splice(selected, 1))
    set(next)
    select(i)
  }
  const unavailable = T('الكمية غير متاحة', 'Unavailable quantity')
  const print = T('طباعة اللوحة', 'Print board')
  return (
    <div className="furnish">
      <div className="fTop">
        <span className="eyebrow">{title}</span>
        <button onClick={() => nav('/boards')}>
          <Bookmark />
          {library}
        </button>
        <button
          onClick={async () => {
            await document.fonts.ready
            await Promise.allSettled(
              [...document.querySelectorAll<HTMLImageElement>('.sheet img')].map((i) => i.decode()),
            )
            window.print()
          }}
        >
          <Printer />
          {print}
        </button>
      </div>
      <div className="boardDesk">
        <div className={'sheet ' + tone}>
          <div className="sheetHead">
            <div>
              <small>
                {title} · {N(ids.length)} {T('قطع', 'pieces')}
              </small>
              <h1 dir="auto">{name.trim() || title}</h1>
            </div>
            <span className="sheetBrand">
              <img alt="" src={tone === 'ink' ? '/brand/inverse.svg' : '/brand/mark.svg'} />
              <b lang="ar">دَار</b>
            </span>
          </div>
          <div className="collage">
            {ids.map((id, i) => {
              const piece = s.db[id]
              return (
                <button className="sample" key={i} aria-pressed={selected === i} onClick={() => select(i)}>
                  <div className="samplePhoto">
                    {image(piece)}
                    <b>{N(i + 1)}</b>
                  </div>
                  <div className="caption">
                    <strong>{piece.name[L]}</strong>
                    <span>{shops[piece.s][L]}</span>
                    <span className="fabric">
                      <i style={{ backgroundColor: piece.color }} />
                      {materials[piece.m][L]}
                    </span>
                    {size(piece)}
                    {money(piece.price)}
                    {q.unavailable.includes(id) && <span className="unavailable">{unavailable}</span>}
                  </div>
                </button>
              )
            })}
          </div>
          <div className="sheetSum">
            <span>
              {T('القطع', 'Pieces')}
              {money(q.cost)}
            </span>
            <span>
              {T('الشحن', 'Shipping')} ({N(q.parts.length)}){money(q.shipping)}
            </span>
            <strong>
              {T('الإجمالي', 'Total')}
              {money(q.total)}
            </strong>
          </div>
          <div className="estimateNote">
            {T(
              'تقدير تجريبي بأسعار اليوم قبل القسائم. المقاسات بالسنتيمتر.',
              'Demo estimate at current prices before coupons. Dimensions in cm.',
            )}
          </div>
          {changed && (
            <div role="alert">
              {T('تغيّر السعر أو الشحن. الإجمالي عند الحفظ', 'Prices or shipping changed. Saved total')}{' '}
              {money(saved.prices.reduce((n, p) => n + p, saved.shipping))}
            </div>
          )}
          {!!q.unavailable.length && (
            <div role="alert">
              {T(
                'يشمل التقدير قطعًا غير متاحة. بدّلها قبل الشراء.',
                'Estimate includes unavailable items. Replace them before shopping.',
              )}
            </div>
          )}
        </div>
        <div className="boardTools">
          <label>
            {T('اسم اللوحة', 'Board name')}
            <input
              name="boardName"
              maxLength={60}
              value={name}
              onChange={(e) => {
                rename(e.target.value)
                fail(false)
              }}
            />
          </label>
          <div className="tones">
            {(['mist', 'paper', 'ink'] as const).map((c, i) => (
              <button key={c} aria-pressed={c === tone} onClick={() => paint(c)}>
                <i className={c} />
                {[T('ضباب', 'Mist'), T('أبيض', 'White'), T('حبر', 'Ink')][i]}
              </button>
            ))}
          </div>
          <div className="editPiece">
            <label>
              {T('ترتيب القطع وتبديلها', 'Arrange and swap')}
              <select name="sample" value={selected} onChange={(e) => select(+e.target.value)}>
                {ids.map((id, i) => (
                  <option key={i} value={i}>
                    {N(i + 1)} · {s.db[id].name[L]}
                  </option>
                ))}
              </select>
            </label>
            <div className="actions">
              <button
                disabled={!selected}
                onClick={() => move(selected - 1)}
                aria-label={T('تقديم', 'Move earlier')}
              >
                <ArrowUp />
              </button>
              <button
                disabled={selected === ids.length - 1}
                onClick={() => move(selected + 1)}
                aria-label={T('تأخير', 'Move later')}
              >
                <ArrowDown />
              </button>
              <button
                className="soft"
                disabled={!options.length}
                aria-expanded={!!option}
                onClick={() => compare(option ? -1 : 0)}
              >
                <ArrowLeftRight />
                {T('تبديل', 'Swap')}
              </button>
            </div>

            {option && (
              <div className="alternative">
                <label>
                  {T('اختر البديل', 'Choose alternative')}
                  <select name="replacement" value={swap} onChange={(e) => compare(+e.target.value)}>
                    {options.map(({ v, available }, i) => (
                      <option value={i} key={v.id}>
                        {v.name[L]} · {N(v.w)} {available ? '' : T('نفد', 'Sold out')}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="pair">
                  {[v, option.v].map((piece) => (
                    <div key={piece.id}>
                      {image(piece)}
                      <b>{piece.name[L]}</b>
                      <small>
                        {shops[piece.s][L]} · {materials[piece.m][L]}
                      </small>
                      {size(piece)}
                      {money(piece.price)}
                    </div>
                  ))}
                </div>
                <div aria-live="polite" className="difference">
                  <span>
                    {T('فرق السعر', 'Price change')}
                    {delta(option.v.price - v.price)}
                  </span>
                  <span>
                    {T('فرق الشحن', 'Shipping change')}
                    {delta(option.after.shipping - q.shipping)}
                  </span>
                  <strong>
                    {T('الإجمالي الجديد', 'New total')}
                    {money(option.after.total)}
                  </strong>
                </div>
                {!option.available && <div role="alert">{unavailable}</div>}
                <div className="actions">
                  <button
                    className="primary"
                    disabled={!option.available}
                    onClick={() => {
                      set(option.next)
                      compare(-1)
                    }}
                  >
                    <Check />
                    {T('تطبيق', 'Apply')}
                  </button>
                  <button onClick={() => compare(-1)}>{T('إلغاء', 'Cancel')}</button>
                </div>
              </div>
            )}
          </div>
          {!option && (
            <>
              {error && (
                <div role="alert">{T('أدخل اسمًا غير مستخدم للّوحة.', 'Enter a unique board name.')}</div>
              )}
              <button
                className="tryRoom"
                onClick={() => {
                  preview(true)
                  window.scrollTo(0, 0)
                }}
              >
                <LayoutGrid />
                {T('جرّب اللوحة في غرفتي', 'Try board in my room')}
              </button>
              <button className="primary saveBoard" onClick={() => save()}>
                <Bookmark />
                {T('حفظ اللوحة', 'Save board')}
              </button>
              {saved && (
                <button onClick={() => save(true)}>
                  {T('حفظ نسخة باسم جديد', 'Save copy with new name')}
                </button>
              )}
              <button
                className="toBag"
                disabled={!!q.unavailable.length}
                onClick={() => {
                  if (boardBag(s, ids)) {
                    commit()
                    nav('/cart')
                  }
                }}
              >
                <ShoppingBag />
                {T('أكمل السلة بالقطع الناقصة', 'Add missing units to bag')}
              </button>
              <small>
                {T(
                  'جرّب المقاسات في نسخة مستقلة قبل الشراء.',
                  'Check fit in a separate preview before buying.',
                )}
              </small>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
