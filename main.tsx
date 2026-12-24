import type { Side } from './gaps'
import type { StudioTools } from './StudioKit'
import './gaps.css'
import { mountCloud } from './cloud/client.ts'
import { snapshot } from './snapshot.ts'
import { currentSnapshot, replaceLocal } from './store.ts'
import { migrate } from './domain.ts'
import { RefreshBag, Stages } from './StageEntry'
import { roomSources } from './roomImages'
import './bagDelta.css'
import './stages.css'
import './delivery.css'
import './shipping.css'
// Keep shared selectors in their original cascade even when routes load out of order.
import './compareDesigns.css'
import './trial.css'
import { boardBag } from './domain'

import './unitReturn.css'
import { retained, pendingReview } from './returns'
import React, { useState, useReducer, useEffect, useRef, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import {
  Heart,
  ArrowLeftRight,
  ShoppingBag,
  UserRound,
  Armchair,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  X,
  ArrowLeft,
  ArrowRight,
  Scan,
  Expand,
  RotateCw,
  Trash2,
  Undo2,
  Share2,
  Box,
  LayoutGrid,
  Globe,
  Search,
  Minus,
  MoveUp,
  MoveDown,
  MoveLeft,
  MoveRight,
  Bookmark,
  Scale,
  Truck,
  Ruler,
  SlidersHorizontal,
} from 'lucide-react'
import {
  rooms,
  composeRoom,
  model,
  saveDesign,
  published,
  shops,
  materials,
  pins,
  steps,
  key,
  box,
  fit,
  overlap,
  quote,
  sum,
  initial,
  confirmOrder,
  empty,
  type Item,
  type Plan,
  type State,
  type Order,
  type Shipment,
} from './domain'
import { load, save, updateInventory, updateBag } from './store'
import './inventory.css'
import { applyCounts, countLine, matches } from './inventory'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/noto-naskh-arabic/700.css'
import './fonts.css'
import './style.css'
import './furnish.css'
import './readability.css'
import './room3d.css'
import './shop.css'
import './welcome.css'
import { validOpenings, obstructions, blocksDoor } from './domain'
import { light, productPhoto } from './productImage'
import { finds, kindOf, kinds } from './catalogSearch'
import { arrivalDays, cities, slots, type Arrival } from './arrival'
import { movePiece } from './drag'
import { rememberView, startsIn3d } from './viewMode'

// Resolve only the direct link alongside local storage. Other screens stay lazy.
const [, rootPage, subpage] = location.pathname.split('/')
const firstPage = rootPage === 'home-plan' && subpage === 'packing' ? 'home-plan/packing' : rootPage
const initialScreens: Promise<void>[] = []
function screen<P extends object>(page: string, fetchPage: () => Promise<React.ComponentType<P>>) {
  const loadPage = () => fetchPage().catch(() => function Retry() {
    return <button onClick={() => location.reload()}>{s.en ? 'Retry' : 'إعادة المحاولة'}</button>
  })
  if (page !== firstPage) return lazy(async () => ({ default: await loadPage() }))

  let Page: React.ComponentType<P>
  initialScreens.push(loadPage().then(component => { Page = component }))
  return (props: P) => <Page {...props} />
}

const Welcome = screen('', () => import('./Welcome').then(m => m.default))
const CompareDesigns = screen('designs', () => import('./CompareDesigns').then(m => m.CompareDesigns))
const Furnish = screen('boards', () => import('./Furnish').then(m => m.Furnish))
const RoomBudget = screen('room-budget', () => import('./RoomBudget').then(m => m.RoomBudget))
const Returns = screen('orders', () => import('./ReturnPanel').then(m => m.Returns))
const Inventory = screen('inventory', () => import('./Stocktake').then(m => m.Inventory))
const NewProduct = screen('seller', () => import('./Products').then(m => m.NewProduct))
const Queue = screen('admin', () => import('./Products').then(m => m.Queue))
const PinEditor = screen('admin', () => import('./PinEditor').then(m => m.PinEditor))
const Packing = screen('home-plan/packing', () => import('./PackingView').then(m => m.Packing))
const Studio = screen('studio', () => import('./StudioKit').then(m => m.StudioKit))
const EntryCheck = screen('entry-check', () => import('./EntryCheckView').then(m => m.EntryCheck))
const HomePlan = screen('home-plan', () => import('./HouseView').then(m => m.default))
// A failed download reports back so the planner can return to the 2D plan.
const fetchPreview = () => import('./Preview')
// Three.js is large, so it is fetched on the way to the planner and never on an ordinary shop page.
let warmed = false
function warmRoom() {
  if (warmed || !startsIn3d()) return
  warmed = true
  void fetchPreview().catch(() => (warmed = false))
}
const FitCheck = lazy(() => import('./FitCheck'))
const Preview = lazy(() =>
  fetchPreview().catch(() => ({
    default: ({ fallback }: { fallback: () => void }) => {
      useEffect(fallback, [])
      return null
    },
  })) as ReturnType<typeof fetchPreview>,
)
let s: State,
  broken = false
function Photo({ src, ...props }: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [fail, set] = useState(false)
  return fail ? (
    <button
      className="photoRetry"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        set(false)
      }}
    >
      {s.en ? 'Retry' : 'أعد التحميل'}
    </button>
  ) : (
    <img
      {...props}
      src={src}
      onError={(e) => {
        const image = e.currentTarget
        if (image.srcset && image.currentSrc !== image.src) image.removeAttribute('srcset')
        else set(true)
      }}
    />
  )
}
// Native lazy images can still start several screens below the viewport.
// Reserve the same 3:2 space, then let the browser choose a source near the fold.
function GalleryPhoto(props: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [near, setNear] = useState(() => !('IntersectionObserver' in window))
  const slot = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (near) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true)
      },
      { rootMargin: '220px 0px' },
    )
    observer.observe(slot.current!)
    return () => observer.disconnect()
  }, [near])
  if (!near) return <span aria-hidden="true" ref={slot} style={{ display: 'block', aspectRatio: '3 / 2' }} />
  return <Photo loading="lazy" fetchPriority="low" {...props} />
}
function Dialog({
  children,
  close,
  title,
  style,
}: {
  children: React.ReactNode
  close: () => void
  title: string
  style?: React.CSSProperties
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!,
      el = document.activeElement as HTMLElement
    d.showModal()
    d.querySelector<HTMLInputElement>('.saveForm input, .collectionForm input')?.focus()
    return () => {
      d.close()
      if (el?.isConnected && !document.querySelector('dialog[open]')) {
        el.focus({ preventScroll: true })
        if (el !== document.body) el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
    }
  }, [])
  return (
    <dialog
      style={style}
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="pad">
        <div className="row">
          <h2>{title}</h2>
          <button className="icon" aria-label={s.en ? 'Close' : 'إغلاق'} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
// Keep the shared toolbar mounted once, outside the scrolling product grid.
function CloudSlot({ label }: { label: string }) {
  const slot = useRef<HTMLSpanElement>(null)
  React.useLayoutEffect(() => {
    const host = document.getElementById('labs-cloud')
    const launch = host?.shadowRoot?.getElementById('launch')
    if (!host || !launch || !slot.current) return
    if (host.parentElement !== slot.current) slot.current.append(host)
    launch.setAttribute('part', 'launcher')
    launch.setAttribute('aria-label', label)
    launch.setAttribute('aria-haspopup', 'dialog')
    launch.title = label
    const dialog = host.shadowRoot?.querySelector('dialog')
    if (dialog) dialog.setAttribute('aria-label', label)
  }, [label])
  return <span ref={slot} />
}

function App() {
  const [, render] = useReducer((i) => i + 1, 0)
  const [stageIndex, stageAt] = useState(-1)
  const [path, setPath] = useState(location.pathname),
    [marked, mark] = useState<number | null>(null),
    [pin, select] = useState<number | null>(null),
    [modal, show] = useState(''),
    [toast, tell] = useState<{ text: string; go?: [label: string, path: string] } | null>(null),
    [kind, sortKind] = useState(-1),
    [seller, choose] = useState(0),
    [edit, editId] = useState(0)
  const [query, search] = useState(''),
    [room, filter] = useState(-1),
    [mat, material] = useState(-1),
    [max, price] = useState(''),
    [stock, available] = useState(false),
    [sort, orderBy] = useState(0)
  const [previewShift, setPreviewShift] = useState<object | null>(null)
  const [measuring, setMeasuring] = useState(false)
  const [side, setSide] = useState<Side>('right')
  const [target, setTarget] = useState('')
  const [sizing, setSizing] = useState(false),
    [finer, setFiner] = useState(() => {
      try {
        return sessionStorage.getItem('daar-planner-tools') === 'all'
      } catch {
        return false
      }
    })
  const [plan, setPlan] = useState(s.plan),
    [opening, selectOpening] = useState(-1),
    [undo, historyList] = useState<{ plan: Plan; idx: number; opening: number }[]>([]),
    [idx, pick] = useState(0),
    [view, setView] = useState<'2d' | '3d' | null>(null),
    [description, describe] = useState('')
  // Decided on the first visit to the planner, then whatever the shopper picks.
  const three = path.startsWith('/studio') && (view ? view === '3d' : !!(plan.items.length || plan.openings?.length) && startsIn3d())
  function mode(on: boolean, remember = true) {
    setView(on ? '3d' : '2d')
    if (remember) rememberView(on)
  }
  const scene = useRef<HTMLDivElement>(null),
    timer = useRef<number>(0)
  const en = s.en,
    L = +en,
    T = (ar: string, english: string) => (en ? english : ar),
    formats = React.useMemo(() => {
      const locale = en ? 'en-US' : 'ar-SA'
      const sar = (minimumFractionDigits: number) =>
        new Intl.NumberFormat(locale, { style: 'currency', currency: 'SAR', minimumFractionDigits })
      return { number: new Intl.NumberFormat(locale), whole: sar(0), fraction: sar(2) }
    }, [en]),
    N = formats.number.format,
    money = (n: number) => (
      <bdi>{(n % 100 ? formats.fraction : formats.whole).format(n / 100)}</bdi>
    ),
    cm = T('سم', 'cm'),
    size = (v: Item) => (
      <bdi dir="ltr">
        {N(v.w)} × {N(v.d)} × {N(v.h)} {cm}
      </bdi>
    )
  const { db, stores } = s
  useEffect(() => {
    if (pin === null) return
    const update = () => render()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [pin])
  const [, page, param] = path.split('/'),
    id = Number(param) || 0,
    r = page === 'rooms' && rooms[id] ? id : 0
  // A preview belongs to one edit context. Even undoing to an earlier plan requires fresh confirmation.
  const shiftContext = React.useMemo(
    () => ({}),
    [plan, idx, side, target, three, opening, measuring, path, db],
  )
  const nav = (p: string, push = true) => {
    stageAt(-1)
    if (push) {
      history.replaceState({ ...history.state, y: Math.round(scrollY) }, '')
      history.pushState(null, '', p)
    }
    tell(null)
    selectOpening(-1)
    setPath(p)
    mark(null)
    select(null)
    show('')
    if (push) window.scrollTo(0, 0)
  }
  useEffect(() => {
    // Going back returns to the same place in a long list.
    history.scrollRestoration = 'manual'
    let kept = 0
    const keep = () => {
      clearTimeout(kept)
      kept = window.setTimeout(() => history.replaceState({ ...history.state, y: Math.round(scrollY) }, ''), 120)
    }
    const back = (e: PopStateEvent) => {
      clearTimeout(kept)
      nav(location.pathname, false)
      const y = e.state?.y ?? 0
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)))
    }
    window.addEventListener('scroll', keep, { passive: true })
    window.addEventListener('popstate', back)
    if (history.state?.y) window.scrollTo(0, history.state.y)
    return () => {
      clearTimeout(kept)
      window.removeEventListener('scroll', keep)
      window.removeEventListener('popstate', back)
    }
  }, [])
  useEffect(() => {
    document.documentElement.lang = en ? 'en' : 'ar'
    document.documentElement.dir = en ? 'ltr' : 'rtl'
    try {
      // Lets index.html paint the front page in the right language next time.
      localStorage.setItem('daar-lang', en ? 'en' : 'ar')
    } catch {
      // Arabic is painted first.
    }
    document.title = 'دَار | ' + (document.querySelector('h1')?.textContent || 'DAAR')
  }, [path, en])
  function notify(text: string, go?: [label: string, path: string]) {
    tell({ text, go })
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tell(null), go ? 5000 : 3200)
  }
  function commit(msg = '', go?: [label: string, path: string]) {
    save(
      s,
      () => {
        broken = true
        render()
      },
      () => {
        if (msg) notify(msg, go)
      },
    )
    render()
  }
  const link = (p: string, label: React.ReactNode, cls = '') => (
    <a
      className={cls}
      href={p}
      onClick={(e) => {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault()
          nav(p)
        }
      }}
    >
      {label}
    </a>
  )
  const icon = (name: string, child: React.ReactNode, fn: () => void, on = false, isToggle = false) => (
    <button className={'icon ' + (on ? 'on' : '')} aria-label={name} title={name} aria-pressed={isToggle ? on : undefined} onClick={fn}>
      {child}
    </button>
  )
  function toggle(a: number[], i: number, subject?: string) {
    if (a.includes(i)) a.splice(a.indexOf(i), 1)
    else a.push(i)
    const result = a.includes(i) ? T('تم الحفظ', 'Saved') : T('أُزيل من المحفوظات', 'Removed from saved')
    commit(subject ? subject + ' · ' + result : '')
  }
  const arrow = en ? <ArrowRight /> : <ArrowLeft />,
    studio = T('مخطط الغرفة', 'Room planner'),
    discover = T('استكشف', 'Discover'),
    cart = T('السلة', 'Bag'),
    me = T('حسابي', 'Account'),
    home = T('الغرف', 'Rooms'),
    demo = T('متجر تجريبي', 'Demo store'),
    sold = T('غير متاح', 'Unavailable'),
    none = T('لا توجد عناصر بعد', 'Nothing here yet'),
    saved = T('المحفوظات', 'Saved'),
    compare = T('المقارنة', 'Compare'),
    sellerText = T('لوحة الصانع', 'Seller'),
    admin = T('الإشراف', 'Admin'),
    sim = T('محاكاة الأدوار', 'Role simulation'),
    add = T('أضف للمخطط', 'Add to plan'),
    added = T('في المخطط', 'In plan'),
    stockError = T('الكمية غير متاحة. عدّل السلة للمتابعة.', 'Insufficient stock. Update your bag.'),
    saveText = T('حفظ', 'Save')
  const photo = (v: Item, large = false) => (
    <Photo
      loading={large ? 'eager' : 'lazy'}
      fetchPriority={large ? 'high' : undefined}
      decoding="async"
      {...productPhoto(s, v, large)}
      alt={v.name[L]}
    />
  )
  const visible = (v: Item) => published(s, v)
  const count = Object.values(s.cart).reduce((a, b) => a + b, 0)
  const inBag = (v: Item) => s.cart[key(v)] || 0
  function bag(items: Item[], go = false) {
    const next = { ...s.cart }
    for (const v of items) {
      const k = key(v)
      next[k] = (next[k] || 0) + 1
      if (!visible(v) || next[k] > v.stock) return notify(stockError)
    }
    s.cart = next
    if (go) nav('/cart')
    if (go || page === 'cart') commit()
    else
      commit(items.length > 1 ? T('أضيفت القطع للسلة', 'Pieces added to bag') : items[0].name[L] + ' · ' + T('أضيفت للسلة', 'Added to bag'), [
        T('عرض السلة', 'View bag'),
        '/cart',
      ])
  }
  function change(p: Plan, index = idx) {
    if (!validOpenings(p))
      return notify(
        T(
          'راجع حدود الجدار وتداخل الفتحات. أقل عرض ٢٠ سم.',
          'Check wall limits and overlapping openings. Minimum width is 20 cm.',
        ),
      )
    const items = p.items.map((t) => fit(t, p, db))
    if (items.some((t) => !t)) {
      notify(T('القطعة أكبر من مساحة الغرفة', 'Item exceeds room dimensions'))
      return
    }
    historyList([...undo.slice(-29), { plan, idx, opening }])
    setPlan({ ...p, items: items as Plan['items'] })
    pick(index)
  }
  function place(v: Item) {
    let t = { id: v.id, x: 0, z: 0, a: 0 }
    if (!fit(t, plan, db)) return notify(T('القطعة أكبر من مساحة الغرفة', 'Item exceeds room dimensions'))
    outer: for (let z = 30; z + v.d <= plan.d; z += 20)
      for (let x = 30; x + v.w <= plan.w; x += 20) {
        t = { ...t, x, z }
        if (
          !plan.openings?.some((o) => blocksDoor(plan, o, t, db)) &&
          !overlap({ ...plan, items: [...plan.items, t] }, db)
        )
          break outer
      }
    change({ ...plan, items: [...plan.items, t] }, plan.items.length)
    select(null)
    notify(v.name[L] + ' · ' + added)
  }
  const inPlan = (v: Item) => plan.items.some((t) => t.id === v.id)
  const planBtn = (v: Item) =>
    inPlan(v) ? (
      <button className="soft" aria-description={v.name[L] + ' · ' + studio} onClick={() => nav('/studio')}>
        <Check />
        {added}
      </button>
    ) : (
      <button aria-description={v.name[L]} onClick={() => place(v)}>
        <Plus />
        {add}
      </button>
    )
  const buy = (v: Item) => (
    <button className="primary" disabled={!visible(v) || !v.stock} onClick={() => bag([v])}>
      <ShoppingBag />
      {v.stock && visible(v) ? T('أضف للسلة', 'Add to bag') : sold}
    </button>
  )
  function furnish(n: number) {
    const replaced = plan.items.length > 0
    change({ ...composeRoom(s, n), budget: plan.budget }, 0)
    nav('/studio')
    if (replaced) notify(T('فُرشت الغرفة. زر «تراجع» يعيد مخططك السابق.', 'Room furnished. Undo brings your previous plan back.'))
  }
  const cards = (items: Item[]) =>
    items.length ? (
      <div className="grid catalog">
        {items.map((v) => (
          <article key={v.id}>
            {link(
              '/products/' + v.id,
              <>
                {photo(v)}
                <small>{shops[v.s][L]}</small>
                <div className="row">
                  <strong>{v.name[L]}</strong>
                  {money(v.price)}
                </div>
              </>,
            )}
            <div className="row">
              <button
                className="soft"
                aria-label={T('أضف للسلة', 'Add to bag') + ' · ' + v.name[L]}
                disabled={!v.stock || inBag(v) >= v.stock}
                onClick={() => bag([v])}
              >
                {inBag(v) ? <Check /> : <ShoppingBag />}
                {!v.stock ? sold : inBag(v) ? T('في السلة ', 'In bag ') + N(inBag(v)) : T('أضف للسلة', 'Add to bag')}
              </button>
              {icon(
                inPlan(v) ? added + ' · ' + v.name[L] : add + ' · ' + v.name[L],
                inPlan(v) ? <Check /> : <Box />,
                () => (inPlan(v) ? nav('/studio') : place(v)),
                inPlan(v),
              )}
              {icon(
                saveText + ' · ' + v.name[L],
                <Heart />,
                () => toggle(s.saved, v.id, v.name[L]),
                s.saved.includes(v.id),
                true,
              )}
            </div>
          </article>
        ))}
      </div>
    ) : (
      <p>{none}</p>
    )
  const roomCard = (n: number) =>
    link(
      '/rooms/' + n,
      <>
        <GalleryPhoto {...roomSources(n, true)} alt={rooms[n][L]} />
        <div className="row">
          <h3>{rooms[n][L]}</h3>
          {arrow}
        </div>
      </>,
      'roomcard',
    )
  function landing() {
    const pins = s.points
    const list = pins.slice(r * 3, r * 3 + 3).filter((t) => visible(db[t.variantId]))
    const active = list.find((t) => t.variantId === marked) ?? list[0]
    const selected = active && db[active.variantId]
    function inspect(item: Item) {
      mark(item.id)
      if (window.innerWidth <= 900) scene.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
      select(item.p)
    }
    const point = pin === null ? null : pins[pin],
      v = point && db[point.variantId],
      rect = scene.current?.getBoundingClientRect()
    const pos =
      point && rect
        ? {
            left: Math.min(
              innerWidth - 342,
              Math.max(12, rect.left + rect.width * point.u + (point.u > 0.52 ? -365 : 36)),
            ),
            top: Math.max(12, Math.min(innerHeight - 390, rect.top + rect.height * point.v - 155)),
          }
        : undefined
    const prev = () => nav('/rooms/' + ((r + rooms.length - 1) % rooms.length)),
      next = () => nav('/rooms/' + ((r + 1) % rooms.length))
    return (
      <>
        <div className="hero">
          <div className="roomPhoto">
            <div className="scene" ref={scene}>
              <Photo
                key={r}
                fetchPriority="high"
                onLoad={(event) => { event.currentTarget.dataset.ready = 'true' }}
                {...roomSources(r)}
                alt={rooms[r][L]}
              />
              {list.map(({ u, v, variantId }, i) => (
                <button
                  key={variantId}
                  className={
                    'pin ' +
                    (active?.variantId === variantId ? 'active ' : '') +
                    (inPlan(db[variantId]) ? 'chosen' : '')
                  }
                  style={{ left: u * 100 + '%', top: v * 100 + '%' }}
                  aria-label={db[variantId].name[L]}
                  aria-haspopup="dialog"
                  aria-description={T('نقطة ', 'Point ') + N(i + 1) + (inPlan(db[variantId]) ? ' · ' + added : '')}
                  aria-pressed={active?.variantId === variantId}
                  onClick={() => inspect(db[variantId])}
                >
                  <span>{inPlan(db[variantId]) ? <Check /> : N(i + 1)}</span>
                </button>
              ))}
              <div className="favorite">
                {icon(
                  T('حفظ الغرفة', 'Save room') + ' · ' + rooms[r][L],
                  <Heart />,
                  () => toggle(s.liked, r, rooms[r][L]),
                  s.liked.includes(r),
                  true,
                )}
              </div>
              <div className={r ? 'pager other' : 'pager'}>
                <h1>{rooms[r][L]}</h1>
                {icon(T('السابقة', 'Previous'), en ? <ChevronLeft /> : <ChevronRight />, prev)}
                <bdi dir="ltr">
                  {N(0)}
                  {N(r + 1)} / {N(0)}
                  {N(rooms.length)}
                </bdi>
                {icon(T('التالية', 'Next'), en ? <ChevronRight /> : <ChevronLeft />, next)}
              </div>
            </div>
            {selected && (
              <details className="pieceBar" open key={selected.id}>
                <summary>
                  <em>{N(list.indexOf(active) + 1)}</em>
                  <strong>{selected.name[L]}</strong>
                  {money(selected.price)}
                </summary>
                <div>
                  {photo(selected)}
                  <span>
                    {shops[selected.s][L]} · {materials[selected.m][L]}
                    <small>{size(selected)}</small>
                  </span>
                  <button onClick={() => inspect(selected)} aria-label={T('تفاصيل القطعة', 'View details')}>
                    {arrow}
                  </button>
                </div>
              </details>
            )}
          </div>
          <aside>
            <div className="eyebrow">{T('تسوّق الغرفة', 'Shop the room')}</div>
            <h1>{rooms[r][L]}</h1>
            <p>
              {T(
                'اضغط على الأرقام في الصورة لاكتشاف القطع.',
                'Select a number in the photo to explore each piece.',
              )}
            </p>
            <div className="items">
              {list.map(({ variantId }, i) => {
                const item = db[variantId]
                return (
                  <div key={item.id} className={'line ' + (selected?.id === item.id ? 'highlight' : '')}>
                    <button
                      className="lineinfo"
                      aria-haspopup="dialog"
                      aria-pressed={selected?.id === item.id}
                      onClick={() => inspect(item)}
                    >
                      <em>{N(i + 1)}</em>
                      {photo(item)}
                      <span>
                        <strong>{item.name[L]}</strong>
                        <small>{shops[item.s][L]}</small>
                      </span>
                    </button>
                    {money(item.price)}
                    {icon(
                      T('أضف للسلة', 'Add to bag') + ' · ' + item.name[L],
                      inBag(item) ? <Check /> : <ShoppingBag />,
                      () => bag([item]),
                      inBag(item) > 0,
                    )}
                  </div>
                )
              })}
            </div>
            <button className="primary wide compose" disabled={!list.length} onPointerEnter={warmRoom} onClick={() => furnish(r)}>
              <Armchair />
              {T('صمّم هذه الغرفة', 'Design this room')}
              {arrow}
            </button>
            <button
              className="soft wide roomSet"
              disabled={!list.length || list.some((t) => !db[t.variantId].stock)}
              onClick={() => bag(list.map((t) => db[t.variantId]))}
            >
              <ShoppingBag />
              {T('أضف قطع الغرفة للسلة', 'Add the whole room')}
              {money(list.reduce((n, t) => n + db[t.variantId].price, 0))}
            </button>
            <div className="roomLinks">
              {plan.items.length > 0 &&
                link(
                  '/studio',
                  <>
                    <Scan />
                    {T('مخططي', 'My plan')} ({N(plan.items.length)})
                  </>,
                  'textlink',
                )}
              {!!list.length &&
                link(
                  '/boards/r' + r,
                  <>
                    <LayoutGrid />
                    {T('لوحة تأثيث الغرفة', 'Room furnishing board')}
                  </>,
                  'textlink',
                )}
            </div>
          </aside>
        </div>
        <section>
          <div className="row">
            <h2>{T('غرف أخرى', 'More rooms')}</h2>
            {link(
              '/discover',
              <>
                {T('كل القطع', 'All pieces')}
                {arrow}
              </>,
              'textlink',
            )}
          </div>
          <div className="rooms">
            {s.covers
              .filter((n) => n !== r)
              .map((n) => (
                <div key={n}>{roomCard(n)}</div>
              ))}
          </div>
        </section>
        <section className="split">
          <GalleryPhoto {...light('/workshop.webp')} alt={shops[2][L]} />
          <div>
            <div className="eyebrow">{T('صانع الأسبوع', 'Maker of the week')}</div>
            <h2>{shops[2][L]}</h2>
            {link('/shops/2', T('زيارة المتجر', 'Visit shop'), 'soft')}
          </div>
        </section>
        {v && (
          <Dialog style={pos} close={() => select(null)} title={v.name[L]}>
            <div className="line focusPiece">
              {photo(v)}
              <div>
                {shops[v.s][L]}
                <small>{size(v)}</small>
                {money(v.price)}
              </div>
            </div>
            <div className="actions">
              {planBtn(v)}
              {buy(v)}
            </div>
            {link(
              '/products/' + v.id,
              <>
                {T('تفاصيل القطعة', 'View details')}
                {arrow}
              </>,
              'textlink',
            )}
          </Dialog>
        )}
      </>
    )
  }

  function planner({
    suggest, opposite, ShiftPanel, Dimension, GapGauge, gaps, PlanBoard,
    OpeningTools, OpeningEdit, Clearance, openingLabel, Swap,
  }: StudioTools) {
    const t = plan.items[idx],
      selected = t && db[t.id],
      items = plan.items.map((t) => db[t.id])
    const cost = items.reduce((a, v) => a + v.price, 0),
      balance = Number(plan.budget) - cost
    const active = plan.openings?.[opening] ? opening : -1
    const gaugeVisible = !three && active < 0 && !!selected
    const readings = gaugeVisible && measuring ? gaps(plan, idx, db) : null
    const result = readings ? suggest(plan, idx, side, +target, db) : null
    const shift = previewShift === shiftContext && result?.kind === 'move' ? result : null
    const span: [number, number] | undefined = shift
      ? shift.after[side].horizontal
        ? [t.z, t.z + box(t, db).d]
        : [t.x, t.x + box(t, db).w]
      : undefined
    const obstacle = readings?.[side].index ?? -1
    const pieceLabel = (i: number) => N(i + 1) + ' · ' + db[plan.items[i].id].name[L]
    const hits = obstructions(plan, db)
    const tools = { plan, db, en, active, select: selectOpening, change, notify, pick }
    function persist() {
      s.plan = plan
      show('')
      commit(T('حُفظ المخطط', 'Plan saved'))
    }
    function move(x: number, z: number, a = t.a) {
      if (a === t.a) {
        const next = movePiece(plan, idx, x, z, db, 0)
        if (next !== plan) change(next)
        return
      }
      change({
        ...plan,
        items: plan.items.map((q) => (q === t ? { ...q, x: Math.round(x), z: Math.round(z), a } : q)),
      })
    }
    const nudge = (dx: number, dz: number) => {
      if (t && active < 0) move(t.x + dx, t.z + dz)
    }
    const choice = (on: boolean) => (
      <button aria-pressed={three === on} onClick={() => mode(on)}>
        {on ? <Box /> : <LayoutGrid />}
        {on ? T('الغرفة 3D', '3D room') : T('المخطط 2D', '2D plan')}
      </button>
    )
    function share() {
      const desc = [
        studio + ' ' + plan.w + ' × ' + plan.d + ' ' + cm,
        ...(plan.openings ?? []).map(
          (o, i) =>
            openingLabel(plan, i, en) +
            ' · ' +
            o.width +
            ' ' +
            cm +
            ' · ' +
            T('إزاحة ', 'offset ') +
            o.offset +
            ' ' +
            cm +
            (o.kind === 'door'
              ? o.reverse
                ? T(' · مفصلة عند النهاية', ' · end hinge')
                : T(' · مفصلة عند البداية', ' · start hinge')
              : ''),
        ),
        ...plan.items.map((q) => db[q.id].name[L] + ' (' + q.x + ', ' + q.z + ') ' + q.a + '°'),
      ].join('\n')
      describe(desc)
      show('desc')
    }
    return (
      <>
        <div className="row planTitle">
          <h1>{studio}</h1>
          <button onClick={() => show('library')}>
            <Bookmark />
            {T('تصاميمي', 'My designs')} ({N(s.designs.length)})
          </button>
        </div>
        {!items.length && !plan.openings?.length && (
          <div className="roomStarts" onPointerOver={warmRoom}>
            <h2>{T('ابدأ من غرفة جاهزة', 'Start from a ready room')}</h2>
            <div>
              {rooms.map((name, n) => (
                <button key={n} onClick={() => furnish(n)}>
                  <Photo loading="lazy" {...light('/scene-' + n + '-480.webp')} alt="" />
                  {name[L]}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="split top workspace">
          <div className={'drawing' + (plan.openings?.length ? ' withOpenings' : '')}>
            <div className="viewSwitch" role="group" aria-label={T('طريقة العرض', 'View')}>
              {choice(false)}
              {choice(true)}
            </div>
            <details
              className="plannerBox"
              open={sizing || finer || active >= 0}
              onToggle={(e) => {
                if (e.currentTarget.open !== (sizing || finer || active >= 0)) setSizing(e.currentTarget.open)
              }}
            >
              <summary>
                <Ruler />
                {T('مقاس الغرفة والأبواب', 'Room size and doors')}
                <bdi dir="ltr">
                  {N(plan.w)} × {N(plan.d)} {cm}
                </bdi>
              </summary>
            <div className="actions measure">
              {(['w', 'd'] as const).map((k) => (
                <label key={k}>
                  {k === 'w' ? T('العرض', 'Width') : T('العمق', 'Depth')} ({cm})
                  <input
                    type="number"
                    min={100}
                    max={900}
                    key={plan[k]}
                    defaultValue={plan[k]}
                    onBlur={(e) => {
                      const n = Math.round(+e.target.value)
                      e.target.value = String(plan[k])
                      if (n !== plan[k] && n >= 100 && n <= 900) change({ ...plan, [k]: n })
                    }}
                  />
                </label>
              ))}
              <label>
                {T('الأرضية', 'Floor')}
                <input
                  type="color"
                  value={plan.floor}
                  onChange={(e) => change({ ...plan, floor: e.target.value })}
                />
              </label>
            </div>
            <OpeningTools {...tools} />
              {active >= 0 && <OpeningEdit {...tools} />}
            </details>
            {three ? (
              <Suspense
                fallback={<div className="viewport loading">{T('نجهّز غرفتك', 'Preparing your room')}</div>}
              >
                <Preview
                  en={en}
                  index={idx}
                  pick={(i) => {
                    selectOpening(-1)
                    pick(i)
                  }}
                  drop={change}
                  nudge={nudge}
                  plan={plan}
                  db={db}
                  fallback={() => {
                    mode(false, false)
                    notify(T('تعذّر عرض المجسم', '3D unavailable'))
                  }}
                />
              </Suspense>
            ) : (
              <PlanBoard
                plan={plan}
                shown={shift?.next}
                db={db}
                index={idx}
                active={active}
                en={en}
                pick={pick}
                selectOpening={selectOpening}
                grab={() => setPreviewShift(null)}
                place={(i, x, z) => {
                  const next = movePiece(plan, i, x, z, db)
                  if (next !== plan) change(next, i)
                }}
                nudge={nudge}
                drop={change}
              >
                {shift && (
                  <g className="gapMarker" pointerEvents="none" aria-hidden="true">
                    <rect
                      x={t.x}
                      y={t.z}
                      width={box(t, db).w}
                      height={box(t, db).d}
                      fill="none"
                      stroke="white"
                      strokeWidth="4"
                      vectorEffect="non-scaling-stroke"
                    />
                    <rect
                      x={t.x}
                      y={t.z}
                      width={box(t, db).w}
                      height={box(t, db).d}
                      fill="none"
                      stroke="#17211d"
                      strokeDasharray="5 4"
                      strokeWidth="2"
                      vectorEffect="non-scaling-stroke"
                    />
                    <Dimension span={span} g={shift.after[opposite[side]]} plan={plan} en={en} />
                  </g>
                )}
                {readings && (
                  <Dimension span={span} g={(shift?.after ?? readings)[side]} plan={plan} en={en} />
                )}
              </PlanBoard>
            )}
            <Clearance {...tools} />
            {overlap(plan, db) && (
              <p role="alert">{T('تنبيه، يوجد تداخل بين القطع', 'Warning, items overlap')}</p>
            )}
            {selected && active < 0 && (
              <div className="pieceTools">
                <span>
                  <strong>{selected.name[L]}</strong>
                  <small>{size(selected)}</small>
                </span>
                <button aria-label={T('تدوير', 'Rotate')} onClick={() => move(t.x, t.z, (t.a + 90) % 360)}>
                  <RotateCw />
                  <span>{T('تدوير', 'Rotate')}</span>
                </button>
                <button className="swapOpen" aria-label={T('بديل يناسب مساحتي وميزانيتي', 'Find a size and budget match')} onClick={() => show('swap')}>
                  <ArrowLeftRight />
                  <span>{T('بديل', 'Swap')}</span>
                </button>
                <button
                  aria-label={T('حذف', 'Remove')}
                  onClick={() => change({ ...plan, items: plan.items.filter((q) => q !== t) }, 0)}
                >
                  <Trash2 />
                  <span>{T('حذف', 'Remove')}</span>
                </button>
              </div>
            )}
            <small className="boardHint">
              {three
                ? T('اسحب القطعة لتحريكها، والأرضية لتدوير المشهد.', 'Drag a piece to move it, or the floor to orbit.')
                : active >= 0
                  ? T('كل مربع ٢٠ سم. عدّل الفتحة بالأزرار.', '20 cm grid. Use the buttons to edit the opening.')
                  : T('كل مربع ٢٠ سم. اسحب القطعة إلى مكانها.', '20 cm grid. Drag a piece into place.')}
            </small>
            <div className="actions planSave">
              <button
                disabled={!undo.length}
                onClick={() => {
                  const previous = undo.at(-1)!
                  setPlan(previous.plan)
                  historyList(undo.slice(0, -1))
                  pick(previous.idx)
                  selectOpening(previous.opening)
                }}
              >
                <Undo2 />
                {T('تراجع', 'Undo')}
              </button>
              <button className="soft" onClick={() => (hits.length ? show('blockedSave') : persist())}>
                <Check />
                {saveText}
              </button>
            </div>
            <details
              className="plannerBox"
              open={finer}
              onToggle={(e) => {
                const on = e.currentTarget.open
                if (on === finer) return
                setFiner(on)
                try {
                  sessionStorage.setItem('daar-planner-tools', on ? 'all' : 'basic')
                } catch {
                  // The choice still holds until the page reloads.
                }
              }}
            >
              <summary>
                <SlidersHorizontal />
                {T('المزيد من الأدوات', 'More tools')}
              </summary>
              {selected && active < 0 && (
                <div className="actions mover" dir="ltr">
                  {icon(T('يسار', 'Left'), <MoveLeft />, () => move(t.x - 10, t.z))}
                  {icon(T('أعلى', 'Up'), <MoveUp />, () => move(t.x, t.z - 10))}
                  {icon(T('أسفل', 'Down'), <MoveDown />, () => move(t.x, t.z + 10))}
                  {icon(T('يمين', 'Right'), <MoveRight />, () => move(t.x + 10, t.z))}
                  <bdi>
                    X {N(t.x)} / Z {N(t.z)} · {t.a}°
                  </bdi>
                </div>
              )}
            {gaugeVisible && (
              <GapGauge
                preview={!!shift}
                en={en}
                values={shift?.after ?? readings}
                side={side}
                setSide={setSide}
                open={measuring}
                toggle={() => setMeasuring(!measuring)}
                target={target}
                setTarget={setTarget}
                name={pieceLabel(idx)}
                obstacle={obstacle < 0 ? T('الجدار', 'Wall') : pieceLabel(obstacle)}
                jump={() => {
                  pick(obstacle)
                  setSide(opposite[side])
                }}
              >
                {result && readings && (
                  <ShiftPanel
                    result={result}
                    preview={!!shift}
                    side={side}
                    before={readings}
                    start={() => setPreviewShift(shiftContext)}
                    cancel={() => setPreviewShift(null)}
                    apply={(m) => {
                      setPreviewShift(null)
                      change(m.next)
                    }}
                    setTarget={setTarget}
                    label={pieceLabel}
                    door={(i) => openingLabel(plan, i, en)}
                    en={en}
                    origin={t}
                    index={idx}
                  />
                )}
              </GapGauge>
            )}
              <div className="actions">
                <button
                  disabled={!items.length && !plan.openings?.length}
                  onClick={() => show(hits.length ? 'blockedName' : 'saveAs')}
                >
                  {T('حفظ باسم', 'Save as')}
                </button>
                <button onClick={share}>
                  <Share2 />
                  {T('مشاركة الوصف', 'Share description')}
                </button>
                <button onClick={() => change(s.plan, 0)}>{T('إلغاء التعديلات', 'Discard edits')}</button>
                <button onClick={() => change(empty(), 0)}>{T('تفريغ', 'Clear')}</button>
              </div>
              <small>
                {T(
                  'المقاسات مطابقة، والأشكال تقريبية، وارتفاع الجدار المعروض ٢٧٠ سم.',
                  'Sizes match, shapes are approximate, and walls are drawn 270 cm high.',
                )}
              </small>
            </details>
          </div>
          <div>
            <h2>{T('قطع المخطط', 'Planned pieces')}</h2>
            {!items.length && (
              <p>
                {T('أضف قطعة من الغرف أو الكتالوج للبدء', 'Add a piece from a room or the catalog to begin')}
              </p>
            )}
            {items.map((v, i) => (
              <button
                key={i}
                aria-pressed={idx === i}
                className={'line wide ' + (idx === i ? 'highlight' : '')}
                onClick={() => {
                  selectOpening(-1)
                  pick(i)
                }}
              >
                {N(i + 1)}
                {photo(v)}
                <span>
                  {v.name[L]}
                  <small>{size(v)}</small>
                </span>
                {money(v.price)}
              </button>
            ))}
            <div className="actions">
              {link(
                '/discover',
                <>
                  <Plus />
                  {T('أضف قطعة', 'Add a piece')}
                </>,
                'soft',
              )}
            </div>
            <div className="budget">
              <label>
                {T('ميزانية القطع (ر.س.)', 'Furniture budget (SAR)')}
                <input
                  name="budget"
                  type="number"
                  min="0"
                  max="1000000"
                  step=".01"
                  value={plan.budget === undefined ? '' : plan.budget / 100}
                  placeholder={T('اختياري', 'Optional')}
                  onChange={(e) => {
                    const value = e.target.value
                    if (+value >= 0 && +value <= 1000000)
                      change({ ...plan, budget: value === '' ? undefined : Math.round(+value * 100) })
                  }}
                />
              </label>
              {plan.budget !== undefined && (
                <>
                  <progress value={Math.min(cost, plan.budget || 1)} max={plan.budget || 1} />
                  <strong className="row" role={balance < 0 ? 'alert' : undefined}>
                    {balance < 0 ? T('فوق الميزانية', 'Over budget') : T('المتبقي', 'Remaining')}
                    {money(Math.abs(balance))}
                  </strong>
                </>
              )}
            </div>
            {!!items.length && (
              <div className="planBuy">
                <span>
                  <small>{N(items.length)} {T('قطع', 'pieces')}</small>
                  {money(cost)}
                </span>
                <button className="primary" onClick={() => bag(items, true)}>
                  <ShoppingBag />
                  {T('أضف الكل للسلة', 'Add all to bag')}
                </button>
              </div>
            )}
            <div className="roomLinks">
              {!!items.length && link('/boards/plan', T('لوحة تأثيث المخطط', 'Plan furnishing board'), 'textlink')}
              {link('/home-plan', T('خطة البيت', 'Home plan'), 'textlink')}
              {link('/room-budget', T('تجهيز الغرفة حسب الميزانية', 'Room budget planner'), 'textlink')}
            </div>
          </div>
        </div>
        {(modal === 'blockedSave' || modal === 'blockedName') && (
          <Dialog close={() => show('')} title={T('مسار الباب معاق', 'Door swing obstructed')}>
            <div className="draft">
              <p>
                {T(
                  'بعض القطع تعوق فتح الباب وفق القياسات التقريبية. يمكنك حفظ المخطط كمسودة ومراجعته لاحقًا.',
                  'Furniture intersects the approximate door swing. Save a draft to revisit it later.',
                )}
              </p>
              {hits.map((h) => (
                <small key={h.item + '-' + h.door}>
                  {db[plan.items[h.item].id].name[L]} · {openingLabel(plan, h.door, en)}
                </small>
              ))}
              <div className="actions">
                <button
                  className="primary"
                  onClick={() => {
                    pick(hits[0].item)
                    selectOpening(-1)
                    show('')
                  }}
                >
                  {T('مراجعة العائق', 'Review obstruction')}
                </button>
                <button onClick={() => (modal === 'blockedName' ? show('saveAs') : persist())}>
                  {T('حفظ كمسودة', 'Save draft')}
                </button>
              </div>
            </div>
          </Dialog>
        )}
        {modal === 'swap' && selected && (
          <Dialog title={T('مقارنة البديل', 'Compare replacement')} close={() => show('')}>
            <Swap
              state={s}
              idx={idx}
              plan={plan}
              money={money}
              size={size}
              close={() => show('')}
              apply={(next) => {
                change(next)
                show('')
                notify(T('تحدّثت قائمة المخطط', 'Plan updated'))
              }}
            />
          </Dialog>
        )}
        {modal === 'saveAs' && (
          <Dialog title={T('حفظ باسم', 'Save as')} close={() => show('')}>
            <form
              className="saveForm"
              onSubmit={(e) => {
                e.preventDefault()
                const field = e.currentTarget.elements.namedItem('title') as HTMLInputElement
                if (!saveDesign(s, field.value, plan)) {
                  field.setCustomValidity(T('اختر اسمًا جديدًا', 'Choose a unique name'))
                  field.reportValidity()
                  return
                }
                s.plan = structuredClone(plan)
                show('')
                commit(T('حُفظ التصميم', 'Design saved'))
              }}
            >
              <label>
                {T('اسم التصميم', 'Design name')}
                <input
                  name="title"
                  dir="auto"
                  required
                  maxLength={50}
                  onChange={(e) => e.target.setCustomValidity('')}
                />
              </label>
              <button className="primary">{saveText}</button>
            </form>
          </Dialog>
        )}
        {modal === 'library' && stageIndex >= 0 && (
          <Stages
            {...{ s, T, N, money, plan }}
            index={stageIndex}
            close={() => {
              stageAt(-1)
              render()
            }}
          />
        )}
        {modal === 'library' && (
          <Dialog title={T('تصاميمي', 'My designs')} close={() => show('')}>
            {link('/home-plan',T('تأثيث البيت','Furnish home'),'textlink')}
            {!s.designs.length && (
              <p>{T('اختر «حفظ باسم» لإضافة أول تصميم.', 'Use Save as to add your first design.')}</p>
            )}
            {!!s.designs.length && (
              <button className="primary compareStart" onClick={() => nav('/designs')}>
                <Scale />
                {T('قارن تصميمين', 'Compare designs')}
              </button>
            )}
            {s.designs.map((d, i) => (
              <div key={d.name} className="line design">
                <button
                  onClick={() => {
                    change(structuredClone(d.plan), 0)
                    show('')
                  }}
                >
                  {d.plan.items.length ? photo(db[d.plan.items[0].id]) : <LayoutGrid />}
                  <span>
                    <bdi>{d.name}</bdi>
                    <small>
                      {obstructions(d.plan, db).length
                        ? T('مسودة · عائق بالباب · ', 'Draft · obstructed · ')
                        : ''}
                      {N(d.plan.items.length)} · {money(d.plan.items.reduce((a, t) => a + db[t.id].price, 0))}
                    </small>
                  </span>
                </button>
                <button className="stLaunch" onClick={() => stageAt(i)}>
                  {T('خطة التأثيث', 'Plan stages')}
                </button>
                {icon(T('حذف التصميم', 'Delete design'), <Trash2 />, () => {
                  if (confirm(T('حذف هذا التصميم؟', 'Delete this design?'))) {
                    s.designs.splice(i, 1)
                    commit()
                  }
                })}
              </div>
            ))}
          </Dialog>
        )}
        {modal === 'desc' && (
          <Dialog title={studio} close={() => show('')}>
            <textarea readOnly value={description} />
            <button
              onClick={() =>
                navigator.clipboard
                  .writeText(description)
                  .then(() => notify(T('تم النسخ', 'Copied')))
                  .catch(() => notify(T('انسخ النص يدويًا', 'Copy text manually')))
              }
            >
              {T('نسخ', 'Copy')}
            </button>
          </Dialog>
        )}
      </>
    )
  }
  const makerNotes = [
    [
      T('نسيج وتنجيد', 'Upholstery'),
      T(
        'نبدأ من ملمس القماش. نقرّب خطوط التنجيد على المقعد الصغير ونوسّعها على الأريكة لتبقى الحواف ليّنة.',
        'We start with the fabric, spacing the ribs of each seat to soften its edges.',
      ),
    ],
    [
      T('إضاءة ومعدن', 'Light and metal'),
      T(
        'نثني الصاج إلى قباب ومخاريط. فتحة واسعة فوق طاولة الفطور، وقبّة عميقة للقراءة في المساء.',
        'We shape sheet metal into wide cones for breakfast tables and deeper domes for evening reading.',
      ),
    ],
    [
      T('أثاث من الجوز', 'Walnut furniture'),
      T(
        'نتتبّع خطوط الجوز قبل أول قصّة. تظهر العروق على سطح الطاولة، ثم تتكرّر في أضلاع القاعدة وأبواب الخزانة.',
        'We follow the grain before the first cut. Lines in the tabletop echo the fluted base and the ribs of the cabinet doors.',
      ),
    ],
    [
      T('خزف وحجر', 'Ceramics and stone'),
      T(
        'نشكل الطين على الدولاب ونختار طلاءً يُظهر الانحناءة بين القاعدة والسطح. بجواره نترك الحجر مطفأً.',
        'We throw clay on the wheel and glaze the curve between base and top. The stone beside it stays matte.',
      ),
    ],
  ]
  function makers() {
    return (
      <div className="makerLinks">
        {shops.map(
          (a, i) =>
            stores[i].visible && (
              <div key={i}>
                {link(
                  '/shops/' + i,
                  <>
                    <Photo loading="lazy" {...light('/p' + [12, 17, 15, 14][i] + '.webp')} alt="" />
                    <span>
                      <strong>{a[L]}</strong>
                      <small>{makerNotes[i][0]}</small>
                    </span>
                    {arrow}
                  </>,
                  'makerLink',
                )}
              </div>
            ),
        )}
      </div>
    )
  }
  function shopPage() {
    const goods = db.filter((v) => visible(v) && v.s === id && v.id % 2 === 0)
    const scenes = [...new Set(goods.filter((v) => v.model === undefined).map((v) => Math.floor(v.p / 3)))]
    const source = id < 2 ? roomSources(id + 4) : light(id === 2 ? '/workshop.webp' : '/p14.webp')
    return (
      <div className="makerPage" key={id}>
        <div className="story">
          <Photo {...source} alt={shops[id][L]} fetchPriority="high" />
          <div>
            <div className="eyebrow">
              {T('من ورش دَار', 'DAAR makers')} · {makerNotes[id][0]}
            </div>
            <h1>{shops[id][L]}</h1>
            <p>{makerNotes[id][1]}</p>
            <div className="actions">
              <button
                className={s.follow.includes(id) ? 'soft' : 'primary'}
                onClick={() => toggle(s.follow, id)}
              >
                {s.follow.includes(id) ? <Check /> : <Plus />}
                {s.follow.includes(id) ? T('إلغاء المتابعة', 'Unfollow') : T('متابعة الصانع', 'Follow maker')}
              </button>
              {link('/discover', T('كل الصنّاع', 'All makers'), 'textlink')}
            </div>
            <div className="makerTerms">
              <small>{T('شحن المتجر', 'Shop shipping')}</small>
              {money(stores[id].shipping)}
              <small>{T('قطع متاحة للعرض', 'Listed pieces')}</small>
              {N(goods.length)}
            </div>
          </div>
        </div>
        <section>
          <div className="row">
            <h2>
              {T('من صنع', 'Made by')} {shops[id][L]}
            </h2>
            <small>{T('تشكيلة تجريبية', 'Demo collection')}</small>
          </div>
          {cards(goods)}
        </section>
        {scenes.length > 0 && (
          <section>
            <h2>{T('قطع الصانع في الغرف', 'In the rooms')}</h2>
            <div className="rooms">
              {scenes.map((n) => (
                <div key={n}>{roomCard(n)}</div>
              ))}
            </div>
          </section>
        )}
      </div>
    )
  }
  function catalogPage() {
    const matches = db
      .filter(
        (v) =>
          visible(v) &&
          !(v.id % 2) &&
          finds(v, query) &&
          (room < 0 || Math.floor(model(v) / 3) === room) &&
          (mat < 0 || v.m === mat) &&
          (!max || v.price <= +max * 100) &&
          (!stock || v.stock > 0),
      )
      .sort((a, b) => (a.price - b.price) * sort)
    const shown = kind < 0 ? matches : matches.filter((v) => kindOf(v) === kind)
    const narrowed = [room >= 0, mat >= 0, !!max, stock, sort !== 0].filter(Boolean).length
    const clear = () => {
      search('')
      sortKind(-1)
      filter(-1)
      material(-1)
      price('')
      available(false)
      orderBy(0)
    }
    return (
      <>
        <div className="row">
          <h1>{discover}</h1>
          {link('/compare', compare + ' (' + N(s.compare.length) + ')', 'soft')}
        </div>
        <input
          type="search"
          className="find"
          aria-label={T('ابحث عن قطعة أو صانع', 'Search by piece or maker')}
          placeholder={T('ابحث: كنبة، لمبة، خشب…', 'Try sofa, lamp, walnut…')}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div className="kinds" role="group" aria-label={T('نوع القطعة', 'Kind of piece')}>
          {[-1, ...kinds.keys()].map((k) => {
            const count = k < 0 ? matches.length : matches.filter((v) => kindOf(v) === k).length
            return (
              <button key={k} aria-pressed={kind === k} disabled={!count && kind !== k} onClick={() => sortKind(k)}>
                {k < 0 ? T('الكل', 'All') : kinds[k][L]}
                <span>{N(count)}</span>
              </button>
            )
          })}
        </div>
        <details className="refine">
          <summary>
            <SlidersHorizontal />
            {T('فلاتر وترتيب', 'Filters and sorting')}
            {narrowed > 0 && <em>{N(narrowed)}</em>}
          </summary>
          <div className="actions filters">
            {[
              [rooms, room, filter, home],
              [materials, mat, material, T('الخامات', 'Materials')],
            ].map(([options, value, fn, title]: any) => (
              <select key={title} aria-label={title} value={value} onChange={(e) => fn(+e.target.value)}>
                <option value="-1">{title}</option>
                {options.map((o: string[], i: number) => (
                  <option key={i} value={i}>
                    {o[L]}
                  </option>
                ))}
              </select>
            ))}
            <input
              type="number"
              inputMode="numeric"
              min="0"
              aria-label={T('الحد الأعلى للسعر بالريال', 'Maximum price in SAR')}
              placeholder={T('حتى (ر.س.)', 'Max SAR')}
              value={max}
              onChange={(e) => price(e.target.value)}
            />
            <select aria-label={T('الترتيب', 'Sort')} value={sort} onChange={(e) => orderBy(+e.target.value)}>
              <option value="0">{T('حسب الغرفة', 'Room order')}</option>
              <option value="1">{T('الأقل سعرًا', 'Price ↑')}</option>
              <option value="-1">{T('الأعلى سعرًا', 'Price ↓')}</option>
            </select>
            <label>
              <input type="checkbox" checked={stock} onChange={(e) => available(e.target.checked)} />
              {T('متوفر', 'In stock')}
            </label>
          </div>
        </details>
        <div className="row found">
          <small aria-live="polite">
            {N(shown.length)} {T('قطعة', 'pieces')}
          </small>
          {(narrowed > 0 || !!query || kind >= 0) && shown.length > 0 && (
            <button className="textlink" onClick={clear}>
              {T('مسح الكل', 'Clear all')}
            </button>
          )}
        </div>
        {shown.length ? (
          cards(shown)
        ) : (
          <div className="noResults">
            <Search />
            <h2>{T('لا توجد قطعة بهذا الوصف', 'Nothing matches')}</h2>
            <p>{T('جرّب كلمة أعمّ مثل «طاولة»، أو امسح الفلاتر.', 'Try a broader word such as table, or clear the filters.')}</p>
            <button className="primary" onClick={clear}>
              {T('لا نتائج، امسح الفلاتر', 'No results, clear filters')}
            </button>
          </div>
        )}
        <div className="journal">
          <div className="journalImage">
            {link(
              '/rooms/5',
              <Photo
                {...roomSources(5)}
                sizes="(max-width:800px) 92vw, 58vw"
                loading="lazy"
                alt={rooms[5][L]}
              />,
            )}
          </div>
          <div className="copy">
            <div className="eyebrow">{T('مختارات دَار', 'DAAR selection')}</div>
            <h2>{T('فطور على مهل', 'A slow breakfast')}</h2>
            <p>
              {T(
                'ثلاث قطع من ثلاث ورش. طاولة جوز مستديرة، وكرسي أخضر، ومعلّقة حمراء فوق فنجان القهوة.',
                'Morning light, coffee and a round table. Pair it with a green chair and red pendant from three workshops.',
              )}
            </p>
            {link(
              '/rooms/5',
              <>
                {T('تسوّق ركن الفطور', 'Shop the breakfast nook')}
                {arrow}
              </>,
              'primary',
            )}
            {link(
              '/rooms/4',
              <>
                <Photo loading="lazy" {...light('/scene-4-480.webp')} alt="" />
                <span>
                  <small>{T('تشكيلة أخرى', 'Another collection')}</small>
                  <strong>{rooms[4][L]}</strong>
                </span>
                {arrow}
              </>,
              'nextStory',
            )}
          </div>
        </div>
        <div className="directory">
          <h2>{T('صنّاع دَار', 'Meet the makers')}</h2>
          {makers()}
        </div>
      </>
    )
  }
  function product(v: Item) {
    const other = db[v.id ^ 1],
      isCompared = s.compare.includes(v.id)
    return (
      <>
        <div className="split productDetail">
          <button className="zoom" onClick={() => show('zoom')} aria-label={T('تكبير', 'Zoom')}>
            {photo(v, true)}
            <Expand />
          </button>
          <div className="productInfo">
            {link('/shops/' + v.s, shops[v.s][L], 'textlink')}
            <div className="pieceHeading">
              <h1>{v.name[L]}</h1>
              <h2 aria-live="polite">{money(v.price)}</h2>
            </div>
            <p>{materials[v.m][L]} · {N(v.days)} {T('أيام للتجهيز', 'days to prepare')}</p>
            <fieldset className="pieceSizes">
              <legend>
                {T('اختر المقاس', 'Choose size')}
                <span>{T('العرض × العمق × الارتفاع', 'Width × depth × height')}</span>
              </legend>
              <div>
                {[v, other].sort((a, b) => a.id - b.id).map((option) => {
                  const selected = option.id === v.id
                  const href = '/products/' + option.id
                  return (
                    <a
                      key={option.id}
                      href={href}
                      aria-current={selected ? 'page' : undefined}
                      onClick={(event) => {
                        if (event.ctrlKey || event.metaKey || event.shiftKey) return
                        event.preventDefault()
                        if (!selected) nav(href)
                      }}
                    >
                      {size(option)}
                      <span>
                        {money(option.price)}
                        {selected && <Check aria-hidden="true" />}
                      </span>
                      {!option.stock && <strong>{sold}</strong>}
                    </a>
                  )
                })}
              </div>
            </fieldset>
            <div className="purchase">
              {buy(v)}
              {planBtn(v)}
            </div>
            <button className="fitOpen" onPointerEnter={warmRoom} onClick={() => show('fit')}>
              <Ruler />
              {T('هل تناسب غرفتي؟', 'Will it fit my room?')}
            </button>
            {inBag(v) > 0 && (
              <div className="bagNote">
                <Check />
                {T('في سلتك: ', 'In your bag: ')}
                {N(inBag(v))}
                {link('/cart', <>{T('إتمام الطلب', 'Checkout')}{arrow}</>, 'textlink')}
              </div>
            )}
            <div className="actions pieceExtras">
              <button
                className={s.saved.includes(v.id) ? 'on' : ''}
                aria-pressed={s.saved.includes(v.id)}
                onClick={() => toggle(s.saved, v.id, v.name[L])}
              >
                <Bookmark />
                {s.saved.includes(v.id) ? T('محفوظ', 'Saved') : saveText}
              </button>
              <button
                aria-pressed={isCompared}
                className={isCompared ? 'on' : ''}
                onClick={() =>
                  isCompared || s.compare.length < 3
                    ? toggle(s.compare, v.id)
                    : notify(T('الحد ثلاث قطع', 'Three maximum'))
                }
              >
                <Scale />
                {compare}
              </button>
              <button onClick={() => show('collect')}>{T('إضافة إلى مجموعة', 'Add to collection')}</button>
              {link('/compare', T('عرض المقارنة', 'View comparison'), 'textlink')}
            </div>
            <button
              onClick={() => {
                s.messages.push({ id: v.id, seller: false })
                commit()
                nav('/me')
              }}
            >
              {T('اسأل الصانع عن التوفر', 'Ask maker about stock')}
            </button>
          </div>
        </div>
        <section>
          <h2>{T('من نفس الغرفة', 'From this room')}</h2>
          {cards(
            db.filter(
              (q) =>
                visible(q) &&
                q.id % 2 === 0 &&
                q.p !== v.p &&
                Math.floor(model(q) / 3) === Math.floor(model(v) / 3),
            ),
          )}
        </section>
        {modal === 'collect' && (
          <Dialog title={T('مجموعاتي', 'My collections')} close={() => show('')}>
            <form
              className="collectionForm"
              onSubmit={(e) => {
                e.preventDefault()
                const input = e.currentTarget.elements.namedItem('collection') as HTMLInputElement,
                  name = input.value.trim()
                if (!name || s.collections.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
                  input.setCustomValidity(T('اختر اسمًا جديدًا', 'Choose a new name'))
                  input.reportValidity()
                  return
                }
                s.collections.unshift({ name, ids: [v.id] })
                commit()
                input.value = ''
              }}
            >
              <label>
                {T('اسم المجموعة', 'Collection name')}
                <input
                  name="collection"
                  dir="auto"
                  required
                  maxLength={40}
                  onChange={(e) => e.target.setCustomValidity('')}
                />
              </label>
              <button className="primary">{T('إنشاء وإضافة', 'Create and add')}</button>
            </form>
            {s.collections.map((c) => (
              <button
                className="line wide"
                key={c.name}
                aria-pressed={c.ids.includes(v.id)}
                onClick={() => toggle(c.ids, v.id)}
              >
                <bdi>{c.name}</bdi>
                {c.ids.includes(v.id) ? <Check /> : <Plus />}
              </button>
            ))}
            {link('/me', saved, 'textlink')}
          </Dialog>
        )}
        {modal === 'fit' && (
          <Dialog close={() => show('')} title={T('هل تناسب غرفتي؟', 'Will it fit my room?')}>
            <Suspense fallback={<div className="viewport loading">{T('نجهّز الغرفة', 'Preparing the room')}</div>}>
              <FitCheck
                key={v.id}
                {...{ v, other, db, plan, en, T, N }}
                choose={(id) => {
                  nav('/products/' + id)
                  show('fit')
                }}
                apply={(next, mine) => {
                  if (mine || !plan.items.length) change({ ...plan, ...next, budget: plan.budget }, next.items.length - 1)
                  else place(v)
                  nav('/studio')
                }}
              />
            </Suspense>
          </Dialog>
        )}
        {modal === 'zoom' && (
          <Dialog close={() => show('')} title={v.name[L]}>
            {v.model !== undefined ? (
              photo(v)
            ) : (
              <Photo {...light('/room' + Math.floor(model(v) / 3) + '.webp')} alt={v.name[L]} />
            )}
          </Dialog>
        )}
      </>
    )
  }

  const shipping = T('الشحن', 'Shipping'),
    total = T('الإجمالي', 'Total'),
    checkout = T('إتمام الطلب', 'Checkout'),
    track = T('تتبّع الطلب', 'Track order'),
    orders = T('الطلبات', 'Orders'),
    discount = T('خصم', 'Discount'),
    fee = T('العمولة', 'Commission')
  const dayText = (day: number, short = false) =>
    new Date(day).toLocaleDateString(en ? 'en-GB' : 'ar-SA-u-ca-gregory', {
      weekday: short ? 'short' : 'long',
      day: 'numeric',
      month: short ? 'short' : 'long',
    })
  const arrivalText = (a: Arrival) => (
    <>
      {cities[a.city][L]} · {dayText(a.day)} · <bdi>{slots[a.slot][L]}</bdi>
    </>
  )
  const lastCity = s.orders.find((o) => o.arrival)?.arrival?.city ?? -1
  const [city, setCity] = useState(lastCity),
    [dayAt, setDay] = useState(0),
    [slot, setSlot] = useState(0)
  function checkoutPage() {
    const edit = page === 'cart',
      parts = quote(s.cart, db, stores, s.coupon),
      ok = parts.every((p) => p.available && p.lines.every(visible)),
      days = city < 0 ? [] : arrivalDays(parts.flatMap((p) => p.lines.map((v) => v.days)), city)
    function order() {
      if (!cities[city] || !days[dayAt]) return notify(T('اختر مدينة التوصيل أولًا', 'Choose a delivery city first'))
      if (!confirmOrder(s, { city, day: days[dayAt], slot })) return notify(stockError)
      commit()
      nav('/success/' + s.orders[0].id)
    }
    return (
      <div className="narrow">
        <h1>{edit ? cart : checkout}</h1>
        {!!parts.length && (
          <ol className="stages">
            {[cart, T('التوصيل', 'Delivery'), T('التأكيد', 'Confirmed')].map((name, i) => (
              <li key={i} aria-current={i === +!edit ? 'step' : undefined} className={i < +!edit ? 'past' : ''}>
                <span>{i < +!edit ? <Check /> : N(i + 1)}</span>
                {name}
              </li>
            ))}
          </ol>
        )}
        {!parts.length ? (
          <>
            <p>{none}</p>
            {link('/discover', T('تصفّح القطع', 'Browse pieces'), 'primary')}
          </>
        ) : (
          <>
            {!edit && (
              <form
                id="deliver"
                className="deliver"
                onSubmit={(e) => {
                  e.preventDefault()
                  order()
                }}
              >
                <h2>
                  <Truck />
                  {T('أين ومتى نوصل؟', 'Where and when?')}
                </h2>
                <label>
                  {T('المدينة', 'City')}
                  <select
                    name="city"
                    required
                    value={city < 0 ? '' : city}
                    onChange={(e) => {
                      setCity(+e.target.value)
                      setDay(0)
                    }}
                  >
                    <option value="" disabled>
                      {T('اختر المدينة', 'Choose a city')}
                    </option>
                    {cities.map((c, i) => (
                      <option key={i} value={i}>
                        {c[L]}
                      </option>
                    ))}
                  </select>
                </label>
                {days.length > 0 && (
                  <>
                    <fieldset>
                      <legend>{T('يوم التوصيل', 'Delivery day')}</legend>
                      <div className="choices">
                        {days.map((day, i) => (
                          <label key={day}>
                            <input type="radio" name="day" checked={dayAt === i} onChange={() => setDay(i)} />
                            <span>{dayText(day, true)}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <fieldset>
                      <legend>{T('الوقت', 'Time')}</legend>
                      <div className="choices">
                        {slots.map((time, i) => (
                          <label key={i}>
                            <input type="radio" name="slot" checked={slot === i} onChange={() => setSlot(i)} />
                            <span>
                              <bdi>{time[L]}</bdi>
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <small>
                      {T(
                        'أقرب موعد بعد تجهيز كل القطع، فتصل في يوم واحد.',
                        'The earliest day once every piece is ready, so all arrive together.',
                      )}
                    </small>
                  </>
                )}
              </form>
            )}
            {parts.map((p) => (
              <section key={p.s}>
                <h3>{shops[p.s][L]}</h3>
                {p.lines.map((v) => (
                  <div key={v.id} className="line">
                    {photo(v)}
                    <div>
                      {v.name[L]}
                      <small>{size(v)}</small>
                      {money(v.price * v.qty)}
                    </div>
                    <div className="actions">
                      {edit &&
                        icon(T('إنقاص', 'Decrease'), v.qty === 1 ? <Trash2 /> : <Minus />, () => {
                          if (!--s.cart[key(v)]) delete s.cart[key(v)]
                          commit()
                        })}
                      {N(v.qty)}
                      {edit && icon(T('زيادة', 'Increase'), <Plus />, () => bag([v], false))}
                    </div>
                  </div>
                ))}
                <div className="row">
                  {shipping}
                  {money(p.shipping)}
                </div>
                {!!p.cut && (
                  <div className="row">
                    {discount}
                    {money(p.cut)}
                  </div>
                )}
                <strong className="row">
                  {total}
                  {money(p.total)}
                </strong>
              </section>
            ))}
            {stores.some((t) => t.discount > 0) && (
              <label>
                <input
                  type="checkbox"
                  checked={s.coupon}
                  onChange={() => {
                    s.coupon = !s.coupon
                    commit()
                  }}
                />
                {T('تطبيق قسائم الصنّاع', 'Apply maker coupons')}
              </label>
            )}
            <h2 className="row">
              {total}
              {money(sum(parts))}
            </h2>
            {!ok && <p role="alert">{stockError}</p>}
            {edit ? (
              <button className="primary wide" disabled={!ok} onClick={() => nav('/checkout')}>
                {checkout}
                {arrow}
              </button>
            ) : (
              <>
                <p>
                  {T('طلب تجريبي. لن تُخصم أي مبالغ.', 'Simulated order. You will not be charged.')}
                </p>
                <button className="primary wide" form="deliver" disabled={!ok}>
                  {T('تأكيد الطلب التجريبي', 'Confirm demo order')}
                </button>
                {link('/cart', T('تعديل السلة', 'Edit bag'), 'textlink')}
              </>
            )}
          </>
        )}
      </div>
    )
  }
  const journey = (p: Shipment) =>
    p.step > 3 ? null : (
      <ol className="stages">
        {steps.slice(0, 4).map((name, i) => (
          <li key={i} aria-current={i === p.step ? 'step' : undefined} className={i < p.step ? 'past' : ''}>
            <span>{i < p.step || p.step === 3 ? <Check /> : N(i + 1)}</span>
            {name[L]}
          </li>
        ))}
      </ol>
    )
  function tracking(o: Order, role = 'buyer') {
    return (
      <section key={o.id}>
        <div className="row">
          <h3>#{o.id}</h3>
          <small>{new Date(o.date).toLocaleDateString(en ? 'en-GB' : 'ar-SA-u-ca-gregory')}</small>
        </div>
        {o.arrival && (
          <p className="arrivalLine">
            <Truck />
            <span>{arrivalText(o.arrival)}</span>
          </p>
        )}
        {o.parts
          .filter((p) => role === 'buyer' || (role === 'seller' ? p.s === seller : pendingReview(p)))
          .map((p) => (
            <div key={p.s} className={'shipment ' + role}>
              <div className="row">
                <strong>
                  {shops[p.s][L]}{' '}
                  <bdi>
                    #{o.id}-{p.s + 1}
                  </bdi>
                </strong>
                <span className="badge">{steps[p.step][L]}</span>
              </div>
              {role === 'buyer' && journey(p)}
              {p.lines.map((v) => (
                <div key={v.id} className="line">
                  {photo(v)}
                  {v.name[L]} × {N(v.qty)}
                  {money(v.price * v.qty)}
                </div>
              ))}
              <small>
                {shipping} {money(p.shipping)} ·{' '}
                {p.cut > 0 && (
                  <>
                    {discount} {money(p.cut)} ·{' '}
                  </>
                )}
                {p.returns?.length ? T('الإجمالي الأصلي', 'Original total') : total} {money(p.total)}{' '}
                {role === 'seller' && (
                  <>
                    · {fee} {money(p.fee)}
                  </>
                )}
              </small>
              {role === 'seller' && p.step < 3 && (
                <button
                  onClick={() => {
                    p.step++
                    commit()
                  }}
                >
                  {steps[p.step + 1][L]}
                  {arrow}
                </button>
              )}
              <Returns key={role} {...{ p, role, s, seller, commit, money, photo, T, N }} order={o.id} />
              {role === 'buyer' && p.step === 3 && (
                <div className="actions">
                  <label>
                    <span aria-live="polite">
                      {p.review ? T('تقييمك للشحنة', 'Your rating') : T('تقييم الشحنة', 'Rate shipment')}
                    </span>{' '}
                    <select
                      value={p.review}
                      onChange={(e) => {
                        p.review = +e.target.value
                        commit()
                      }}
                    >
                      {[0, 1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n ? '★'.repeat(n) : '—'}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>
          ))}
        {role === 'buyer' && (
          <h3 className="row">
            {o.parts.some((p) => p.returns?.length)
              ? T('إجمالي الطلب الأصلي', 'Original order total')
              : total}
            {money(sum(o.parts))}
          </h3>
        )}
      </section>
    )
  }
  function messages(maker = false) {
    return (
      <section>
        <h2>{T('المحادثات', 'Messages')}</h2>
        {!s.messages.some((m) => !maker || db[m.id].s === seller) && <p>{none}</p>}
        {s.messages.map((m, i) =>
          maker && db[m.id].s !== seller ? null : (
            <div key={i} className="line">
              {photo(db[m.id])}
              {db[m.id].name[L]} ·{' '}
              {m.seller
                ? T('أجاب الصانع، راجع المخزون في صفحة القطعة', 'Maker replied, check product stock')
                : T('هل القطعة متاحة؟', 'Is it available?')}
              {maker && !m.seller && (
                <button
                  onClick={() => {
                    s.messages.push({ id: m.id, seller: true })
                    commit()
                  }}
                >
                  {T('أرسل رابط المخزون', 'Reply with availability link')}
                </button>
              )}
              {m.seller && link('/products/' + m.id, arrow, 'soft')}
            </div>
          ),
        )}
      </section>
    )
  }
  const changeSeller = (i: number) => {
    choose(i)
    editId(db.find((v) => v.s === i)!.id)
  }
  const [editingStock, waitForStock] = useState(false)
  function adoptInventory(latest: State) {
    Object.assign(s, latest, { en: s.en })
    render()
  }
  function sellerPage() {
    const parts = s.orders.flatMap((o) => o.parts.filter((p) => p.s === seller && p.step !== 5)),
      v = db[edit],
      store = stores[seller]
    return (
      <>
        <h1>{sellerText}</h1>
        <p>{sim}</p>
        <select aria-label={sellerText} value={seller} onChange={(e) => changeSeller(+e.target.value)}>
          {shops.map((a, i) => (
            <option key={i} value={i}>
              {a[L]}
            </option>
          ))}
        </select>
        <div className="split top">
          <div>
            <h2>
              {orders} ({N(parts.length)})
            </h2>
            <p>
              {T('صافي القطع بعد العمولة', 'Net goods after fees')}{' '}
              {money(parts.reduce((a, p) => a + retained(p).net, 0))}
            </p>
            {s.orders.some((o) => o.parts.some((p) => p.s === seller)) ? (
              s.orders.filter((o) => o.parts.some((p) => p.s === seller)).map((o) => tracking(o, 'seller'))
            ) : (
              <p>{none}</p>
            )}
            {messages(true)}
          </div>
          <div>
            <h2>{T('المنتجات والمخزون', 'Products and stock')}</h2>
            <button className="inventoryOpen" onClick={() => nav('/inventory/' + seller)}>
              {T('جرد المخزون', 'Stocktake')} · {shops[seller][L]}
            </button>
            <NewProduct key={seller} state={s} seller={seller} commit={commit} nav={nav} />
            <select
              aria-label={T('القطعة', 'Product')}
              disabled={editingStock}
              value={edit}
              onChange={(e) => editId(+e.target.value)}
            >
              {db
                .filter((q) => q.s === seller)
                .map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name[L]} · {q.w} {cm}
                  </option>
                ))}
            </select>
            <form
              aria-busy={editingStock}
              key={[edit, v.stock, v.stockRevision, v.price, store.discount, s.photos[v.id]].join(':')}
              onSubmit={async (e) => {
                e.preventDefault()
                if (editingStock) return
                const f = new FormData(e.currentTarget)
                const count = countLine(v, Number(f.get('qty')))
                const price = Math.round(Number(f.get('price')) * 100),
                  coupon = Number(f.get('coupon'))
                const scene = f.get('image') === 'scene',
                  oldPhoto = s.photos[v.id]
                waitForStock(true)
                try {
                  const { latest, applied } = await updateInventory((current) => {
                    const item = current.db[v.id],
                      shop = current.stores[seller]
                    if (
                      !matches(item, seller, count) ||
                      item.price !== v.price ||
                      shop.discount !== store.discount ||
                      current.photos[v.id] !== oldPhoto
                    )
                      return false
                    if (count.qty !== count.stock && !applyCounts(current, seller, [count])) return false
                    item.price = price
                    shop.discount = coupon
                    if (v.model === undefined && scene !== !!oldPhoto) {
                      if (scene) current.photos[v.id] = '/room' + Math.floor(model(item) / 3) + '.webp'
                      else delete current.photos[v.id]
                    }
                    return true
                  })
                  adoptInventory(latest)
                  notify(
                    applied
                      ? T('حُفظت التغييرات', 'Changes saved')
                      : T(
                          'تغيّرت البيانات. راجع القيم الجديدة وأعد الحفظ.',
                          'Data changed. Review the refreshed values and save again.',
                        ),
                  )
                } catch {
                  notify(T('تعذّر الحفظ', 'Could not save'))
                } finally {
                  waitForStock(false)
                }
              }}
            >
              <label>
                {T('المخزون', 'Stock')}
                <input
                  key={v.stock}
                  required
                  name="qty"
                  type="number"
                  min="0"
                  max="999"
                  defaultValue={v.stock}
                />
              </label>
              <label>
                {T('السعر بالريال', 'Price in SAR')}
                <input
                  required
                  type="number"
                  name="price"
                  min=".01"
                  max="100000"
                  step=".01"
                  defaultValue={v.price / 100}
                />
              </label>
              {v.model === undefined && (
                <label>
                  {T('صورة العرض', 'Display image')}
                  <select name="image" defaultValue={s.photos[v.id] ? 'scene' : 'crop'}>
                    <option value="crop">{T('القطعة', 'Piece')}</option>
                    <option value="scene">{home}</option>
                  </select>
                </label>
              )}
              <label>
                {T('قسيمة المتجر %', 'Shop coupon %')}
                <input type="number" name="coupon" min="0" max="80" required defaultValue={store.discount} />
              </label>
              <button disabled={editingStock} className="primary">
                {saveText}
              </button>
            </form>
          </div>
        </div>
      </>
    )
  }
  function adminPage() {
    function decision(title: string, active: boolean, fn: () => void) {
      return (
        <button
          onClick={() => {
            const reason = active
              ? prompt(T('سبب الرفض', 'Reason for rejection'))?.trim()
              : T('اعتماد', 'Approved')
            if (!reason) return
            fn()
            s.log.unshift(title + ' · ' + reason.slice(0, 120))
            commit()
          }}
        >
          {active ? T('رفض', 'Reject') : T('اعتماد', 'Approve')}
        </button>
      )
    }
    return (
      <>
        <h1>{admin}</h1>
        <Queue state={s} commit={commit} />
        <p>{sim}</p>
        <h2>{T('طلبات الإرجاع والنزاعات', 'Returns and disputes')}</h2>
        {s.orders.some((o) => o.parts.some((p) => pendingReview(p))) ? (
          s.orders.map((o) => o.parts.some((p) => pendingReview(p)) && tracking(o, 'admin'))
        ) : (
          <p>{none}</p>
        )}
        <section>
          <h2>{T('مراجعة الصنّاع والقطع', 'Review makers and products')}</h2>
          {stores.map((t, i) => (
            <details key={i}>
              <summary>
                {shops[i][L]} · {t.visible ? T('معتمد', 'Approved') : sold}
              </summary>
              <div className="actions">
                {decision(shops[i][L], t.visible, () => (t.visible = !t.visible))}
                <label>
                  {fee} %{' '}
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={t.rate}
                    onChange={(e) => {
                      t.rate = Math.min(100, Math.max(0, Math.round(+e.target.value)))
                      commit()
                    }}
                  />
                </label>
              </div>
              {db
                .filter(
                  (v) =>
                    v.s === i &&
                    v.id % 2 === 0 &&
                    (v.model === undefined || s.reviews[v.p]?.status === 'approved'),
                )
                .map((v) => (
                  <div className="line" key={v.id}>
                    {v.name[L]}
                    {decision(v.name[L], !s.hidden.includes(v.p), () => toggle(s.hidden, v.p))}
                  </div>
                ))}
            </details>
          ))}
        </section>
        <section>
          <h2>{T('ترتيب الغرف الأخرى', 'Room order')}</h2>
          <PinEditor state={s} commit={commit} />
          {s.covers.map((n, i) => (
            <div className="row" key={n}>
              {rooms[n][L]}
              {i > 0 &&
                icon(T('رفع', 'Move up'), <MoveUp />, () => {
                  s.covers.splice(i, 1)
                  s.covers.splice(i - 1, 0, n)
                  commit()
                })}
            </div>
          ))}
        </section>
        <section>
          <h2>{T('سجل القرارات', 'Decision log')}</h2>
          {s.log.map((a, i) => (
            <p key={i}>{a}</p>
          ))}
        </section>
      </>
    )
  }

  function content() {
    const o = s.orders.find((a) => a.id === id)
    if (!page)
      return (
        <Welcome
          {...{ db, plan, en, T, N, link, nav }}
          enter={(n, door) => {
            const go = () => flushSync(() => nav('/rooms/' + n))
            if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return go()
            // The doorway grows into the room photo on the next page.
            door.style.setProperty('view-transition-name', 'doorway')
            let photo: HTMLElement | null = null
            document
              .startViewTransition(() => {
                go()
                photo = scene.current
                photo?.style.setProperty('view-transition-name', 'doorway')
              })
              .finished.finally(() => photo?.style.removeProperty('view-transition-name'))
          }}
          tryIn={(next) => {
            // A plan already in progress keeps its own room and gains the piece.
            if (plan.items.length) place(db[next.items[0].id])
            else change({ ...plan, ...next, budget: plan.budget }, 0)
            nav('/studio')
          }}
        />
      )
    if (page === 'rooms') return landing()
    if (page === 'boards')
      return (
        <Furnish
          editCopy={(copy) => {
            change(structuredClone(copy), 0)
            mode(false)
            nav('/studio')
          }}
          key={path}
          {...{ s, plan, nav, param, T, N, money, size, commit }}
        />
      )
    if (page === 'designs')
      return (
        <CompareDesigns
          {...{ s, plan, T, N, money, commit }}
          back={() => {
            nav('/studio')
            show('library')
          }}
          editCopy={(copy) => {
            change(structuredClone(copy), 0)
            mode(false)
            nav('/studio')
          }}
        />
      )
    if (page === 'entry-check') return <EntryCheck key={s.home?.id} {...{ s, nav, T, N, size }} />
    if (page === 'home-plan' && param === 'packing') return <Packing key={s.home?.id} {...{s,nav,T,N,size}} />
    if (page === 'home-plan') return <HomePlan key={param ?? 'rooms'} {...{s,nav,T,N,money,size}} route={param} adopt={adoptInventory}/>
    if (page === 'room-budget') return <RoomBudget {...{ s, plan, T, N, money, size, nav, commit }} apply={change} addToBag={async ids => { try { const result = await updateBag(latest => boardBag(latest, ids)); if (!result.applied) return notify(stockError); s.cart = result.latest.cart; nav('/cart') } catch { notify(T('تعذّر حفظ السلة', 'Could not save bag')) } }} canUndo={!!undo.length} undo={() => { const previous = undo.at(-1)!; setPlan(previous.plan); historyList(undo.slice(0, -1)); pick(previous.idx); selectOpening(previous.opening) }} />
    if (page === 'studio') return <Studio render={planner} />
    if (page === 'discover') return catalogPage()
    if (page === 'products' && db[id] && visible(db[id])) return product(db[id])
    if (page === 'shops' && shops[id] && stores[id].visible) return shopPage()
    if (page === 'compare')
      return (
        <>
          <h1>{compare}</h1>
          <div className="grid">
            {s.compare.map((i) => (
              <article key={i}>
                {link(
                  '/products/' + i,
                  <>
                    {photo(db[i])}
                    <h3>{db[i].name[L]}</h3>
                  </>,
                )}
                {materials[db[i].m][L]} · {size(db[i])}
                <p>{money(db[i].price)}</p>
                {icon(T('حذف', 'Remove'), <Trash2 />, () => toggle(s.compare, i))}
              </article>
            ))}
          </div>
          {!s.compare.length && <p>{none}</p>}
          {link('/discover', discover, 'textlink')}
        </>
      )
    if (page === 'cart' || page === 'checkout') return checkoutPage()
    if (page === 'success' && o)
      return (
        <div className="narrow orderDone">
          <span className="doneMark">
            <Check />
          </span>
          <h1>{T('تأكّد طلبك', 'Order confirmed')}</h1>
          <p>
            {T('رقم الطلب ', 'Order ')}
            <bdi>#{id}</bdi>
          </p>
          {o.arrival && (
            <div className="arrivalCard">
              <Truck />
              <div>
                <small>{T('يصلك', 'Arriving')}</small>
                <strong>{dayText(o.arrival.day)}</strong>
                <span>
                  {cities[o.arrival.city][L]} · <bdi>{slots[o.arrival.slot][L]}</bdi>
                </span>
              </div>
            </div>
          )}
          <div className="orderItems">
            {o.parts.flatMap((p) =>
              p.lines.map((v) => (
                <div key={v.id} className="line">
                  {photo(v)}
                  <div>
                    {v.name[L]}
                    {v.qty > 1 && ' × ' + N(v.qty)}
                    <small>{shops[p.s][L]}</small>
                  </div>
                  {money(v.price * v.qty)}
                </div>
              )),
            )}
            <strong className="row">
              {T('الإجمالي مع الشحن', 'Total with shipping')}
              {money(sum(o.parts))}
            </strong>
          </div>
          <div className="actions">
            {link('/orders/' + id, track, 'primary')}
            {link('/discover', T('متابعة التسوق', 'Keep shopping'), 'soft')}
          </div>
        </div>
      )
    if (page === 'orders' && o)
      return (
        <div className="narrow">
          <h1>{track}</h1>
          {tracking(o)}
          {link('/home-plan/arrival',T('توزيع القطع على الغرف','Allocate items to rooms'),'textlink')}
          <div className="actions">
            {link('/seller', sim + ' · ' + sellerText, 'textlink')}
            {link('/admin', admin, 'textlink')}
          </div>
        </div>
      )
    if (page === 'me')
      return (
        <>
          <h1>{me}</h1>
          {link('/home-plan', T('تأثيث البيت','Home plan'), 'boardLink')}
          {link(
            '/boards',
            <>
              <LayoutGrid />
              {T('لوحات التأثيث', 'Furnishing boards')} ({N(s.boards.length)})
            </>,
            'boardLink',
          )}
          <h2>{orders}</h2>
          {!s.orders.length && <p>{none}</p>}
          {s.orders.map((a) => (
            <div className="line" key={a.id}>
              {link('/orders/' + a.id, track + ' #' + a.id, 'textlink')}
              {money(sum(a.parts))}
            </div>
          ))}
          <section>
            <h2>{saved}</h2>
            <div className="rooms">
              {s.liked.map((i) => (
                <div key={i}>{roomCard(i)}</div>
              ))}
            </div>
            {s.collections.map((c, i) => (
              <details key={c.name} className="collection">
                <summary>
                  <bdi>{c.name}</bdi> ({N(c.ids.length)})
                </summary>
                {cards(c.ids.map((id) => db[id]).filter(visible))}
                <button
                  onClick={() => {
                    if (confirm(T('حذف المجموعة؟', 'Delete collection?'))) {
                      s.collections.splice(i, 1)
                      commit()
                    }
                  }}
                >
                  {T('حذف المجموعة', 'Delete collection')}
                </button>
              </details>
            ))}
            {cards(s.saved.map((i) => db[i]).filter(visible))}
          </section>
          <section>
            <h2>{T('المتابعات', 'Following')}</h2>
            {s.follow.map((i) => (
              <div key={i}>{link('/shops/' + i, shops[i][L], 'textlink')}</div>
            ))}
            {!s.follow.length && none}
          </section>
          {messages()}
          <button
            onClick={() => {
              if (confirm(T('مسح العينة والطلبات والمخطط؟', 'Reset all sample data, orders and plan?'))) {
                s = { ...initial(), en }
                commit()
                setPlan(s.plan)
                historyList([])
                changeSeller(0)
                pick(0)
                nav('/')
              }
            }}
          >
            {T('إعادة ضبط العينة', 'Reset demo')}
          </button>
        </>
      )
    if (page === 'inventory' && shops[id])
      return (
        <Inventory
          key={id}
          seller={id}
          s={s}
          adopt={adoptInventory}
          exit={() => {
            changeSeller(id)
            nav('/seller')
          }}
        />
      )
    if (page === 'seller') return sellerPage()
    if (page === 'admin') return adminPage()
    return <h1>{sold}</h1>
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          {link(
            '/',
            <>
              <img src="/brand/mark.svg" width="44" height="44" alt="" />
              <span lang="ar" dir="rtl">
                دَار
              </span>
            </>,
            'brand',
          )}
          <nav onPointerOver={(e) => (e.target as Element).closest('a[href="/studio"]') && warmRoom()}>
            {[
              ['/rooms/0', home],
              ['/discover', discover],
              ['/studio', studio],
              ['/me', saved],
            ].map(([url, text]) => (
              <React.Fragment key={url}>
                {link(url, text, path === url || (url === '/rooms/0' && page === 'rooms') ? 'current' : '')}
              </React.Fragment>
            ))}
          </nav>
          <div className="tools">
            <span className="demo">{demo}</span>
            <CloudSlot label={T('الحفظ السحابي', 'Cloud save')} />
            <button
              className="lang"
              onClick={() => {
                clearTimeout(timer.current)
                tell(null)
                s.en = !en
                if (page === 'inventory' || page === 'seller') {
                  const next = s.en
                  render()
                  void updateBag((latest) => {
                    latest.en = next
                    return true
                  }).catch(() => notify(T('تعذّر حفظ اللغة', 'Language not saved')))
                } else commit()
              }}
            >
              <Globe />
              {en ? 'عربي' : 'EN'}
            </button>
            {icon(me, <UserRound />, () => nav('/me'))}
            {icon(
              cart,
              <>
                <ShoppingBag />
                {count > 0 && <sup>{N(count)}</sup>}
              </>,
              () => nav('/cart'),
            )}
          </div>
        </div>
      </header>
      {broken && (
        <p role="alert">
          {T(
            'تعذّر الحفظ أو تغيّر المخزون في تبويب آخر. أعد تحميل الصفحة لمراجعة البيانات المحفوظة.',
            'Storage failed or stock changed in another tab. Reload to check saved data.',
          )}
        </p>
      )}
      <main className={page ? 'wrap' : ''}>
        {page &&
          page !== 'rooms' &&
          page !== 'studio' &&
          page !== 'discover' &&
          page !== 'boards' &&
          page !== 'designs' && (
            <div className="crumb">
              {link('/rooms/0', home)} / {page === 'entry-check' ? link('/home-plan', T('خطة البيت','Home plan')) : page === 'room-budget' || page === 'home-plan' ? link('/studio', studio) : link('/discover', discover)}
            </div>
          )}
        <RefreshBag.Provider value={render}>
          <Suspense fallback={<p>…</p>}>{content()}</Suspense>
        </RefreshBag.Provider>
      </main>
      <footer>
        <div className="wrap row">
          <span>
            <img className="footMark" src="/brand/inverse.svg" alt="" width="42" height="42" /> {demo} ·{' '}
            {T('جميع البيانات تجريبية', 'All data is simulated')}
          </span>
          <div className="actions">
            {sim}
            {link('/me', me)}
            {link('/seller', sellerText)}
            {link('/admin', admin)}
          </div>
        </div>
      </footer>
      {toast && (
        <div role="status">
          {toast.text}
          {toast.go && link(toast.go[1], toast.go[0])}
        </div>
      )}
    </>
  )
}
load()
  .then((data) => (s = data))
  .catch(() => {
    broken = true
    s = initial()
  })
  .finally(async () => {
    // Resolve body text for the saved language while the first view is prepared.
    document.fonts?.load('400 16px "Daar Sans"', s.en ? 'DAAR' : 'دَار').catch(() => {})
    if (rootPage === 'studio' && s.plan.items.length) warmRoom()
    await Promise.all(initialScreens)
    createRoot(document.getElementById('root')!).render(<App />)
    mountCloud({
      capture: async () => snapshot(migrate((await currentSnapshot()) ?? initial())),
      restore: async (data: State) => replaceLocal(snapshot(data)),
      reset: async () => replaceLocal(initial()),
      summary: (data: any) => {
        const info=data?.summary
        if(!info)return ''
        const total=(info.cartTotal/100).toFixed(2)
        return s.en
          ? `${info.orders} orders · Bag SAR ${total} · ${info.unavailable} short lines · ${info.outOfStock} sold out`
          : `${info.orders} طلب · السلة ${total} ر.س · ${info.unavailable} بنود ناقصة · ${info.outOfStock} مقاسات نافدة`
      },
    })
  })
