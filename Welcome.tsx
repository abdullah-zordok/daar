import React, { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Box, LayoutGrid, Scan } from 'lucide-react'
import { box, rooms, shops, type Item, type Plan } from './domain'
import { movePiece } from './drag'
import { rateAt, tryRoom } from './roomFit'
import { roomSources, walkSizes, welcomeSizes } from './roomImages'
import { hero } from './welcomeCopy'

const Preview = lazy(() =>
  import('./Preview').catch(() => ({
    default: ({ fallback }: { fallback: () => void }) => {
      useEffect(fallback, [])
      return null
    },
  })) as Promise<typeof import('./Preview')>,
)
// Variant ids: sofa, armchair, dining table and sideboard.
const pieces = [6, 0, 18, 4]
// Where each photograph is centred inside its doorway.
const centre = [38, 50, 56, 46, 48, 52]
const crafts = [
  ['المقاعد والأقمشة', 'Seating and fabric'],
  ['الإضاءة والمعدن', 'Lighting and metal'],
  ['الطاولات والجوز', 'Tables and walnut'],
  ['الحجر والفخار', 'Stone and clay'],
]
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

type Props = {
  db: Item[]
  plan: Plan
  en: boolean
  T: (ar: string, en: string) => string
  N: (n: number) => string
  link: (path: string, label: React.ReactNode, cls?: string) => React.ReactNode
  nav: (path: string) => void
  /** Open a room through its own door. */
  enter: (room: number, door: HTMLElement) => void
  /** Continue in the planner with the piece and room that were just tried. */
  tryIn: (next: Plan) => void
}

