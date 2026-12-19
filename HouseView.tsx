import { useState, useRef } from 'react'
import type { Props } from './Furnish'
import { box, materials, model, openingFrame, shops, type State } from './domain'
import { comparePlans } from './comparePlans'
import { updateBag } from './store'
import {
  arrivals,
  moveUnit,
  purchase,
  addHome,
  phaseChange,
  createHouse,
  linkRoom,
  cost,
  guard,
  writeHouse,
  needs,
  obstacle,
  PlacementError,
  type House,
  type Room,
} from './homePlan'
import { roomSources } from './roomImages'
import './homePlan.css'

type Tools = Pick<Props, 's' | 'T' | 'N' | 'money' | 'size' | 'nav'> & {
  route?: string
  adopt: (latest: State) => void
}
export default function HomePlan({ s, T, N, money, size, nav, route, adopt }: Tools) {
  const [empty] = useState(createHouse),
    h = s.home ?? empty
  const [selected, pick] = useState(''),
    [unit, focus] = useState(''),
    [draft, preview] = useState<House>(),
    [blocked, block] = useState<PlacementError>(),
    [previous, remember] = useState<House>(),
    [message, say] = useState(''),
    [conflict, compare] = useState<State>(),
    [busy, wait] = useState(false)
  const lock = useRef(false)
  const view = draft ?? h,
    room = view.rooms.find((r) => r.id === selected) ?? view.rooms[0]
  const before = h.rooms.find((r) => r.id === room?.id)
  const [adding, add] = useState(false)
  const totals = cost(s, view),
    old = cost(s, h)
  const token = guard(s)
  const order = purchase(s, view)
  const { actual, count, allowed } = order.review
  const [review, reviewBag] = useState<string>()

  const phases = { owned: T('عندي', 'Owned'), now: T('الآن', 'Now'), later: T('لاحقًا', 'Later') }
  const reveal = (css: string) =>
    requestAnimationFrame(() => document.querySelector(css)?.scrollIntoView({ block: 'nearest' }))
  async function buy() {
    if (!review || lock.current || conflict) return
    lock.current = true
    say('')
    wait(true)
    try {
      const result = await updateBag((data) => addHome(data, review), true)
      if (!result.applied) {
        compare(result.latest)
        reveal('.hpConflict')
        return
      }
      adopt(result.latest)
      reviewBag(undefined)
      say(T('أضيف الناقص فقط', 'Missing pieces added'))
    } catch {
      say(T('فشل حفظ السلة. أعد المحاولة.', 'Bag not saved. Retry.'))
      reveal('.hpMessage')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  const rows = needs(s, view)
  const current = rows.filter((x) => x.room === room)
  const item = current.find((x) => x.slot.uid === unit) ?? current[0]
  const lang = +s.en
  const image = item ? Math.floor(model(item.v) / 3) : 0
  const name = (r: Room) => r.source || T('المخطط المحفوظ', 'Saved plan')
  const alert = (r: Room, i: number) =>
    ({
      door: T('يعوق الباب', 'Door blocked'),
      size: T('خارج الحدود', 'Outside room'),
      overlap: T('تداخل', 'Overlap'),
      '': '',
    })[obstacle(s, r, i)]
  const diff = before && draft ? comparePlans(s, before.plan, room.plan) : null
  function show(r: Room, i: number) {
    pick(r.id)
    focus(r.slots[i].uid)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.houseMap [aria-pressed=true]')?.focus())
  }
  async function save(next: House, undo = false) {
    if (lock.current || conflict || blocked) return
    lock.current = true
    say('')
    wait(true)
    try {
      const { latest, applied } = await updateBag((data) => writeHouse(data, token, next), true)
      if (!applied) {
        compare(latest)
        reveal('.hpConflict')
        return
      }
      remember(undo ? undefined : h)
      adopt(latest)
      target('')
      preview(undefined)
      add(false)
      say(undo ? T('تم التراجع', 'Undone') : T('حُفظ على هذا الجهاز', 'Saved on this device'))
    } catch {
      say(T('فشل الحفظ. احتُفظ بالمعاينة، أعد المحاولة.', 'Save failed. Preview retained. Retry.'))
      reveal('.hpMessage')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  const purchasing = route === 'purchases' && !!room
  const scrollPreview = () =>
    requestAnimationFrame(() => document.querySelector('.hpPreview')?.scrollIntoView({ block: 'nearest' }))
  const actions = (
    <div className="actions">
      {draft ? (
        <>
          {blocked ? (
            <button className="hpWarn hpBlocked" onClick={() => show(blocked.room, blocked.index)}>
              {T('تعذر نقل الإيصال', 'Cannot carry over receipt')} ·{' '}
              {s.db[blocked.room.plan.items[blocked.index].id].name[lang]} {N(blocked.index + 1)} ·{' '}
              {blocked.message === 'door'
                ? T('الموضع يعوق فتح الباب', 'Door swing obstructed')
                : blocked.message === 'overlap'
                  ? T('تداخل مع الأثاث', 'Furniture overlaps')
                  : T('المقاس أو الموقع غير مناسب', 'Size or position mismatch')}{' '}
              · {T('الموقع', 'Show spot')}
            </button>
          ) : (
            <button className="primary hpApply" disabled={busy || !!conflict} onClick={() => save(draft)}>
              {T('اعتماد وحفظ', 'Confirm and save')}
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              block(undefined)
              preview(undefined)
              add(false)
              say('')
            }}
          >
            {T('إلغاء', 'Cancel')}
          </button>
        </>
      ) : (
        previous && (
          <button className="hpUndo" disabled={busy} onClick={() => save(previous, true)}>
            {T('تراجع', 'Undo')}
          </button>
        )
      )}
    </div>
  )
  const [destination, target] = useState('')
  const [receipt, choose] = useState('')
  const [impact, describe] = useState('')
  const receipts = arrivals(s, h)
  const chosen = receipts.find((x) => x.key === receipt) ?? receipts.find((x) => x.canMove) ?? receipts[0]
  const stateNames: Record<string, string> = {
    held: T('إرجاع قيد المراجعة', 'Return pending'),
    returned: T('مرتجع', 'Returned'),
    transit: T('في الطريق', 'In transit'),
    delivered: T('مستلم', 'Delivered'),
  }
  const tabs = [
    ['', T('الغرف', 'Rooms')],
    ['purchases', T('المشتريات', 'Purchases')],
    ['arrival', T('الاستلام', 'Arrival')],
    ['packing', T('قائمة الانتقال', 'Moving checklist')],
  ]
  return (
    <section className="house">
      <div className="houseHero">
        <img
          {...roomSources(image)}
          sizes="(max-width: 760px) 92vw, 560px"
          alt={item?.v.name[lang] ?? T('ركن القراءة', 'Reading nook')}
        />
        <div>
          <small>{T('تأثيث منزلي · محلي فقط', 'Home furnishing · Local only')}</small>
          <h1>{T('خطة البيت', 'Home plan')}</h1>
          {item ? (
            <>
              <b>
                {item.v.name[lang]} · {materials[item.v.m][lang]}
              </b>
              <p>
                {size(item.v)} · {money(item.v.price)}
              </p>
            </>
          ) : (
            <p>
              {T(
                'ابدأ بتصميم محفوظ وأضف غرفة لكل مساحة.',
                'Start with a saved design and add a room for each space.',
              )}
            </p>
          )}
          <div className="houseSamples">
            {current.slice(0, 6).map(({ v, i, slot }) => (
              <button key={slot.uid} aria-pressed={item?.i === i} onClick={() => focus(slot.uid)}>
                <img src={'/p' + model(v) + '.webp'} alt={v.name[lang] + ' ' + N(i + 1)} />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="actions houseTabs">
        {tabs.map(([path, title]) => (
          <button
            key={path}
            className={path === 'packing' ? 'hpPacking' : undefined}
            disabled={!!draft || busy || !!review}
            aria-current={(route ?? '') === path ? 'page' : undefined}
            onClick={() => nav('/home-plan' + (path ? '/' + path : ''))}
          >
            {title}
          </button>
        ))}
        <button
          className="hpEntry"
          disabled={!!draft || busy || !!review}
          onClick={() => {
            nav('/entry-check')
            history.replaceState({ ...history.state, entryRoom: room?.id }, '')
          }}
        >
          {T('فحص المداخل', 'Entry check')}
        </button>
      </div>
      <div className="actions roomsRow">
        {view.rooms.map((r) => (
          <button
            key={r.id}
            aria-pressed={r.id === room.id}
            disabled={!!draft}
            onClick={() => {
              pick(r.id)
              add(false)
              say('')
            }}
          >
            <bdi>{r.name}</bdi>
            <span className="hpRoomCount" aria-label={T('عدد القطع', 'Pieces')}>{N(r.slots.length)}</span>
          </button>
        ))}
        {!route && !!h.rooms.length && !draft && (
          <button className="hpNew" onClick={() => add(true)}>
            {T('＋ غرفة', '＋ Room')}
          </button>
        )}
      </div>
      <div className="houseTotals">
        {[
          [T('قطع الآن', 'Goods now'), totals.goods],
          [T('الشحن', 'Shipping'), totals.shipping],
          [T('الخصم', 'Discount'), totals.discount],
          [T('تكلفة الوصول', 'Delivered cost'), totals.total],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            {money(Number(value))}
          </div>
        ))}
      </div>
      <p className="hpNote">
        {T('ميزانية القطع للبيت', 'Home furniture budget')} ·{' '}
        {totals.budget === null || !room ? T('غير مكتملة', 'Not set for all rooms') : money(totals.budget)}{' '}
        {totals.budget !== null && !!room && (
          <>
            {' '}
            · {T('بعد قطع الآن', 'After current goods')} {money(totals.budget - totals.goods)}
          </>
        )}
      </p>
      {draft && (
        <div className="hpPreview">
          {route === 'arrival' && <p>{impact}</p>}
          <b>{T('معاينة قبل الحفظ', 'Preview before saving')}</b>
          {h.rooms
            .filter((r) => !draft.rooms.some((x) => x.id === r.id))
            .map((r) => (
              <p key={r.id}>
                {T('استبعاد', 'Exclude')} · {r.name}
              </p>
            ))}
          {before && !route && before.id === selected && (
            <p>
              {name(before)} ({before.plan.w} × {before.plan.d}) → {name(room)} ({room.plan.w} × {room.plan.d}
              )
            </p>
          )}
          {diff?.variants
            .filter((v) => v.delta || v.moved)
            .map(({ v, counts }) => (
              <small key={v.id}>
                {v.name[lang]} · {size(v)} · {counts.join(' → ')}
              </small>
            ))}
          {old.goods !== totals.goods && (
            <small>
              {T('قطع الآن', 'Goods now')} {money(old.goods)} → {money(totals.goods)}
            </small>
          )}
          {old.shipping !== totals.shipping && (
            <small>
              {T('الشحن', 'Shipping')} {money(old.shipping)} → {money(totals.shipping)}
            </small>
          )}
          {old.discount !== totals.discount && (
            <small>
              {T('الخصم', 'Discount')} {money(old.discount)} → {money(totals.discount)}
            </small>
          )}
          <div>
            {T('تكلفة الوصول', 'Delivered cost')} {money(old.total)} → {money(totals.total)} · Δ{' '}
            {money(totals.total - old.total)}
          </div>
          {actions}
        </div>
      )}
      {conflict && (
        <div role="alert" className="hpConflict">
          {T('تغيّرت نسخة أخرى. لم نكتب شيئًا.', 'Another version changed. Nothing written.')}
          {[s, conflict].map((data, i) => (
            <p key={i}>
              {i ? T('الأحدث', 'Latest') : T('هنا', 'Here')} · v{data.home?.revision ?? 0} ·{' '}
              {data.home?.rooms
                .map((r) => r.name + ' ' + r.version.slice(0, 5) + ' (' + r.plan.w + ' × ' + r.plan.d + ')')
                .join(' / ')}{' '}
              · {money(cost(data, data.home ?? empty).total)} ·{' '}
              {data.db
                .filter((v) => rows.some((x) => v.id === x.v.id))
                .map((v) => v.name[lang] + ' × ' + N(v.stock))
                .join(' / ')}{' '}
              · {T('السلة', 'Bag')} {Object.values(data.cart).reduce((a, b) => a + b, 0)}
            </p>
          ))}
          {draft && (
            <p>
              {T('المعاينة غير المحفوظة', 'Unsaved preview')} · {draft.rooms.map((r) => r.name).join(' / ')} ·{' '}
              {money(totals.total)}
            </p>
          )}
          <button onClick={() => location.reload()}>
            {T('تحميل الأحدث للمراجعة', 'Reload latest to review')}
          </button>
        </div>
      )}
      <div className="hpMessage" aria-live="polite">
        {message}
      </div>
      {!draft && !review && actions}
      {room && (
        <details className="hpMakers">
          <summary>{T('حسب الصانع · الشحن والخصم', 'By maker · shipping and discount')}</summary>
          {totals.parts.map((p) => (
            <div className="hpLine" key={p.s}>
              <b>{shops[p.s][lang]}</b>
              <span>
                {T('شحن', 'Shipping')} {money(p.shipping)} · {T('خصم', 'Discount')} {money(p.cut)}
              </span>
              {money(p.total)}
            </div>
          ))}
          <small>
            {s.coupon ? T('قسائم السلة مفعّلة', 'Bag coupons on') : T('القسائم غير مفعّلة', 'Coupons off')}
          </small>
        </details>
      )}
      {purchasing && (
        <section className="hpShop">
          <h2>{T('احتياج البيت الآن', 'Needed now')}</h2>
          <p>
            {T(
              'نحتسب كل وحدة بالسلة مرة واحدة. توزيع البيت مستقل عن التصميم الأصلي.',
              'Each bag unit counts once. Home assignments are independent of the original design.',
            )}
          </p>
          {receipts.some(
            (u) =>
              !u.source &&
              u.status !== 'returned' &&
              rows.some((x) => x.phase === 'now' && x.v.id === u.v.id),
          ) && (
            <button className="hpWarn" onClick={() => nav('/home-plan/arrival')}>
              {T(
                'وحدات مطابقة في الطلبات. راجع الاستلام قبل الشراء مجددًا.',
                'Matching units in orders. Review arrival before buying again.',
              )}
            </button>
          )}
          {order.pieces.map(({ room: r, i, v, slot, phase, covered, unit: receiptUnit }) => (
            <div className="hpLine" key={slot.uid}>
              <button className="hpLocate" onClick={() => show(r, i)}>
                <img src={'/p' + model(v) + '.webp'} alt="" />
                <span>
                  {r.name} · {N(i + 1)} · {v.name[lang]}
                  <small>
                    {size(v)} · {money(v.price)}
                  </small>
                </span>
              </button>
              <span>
                {slot.receipt && <small>{stateNames[receiptUnit?.status ?? '']}</small>}
                {phase === 'now' ? (covered ? T('في السلة', 'In bag') : T('ناقص', 'Missing')) : phases[phase]}
              </span>
              <select
                className="hpPhase"
                aria-label={r.name + ' ' + N(i + 1)}
                disabled={busy || !!review || (!!slot.receipt && receiptUnit?.status !== 'returned')}
                value={phase}
                onChange={(e) => {
                  preview(phaseChange(view, slot.uid, e.target.value as typeof phase, s))
                  scrollPreview()
                  say('')
                }}
              >
                {Object.entries(phases).map(([step, label]) => (
                  <option key={step} value={step}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {actual.blocked.map((v) => {
            const x = rows.find((x) => x.v.id === v.id)
            return (
              <button className="hpWarn" key={v.id} onClick={() => (x ? show(x.room, x.i) : nav('/cart'))}>
                {v.name[lang]} · {T('راجع المخزون', 'Check stock')} {N(v.stock)}
              </button>
            )
          })}
          <div className="hpReceipt">
            <b>
              {T('الناقص', 'Missing')} · {N(count)}
            </b>
            <p>
              {T('السلة قبل وبعد', 'Bag before and after')} {money(actual.before)} → {money(actual.total)} · +
              {money(actual.increase)}
            </p>
            {review &&
              actual.makers.map((m) => (
                <small key={m.maker}>
                  {shops[m.maker][lang]} · {T('شحن إضافي', 'Extra delivery')} {money(m.shipping)} ·{' '}
                  {T('فرق الخصم', 'Discount change')} {money(m.discount)}
                </small>
              ))}
            <div className="actions">
              {review ? (
                <>
                  <button disabled={busy || !!conflict} className="primary hpConfirm" onClick={buy}>
                    {T('تأكيد إضافة الناقص', 'Confirm missing units')}
                  </button>
                  <button disabled={busy} onClick={() => reviewBag(undefined)}>
                    {T('إلغاء', 'Cancel')}
                  </button>
                </>
              ) : (
                <button
                  className="primary hpReview"
                  disabled={!allowed || busy || !!draft || !!conflict}
                  onClick={() => reviewBag(order.token)}
                >
                  {T('مراجعة إضافة الناقص', 'Review missing units')}
                </button>
              )}
              <button onClick={() => nav('/cart')}>{T('السلة', 'Bag')}</button>
            </div>
          </div>
        </section>
      )}
      {!room && route && (
        <button onClick={() => nav('/home-plan')}>{T('أضف غرفة أولًا', 'Add a room first')}</button>
      )}
      {!route && !draft && (
        <small>
          {T(
            'اختر تصميمًا محفوظًا لإضافة غرفة أو لتحديث النسخة الحالية. أسماء الغرف وتوزيعها محلية ولا تُستعاد من السحابة.',
            'Select a saved design to add or refresh a room. Room names and allocations are local and excluded from cloud restore.',
          )}
        </small>
      )}
      {!route && !draft && (
        <form
          key={adding ? 'new' : (room?.version ?? 'empty')}
          className="hpForm"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            try {
              const next = linkRoom(
                s,
                h,
                String(f.get('room')),
                Number(f.get('design')),
                adding ? undefined : room?.id,
              )
              pick(adding || !room ? next.rooms.at(-1)!.id : room.id)
              preview(next)
              scrollPreview()
              say('')
            } catch (error) {
              if (error instanceof PlacementError) {
                block(error)
                pick(error.room.id)
                focus(error.room.slots[error.index].uid)
                preview(error.plan)
                say('')
                scrollPreview()
                return
              }
              reveal('.hpMessage')
              say(
                T(
                  'تحقق من الاسم ووجود قطع وعدم تكرار إيصال.',
                  'Check room name, design contents and duplicate receipts.',
                ),
              )
            }
          }}
        >
          <label>
            {T('اسم الغرفة', 'Room name')}
            <input name="room" dir="auto" required maxLength={50} defaultValue={adding ? '' : room?.name} />
          </label>
          <label>
            {T('التصميم النشط', 'Active design')}
            <select
              name="design"
              defaultValue={
                room && !adding
                  ? s.designs.findIndex((d) => d.name === room.source)
                  : s.designs.length
                    ? 0
                    : -1
              }
            >
              <option value="-1" disabled={!s.plan.items.length}>
                {T('المخطط المحفوظ', 'Saved plan')}
              </option>
              {s.designs.map((d, i) => (
                <option value={i} key={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" disabled={!s.designs.length && !s.plan.items.length}>
            {T('معاينة', 'Preview')}
          </button>
          {!adding && room && (
            <button
              type="button"
              onClick={() => {
                preview({ ...h, rooms: h.rooms.filter((r) => r.id !== room.id) })
                scrollPreview()
              }}
            >
              {T('استبعاد الغرفة', 'Exclude room')}
            </button>
          )}
          {adding && (
            <button type="button" onClick={() => add(false)}>
              {T('إلغاء', 'Cancel')}
            </button>
          )}
          <button type="button" onClick={() => nav('/studio')}>
            {T('فتح المخطط', 'Room planner')}
          </button>
        </form>
      )}
      {route === 'arrival' && room && !draft && (
        <section className="hpArrival">
          <h2>{T('توزيع الوحدات المستلمة', 'Allocate delivered units')}</h2>
          <p>
            {T(
              'نربط وحدة واحدة بمكان مطابق. فحص الباب والمقاس تقريبي ولا يغيّر الطلب.',
              'Match one unit to a planned spot. Size and door checks are approximate. Order history stays unchanged.',
            )}
          </p>
          {!chosen && (
            <p>
              {T(
                'لا إيصالات بعد. أكمل طلبًا تجريبيًا من السلة.',
                'No receipts yet. Complete a demo order in the bag.',
              )}
            </p>
          )}
          {chosen && (
            <>
              <label className="hpChoice">
                {T('الإيصال والقطعة والوحدة', 'Receipt, piece and unit')}
                <select
                  className="hpUnit"
                  value={chosen.key}
                  onChange={(e) => {
                    choose(e.target.value)
                    target('')
                    say('')
                  }}
                >
                  {receipts.map((u) => (
                    <option key={u.key} value={u.key}>
                      #{u.order} · {T('وحدة', 'Unit')} {N(u.unit)} · {u.v.name[lang]} ({u.v.w} × {u.v.d}) ·{' '}
                      {stateNames[u.status]} · {u.source?.room.name ?? u.other ?? '—'}
                    </option>
                  ))}
                </select>
              </label>
              <div className="hpLine">
                <button onClick={() => nav('/orders/' + chosen.order)}>
                  {T('عرض الطلب', 'View order')} #{chosen.order}
                </button>
                {chosen.source && (
                  <button onClick={() => show(chosen.source!.room, chosen.source!.i)}>
                    {chosen.source.room.name} · {N(chosen.source.i + 1)}
                  </button>
                )}
                <strong>{stateNames[chosen.status]}</strong>
              </div>
              {chosen.canMove ? (
                <form
                  className="hpForm"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const x = rows.find((row) => row.slot.uid === destination)
                    if (!x) return
                    const result = moveUnit(s, h, chosen.key, destination)
                    pick(x.room.id)
                    focus(x.slot.uid)
                    if (!result.next) {
                      say(
                        result.error === 'door'
                          ? T('الموضع يعوق فتح الباب', 'Door swing obstructed')
                          : result.error === 'size'
                            ? T('المقاس أو القطعة غير مطابق', 'Piece or size mismatch')
                            : result.error === 'overlap'
                              ? T('تداخل مع الأثاث', 'Furniture overlaps')
                              : T('الوحدة مملوكة أو مرتبطة بالفعل', 'Already owned or linked'),
                      )
                      return
                    }
                    describe(
                      '#' +
                        chosen.order +
                        ' · ' +
                        chosen.v.name[lang] +
                        ' · ' +
                        N(chosen.unit) +
                        ' · ' +
                        (chosen.source?.room.name ?? '—') +
                        ' → ' +
                        x.room.name +
                        ' · ' +
                        T('الناقص', 'Missing') +
                        ' ' +
                        N(count) +
                        ' → ' +
                        N(purchase(s, result.next).review.count),
                    )
                    say('')
                    preview(result.next)
                    scrollPreview()
                  }}
                >
                  <label>
                    {T('الغرفة والموقع', 'Room and position')}
                    <select
                      className="hpTarget"
                      required
                      value={destination}
                      onChange={(e) => {
                        target(e.target.value)
                        say('')
                      }}
                    >
                      <option value="">{T('اختر موضعًا', 'Choose a spot')}</option>
                      {rows.map((x) => (
                        <option key={x.slot.uid} value={x.slot.uid}>
                          {x.room.name} · {N(x.i + 1)} · {x.v.name[lang]} ({x.v.w} × {x.v.d}) ·{' '}
                          {phases[x.phase]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="primary hpMove">{T('فحص ومعاينة', 'Check and preview')}</button>
                </form>
              ) : (
                <p>
                  {chosen.other && !chosen.source
                    ? T('مرتبط بخطة تصميم أخرى', 'Linked to another design schedule')
                    : T('الوحدات المستلمة فقط متاحة للنقل.', 'Only delivered units may be moved.')}
                </p>
              )}
              {destination && message && (
                <button
                  onClick={() => {
                    const x = rows.find((r) => r.slot.uid === destination)
                    if (x) show(x.room, x.i)
                  }}
                >
                  {message} · {T('الموقع', 'Show spot')}
                </button>
              )}
            </>
          )}
        </section>
      )}
      {room && (
        <div className="hpRoom">
          <div>
            <h2>
              <bdi>{room.name}</bdi>
            </h2>
            <p>
              {name(room)} · {room.plan.w} × {room.plan.d} {T('سم', 'cm')} · {T('إصدار', 'Version')}{' '}
              <bdi>{room.version.slice(0, 5)}</bdi>
            </p>
            <div className="houseMap" dir="ltr" style={{ aspectRatio: room.plan.w + '/' + room.plan.d }}>
              {room.plan.openings?.map((o, i) => {
                const f = openingFrame(room.plan, o)
                return (
                  <span
                    key={i}
                    style={{
                      position: 'absolute',
                      background: o.kind === 'door' ? 'var(--red)' : 'var(--green)',
                      [o.wall]: 0,
                      ...(f.horizontal
                        ? {
                            left: (o.offset / room.plan.w) * 100 + '%',
                            width: (o.width / room.plan.w) * 100 + '%',
                            height: 5,
                          }
                        : {
                            top: (o.offset / room.plan.d) * 100 + '%',
                            height: (o.width / room.plan.d) * 100 + '%',
                            width: 5,
                          }),
                    }}
                  />
                )
              })}
              {current.map(({ i, slot, v }) => {
                const t = room.plan.items[i],
                  b = box(t, s.db)
                return (
                  <button
                    key={slot.uid}
                    aria-label={v.name[lang] + ' ' + N(i + 1)}
                    aria-pressed={item?.i === i}
                    onClick={() => focus(slot.uid)}
                    style={{
                      left: (t.x / room.plan.w) * 100 + '%',
                      top: (t.z / room.plan.d) * 100 + '%',
                      width: (b.w / room.plan.w) * 100 + '%',
                      height: (b.d / room.plan.d) * 100 + '%',
                    }}
                  >
                    {N(i + 1)}
                  </button>
                )
              })}
            </div>
            <small>{T('مسقط تقريبي · الأحمر باب', 'Approximate layout · Red marks a door')}</small>
          </div>
          <div>
            {current.map(({ v, i, slot, phase }) => (
              <button
                className="hpPiece"
                key={slot.uid}
                aria-pressed={item?.i === i}
                onClick={() => show(room, i)}
              >
                <img src={'/p' + model(v) + '.webp'} alt="" />
                <span>
                  {N(i + 1)} · {v.name[lang]}
                  <small>
                    {size(v)} ·{' '}
                    {phase === 'owned'
                      ? T('عندي', 'Owned')
                      : phase === 'later'
                        ? T('لاحقًا', 'Later')
                        : T('الآن', 'Now')}
                  </small>
                  <em>{alert(room, i)}</em>
                </span>
                {money(v.price)}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