/** Draws itself once when it scrolls into view. */
function useSeen<E extends Element>(amount: number) {
  const ref = useRef<E>(null),
    [seen, set] = useState(() => !('IntersectionObserver' in window))
  useEffect(() => {
    if (seen) return
    const watch = new IntersectionObserver(([e]) => e.isIntersecting && set(true), { threshold: amount })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [seen])
  return [ref, seen] as const
}

function RoomSize({ db, en, T, N, tryIn }: Pick<Props, 'db' | 'en' | 'T' | 'N' | 'tryIn'>) {
  const [id, setId] = useState(pieces[0]),
    [size, setSize] = useState([400, 320]),
    [moved, setMoved] = useState<Plan | null>(null),
    [three, setThree] = useState(false)
  const [w, d] = size,
    v = db[id],
    L = +en,
    cm = T('سم', 'cm')
  const fit = moved ? rateAt(moved, db) : tryRoom(v, w, d, db)
  const big = fit.verdict === 'big'
  const b = box(big ? { id, x: 0, z: 0, a: 0 } : fit.plan.items[0], db)
  const at = big ? { x: (w - b.w) / 2, z: (d - b.d) / 2 } : fit.plan.items[0]
  const resize = (k: number, n: number) => {
    setMoved(null)
    const next = size.map((v, i) => (i === k ? n : v))
    setSize(next)
    try {
      // Product pages open their own fit check with the same room.
      localStorage.setItem('daar-room-size', JSON.stringify(next))
    } catch {
      // The size still holds on this page.
    }
  }
  const nudge = (dx: number, dz: number) => {
    const t = fit.plan.items[0]
    if (t) setMoved(movePiece(fit.plan, 0, t.x + dx, t.z + dz, db, 0))
  }
  const dial = (k: number, label: string, min: number, max: number) => (
    <label>
      <span>{label}</span>
      <output>
        {N(size[k])} {cm}
      </output>
      <input
        type="range"
        name={k ? 'depth' : 'width'}
        min={min}
        max={max}
        step="10"
        value={size[k]}
        aria-valuetext={N(size[k]) + ' ' + cm}
        onChange={(e) => resize(k, +e.target.value)}
      />
    </label>
  )
  return (
    <section className="w-fit" id="fit">
      <h2>{T('هل تدخل غرفتك؟', 'Will it fit your room?')}</h2>
      <p>{T('اختر قطعة، ثم اضبط مقاس غرفتك.', 'Choose a piece, then set your room size.')}</p>
      <div className="w-pick" role="group" aria-label={T('القطعة', 'Piece')}>
        {pieces.map((i) => (
          <button
            key={i}
            aria-pressed={i === id}
            onClick={() => {
              setMoved(null)
              setId(i)
            }}
          >
            {db[i].name[L]}
          </button>
        ))}
      </div>
      <div className="w-room">
        {three ? (
          <Suspense fallback={<div className="w-wait">{T('نجهّز الغرفة', 'Preparing the room')}</div>}>
            <Preview
              plan={fit.plan}
              db={db}
              index={big ? -1 : 0}
              en={en}
              pick={() => {}}
              drop={setMoved}
              nudge={nudge}
              fallback={() => setThree(false)}
            />
          </Suspense>
        ) : (
          // One fixed frame for every size, so the room visibly grows and shrinks.
          <svg
            viewBox="-275 -210 550 420"
            role="img"
            aria-label={T('الغرفة من الأعلى', 'The room from above')}
          >
            <rect className="w-floor" x={-w / 2} y={-d / 2} width={w} height={d} rx="3" />
            <g
              className={'w-piece' + (big ? ' w-over' : '')}
              style={{ transform: `translate(${at.x - w / 2}px, ${at.z - d / 2}px)` }}
            >
              <rect width={b.w} height={b.d} rx="8" fill={v.color} />
              <text x={b.w / 2} y={b.d / 2 + 6} textAnchor="middle">
                {N(b.w)} × {N(b.d)}
              </text>
            </g>
          </svg>
        )}
        <button className="w-view" onClick={() => setThree(!three)}>
          {three ? <LayoutGrid /> : <Box />}
          {three ? T('من أعلى', 'From above') : T('شاهدها 3D', 'See it in 3D')}
        </button>
      </div>
      <div className="w-dials">
        {dial(0, T('عرض الغرفة', 'Room width'), 160, 520)}
        <div className={'w-verdict ' + fit.verdict} aria-live="polite">
          <strong>
            {big
              ? T('أكبر من هذه الغرفة', 'Too big for this room')
              : fit.verdict === 'tight'
                ? T('تدخل، لكن الحركة ضيّقة', 'It fits, but it is tight')
                : T('تدخل، ويبقى مكان للحركة', 'It fits, with room to move')}
          </strong>
          <span>
            {big
              ? T('جرّب مساحة أوسع أو قطعة أصغر.', 'Try a larger room or a smaller piece.')
              : T(
                  `يبقى ${N(fit.gap)} سم للحركة، والمريح ${N(fit.need)} سم على الأقل.`,
                  `${N(fit.gap)} cm stays free. ${N(fit.need)} cm or more is comfortable.`,
                )}
          </span>
        </div>
        {dial(1, T('عمق الغرفة', 'Room depth'), 120, 400)}
      </div>
      <button className="soft w-keep" disabled={big} onClick={() => tryIn(fit.plan)}>
        <Scan />
        {T('أكمل في مخطط الغرفة', 'Continue in the room planner')}
      </button>
    </section>
  )
}

/** The front door. The logo opens at full size, scrolling walks through it, and nothing is for sale until you step inside. */
export default function Welcome({ db, plan, en, T, N, link, nav, enter, tryIn }: Props) {
  const L = +en,
    cm = T('سم', 'cm'),
    arrow = en ? <ArrowRight /> : <ArrowLeft />
  const [sizes, setSizes] = useState(welcomeSizes)
  useEffect(() => {
    // The doorway only needs a small photo. The first sign of a visitor moving fetches the one that fills the screen.
    const signs = ['pointermove', 'touchstart', 'wheel', 'keydown', 'scroll'],
      once = new AbortController()
    const sharpen = () => {
      once.abort()
      setSizes(walkSizes)
    }
    signs.forEach((sign) => window.addEventListener(sign, sharpen, { passive: true, signal: once.signal }))
    return () => once.abort()
  }, [])
  const [row, open] = useSeen<HTMLDivElement>(0.25)
  const shot = (kind: string) => {
    const name = '/idea-' + kind + (en ? '-en' : '')
    return { src: name + '.webp', srcSet: name + '.avif 1600w', sizes: '62vw' }
  }
  const settled = plan.items.length > 0
  const go = settled ? '/studio' : '/rooms/0'
  const label = settled ? T('أكمل غرفتك', 'Continue your room') : hero.enter[L]
  const pin = (id: number, x: number, y: number, n: number, text: string) => (
    <li key={id} className={n === 2 ? 'w-edge' : ''} style={{ left: x + '%', top: y + '%', '--n': n } as React.CSSProperties}>
      <b>{db[id].name[L]}</b>
      <span>{text}</span>
    </li>
  )
  return (
    <div className="welcome">
      <section className="w-hero">
        <div className="w-stage">
          <div className="w-walk">
            <div className="w-photo">
              <img
                {...roomSources(0)}
                sizes={sizes}
                width="1536"
                height="1024"
                fetchPriority="high"
                alt={T('ركن قراءة فيه كرسي أخضر ومصباح أحمر وخزانة خشبية', 'A reading nook with a green armchair, a red lamp and a wooden sideboard')}
                onError={(e) => e.currentTarget.removeAttribute('srcset')}
              />
              <ul>
                {pin(0, 38, 61, 0, `${N(db[0].w)} × ${N(db[0].d)} ${cm}`)}
                {pin(2, 70.5, 25, 1, `${T('ارتفاع', 'Height')} ${N(db[2].h)} ${cm}`)}
                {pin(4, 88.7, 62, 2, `${N(db[4].w)} × ${N(db[4].d)} ${cm}`)}
              </ul>
            </div>
          </div>
          <div className="w-portal" aria-hidden="true">
            <div className="w-ring" />
            <div className="w-leaf" />
          </div>
          <div className="w-intro">
            <h1>{hero.title[L]}</h1>
            <p>{hero.text[L]}</p>
            <div className="w-acts">
              {link(go, <>{label}{arrow}</>, 'primary')}
              <a
                className="w-ghost"
                href="#fit"
                onClick={(e) => {
                  e.preventDefault()
                  document.getElementById('fit')!.scrollIntoView({ behavior: still() ? 'instant' : 'smooth' })
                }}
              >
                {hero.measure[L]}
              </a>
            </div>
          </div>
          <p className="w-inside">
            {T('كل قطعة تراها هنا لها مقاس، ولها صانع.', 'Every piece you see here has a size and a maker.')}
          </p>
        </div>
      </section>

      <section className="w-idea">
        <div className="w-hold">
          <div className="w-say">
            <h2>{T('الصورة نفسها تصير غرفة بمقاسك', 'The same photo becomes a room your size')}</h2>
            <ol>
              <li>
                <h3>{T('تعجبك الصورة', 'You like the photo')}</h3>
                <p>{T('غرفة كاملة منسّقة، تختار منها ما يناسبك.', 'A finished room, and you pick the parts that suit you.')}</p>
              </li>
              <li>
                <h3>{T('تدخلها بأبعادها', 'You step into its dimensions')}</h3>
                <p>
                  {T(
                    `القطع الثلاث نفسها، واقفة في غرفة ${N(400)} × ${N(320)} سم.`,
                    'The same three pieces, standing in a 400 × 320 cm room.',
                  )}
                </p>
              </li>
              <li>
                <h3>{T('ترتّبها بالسنتيمتر', 'You arrange it to the centimetre')}</h3>
                <p>
                  {T('مخطط من الأعلى تحرّك فيه كل قطعة حتى ترتاح لها.', 'A plan from above, where you move each piece until it feels right.')}
                </p>
              </li>
            </ol>
          </div>
          <div className="w-frames">
            <img {...roomSources(0)} sizes={sizes} width="1536" height="1024" loading="lazy" alt={rooms[0][L]} />
            <img {...shot('3d')} width="1600" height="1067" loading="lazy" alt={T('ركن القراءة في المخطط ثلاثي الأبعاد', 'The reading nook in the 3D planner')} />
            <img {...shot('2d')} width="1600" height="1067" loading="lazy" alt={T('مخطط ركن القراءة من الأعلى', 'The reading nook plan from above')} />
          </div>
        </div>
      </section>

      <RoomSize {...{ db, en, T, N, tryIn }} />

      <section className="w-doors">
        <h2>{T('ستة أبواب، وخلف كل باب غرفة', 'Six doors, and a room behind each')}</h2>
        <div className={'w-row' + (open ? ' w-open' : '')} ref={row}>
          {rooms.map((name, i) => (
            <a
              key={i}
              className="w-door"
              href={'/rooms/' + i}
              style={{ '--n': i } as React.CSSProperties}
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey) return
                e.preventDefault()
                enter(i, e.currentTarget.querySelector('img')!)
              }}
            >
              <span className="w-way">
                <img {...roomSources(i, true)} sizes="(max-width: 900px) 480px, 520px" loading="lazy" alt="" style={{ objectPosition: centre[i] + '% 50%' }} />
                <i />
              </span>
              <strong>{name[L]}</strong>
            </a>
          ))}
        </div>
      </section>

      <section className="w-makers">
        <img src="/workshop.webp" srcSet="/workshop.avif 768w" sizes="768px" width="768" height="512" loading="lazy" alt={T('ورشة نجارة فيها طاولة عمل وألواح خشب', 'A woodwork shop with a bench and timber boards')} />
        <div>
          <h2>{T('أربعة صنّاع، لكل واحد مادته', 'Four makers, each with a material')}</h2>
          <ul>
            {shops.map((name, i) => (
              <li key={i}>
                {link('/shops/' + i, name[L])}
                <span>{crafts[i][L]}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="w-end">
        <div className="w-gate" aria-hidden="true">
          <img {...roomSources(5, true)} sizes="480px" loading="lazy" alt="" />
          <i />
        </div>
        <h2>{T('الباب مفتوح', 'The door is open')}</h2>
        <p>{T('ابدأ بغرفة جاهزة، أو بغرفة فارغة بمقاس بيتك.', 'Start with a finished room, or an empty one your size.')}</p>
        <button className="primary" onClick={() => nav(go)}>
          {label}
          {arrow}
        </button>
      </section>
    </div>
  )
}
