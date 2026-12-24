import { lazy, Suspense, useMemo, useState } from 'react'
import { Box, Check, LayoutGrid, Minus, Plus, Scan, TriangleAlert } from 'lucide-react'
import type { Item, Plan } from './domain'
import { movePiece } from './drag'
import { PlanBoard } from './PlanBoard'
import { rateAt, tryPlan, tryRoom } from './roomFit'
import { startsIn3d } from './viewMode'
import './fitCheck.css'

const Preview = lazy(() =>
  import('./Preview').catch(() => ({
    default: ({ fallback }: { fallback: () => void }) => <button onClick={fallback}>2D</button>,
  })) as Promise<typeof import('./Preview')>,
)
const memory = 'daar-room-size'
const MIN = 100,
  MAX = 900
const inRange = (n: number) => Number.isInteger(n) && n >= MIN && n <= MAX
function remembered(plan: Plan): [number, number] {
  try {
    const size = JSON.parse(localStorage.getItem(memory) ?? '')
    if (inRange(size[0]) && inRange(size[1])) return [size[0], size[1]]
  } catch {
    // Nothing saved yet, or storage is blocked.
  }
  return [plan.w, plan.d]
}
type Props = {
  v: Item
  other: Item
  db: Item[]
  plan: Plan
  en: boolean
  T: (ar: string, en: string) => string
  N: (n: number) => string
  choose: (id: number) => void
  apply: (next: Plan, mine: boolean) => void
}
/** "Will it fit my room?" One piece at its real size in the shopper's room, with a plain answer. */
export default function FitCheck({ v, other, db, plan, en, T, N, choose, apply }: Props) {
  const owned = plan.items.length > 0
  const [mine, setMine] = useState(owned),
    [size, setSize] = useState(() => remembered(plan)),
    [moved, setMoved] = useState<Plan | null>(null),
    [three, setThree] = useState(startsIn3d)
  const [w, d] = size,
    cm = T('سم', 'cm')
  const start = useMemo(() => (mine ? tryPlan(v, plan, db) : tryRoom(v, w, d, db)), [mine, v, plan, db, w, d])
  const last = (moved ?? start?.plan)?.items.length ?? 0
  const fit = moved ? rateAt(moved, db) : start
  const shown = fit?.plan ?? plan
  const fits = !!fit && fit.verdict !== 'big'
  function resize(k: 0 | 1, n: number) {
    const next: [number, number] = k ? [w, n] : [n, d]
    setMoved(null)
    setSize(next)
    try {
      localStorage.setItem(memory, JSON.stringify(next))
    } catch {
      // The size still holds while this window is open.
    }
  }
  const drop = (next: Plan) => setMoved(next)
  const nudge = (dx: number, dz: number) => {
    const t = shown.items[last - 1]
    if (fits && t) setMoved(movePiece(shown, last - 1, t.x + dx, t.z + dz, db, 0))
  }
  const answer = !fit
    ? T('لا توجد مساحة خالية تكفيها', 'No free space for it')
    : fit.verdict === 'big'
      ? T('أكبر من الغرفة', 'Too big for this room')
      : fit.verdict === 'tight'
        ? T('تدخل، لكن المساحة ضيّقة', 'It fits, but it is tight')
        : T('تناسب غرفتك', 'It fits your room')
  const reason = !fit
    ? T('أزح قطعة في مخططك أو جرّبها في غرفة فارغة.', 'Move a piece in your plan, or try an empty room.')
    : fit.verdict === 'big'
      ? T('مقاسها ', 'It measures ') + N(v.w) + ' × ' + N(v.d) + ' ' + cm + '.'
      : fit.need
        ? T(
            `يبقى ${N(fit.gap)} سم للحركة، والمريح ${N(fit.need)} سم على الأقل.`,
            `${N(fit.gap)} cm stays free to move. ${N(fit.need)} cm or more is comfortable.`,
          )
        : fit.share
          ? T(`تشغل ${N(fit.share)}٪ من الأرضية.`, `It covers ${N(fit.share)}% of the floor.`)
          : T('معلّقة من السقف، فلا تشغل الأرضية.', 'It hangs from the ceiling and takes no floor space.')
  const otherFits = !mine && fit?.verdict !== 'roomy' && tryRoom(other, w, d, db).verdict === 'roomy'
  return (
    <div className="fitCheck">
      {owned && (
        <div className="viewSwitch" role="group" aria-label={T('الغرفة', 'Room')}>
          {[true, false].map((on) => (
            <button
              key={String(on)}
              aria-pressed={mine === on}
              onClick={() => {
                setMoved(null)
                setMine(on)
              }}
            >
              {on ? T('مع قطع مخططي', 'With my planned pieces') : T('غرفة فارغة', 'Empty room')}
            </button>
          ))}
        </div>
      )}
      {!mine && (
        <div className="fitSize">
          {([T('عرض الغرفة', 'Room width'), T('عمق الغرفة', 'Room depth')] as const).map((label, i) => {
            const k = i as 0 | 1
            return (
              <div key={k}>
                <span>
                  {label} ({cm})
                </span>
                <div className="stepper" dir="ltr">
                  <button
                    aria-label={T('إنقاص ', 'Decrease ') + label}
                    disabled={size[k] <= MIN}
                    onClick={() => resize(k, Math.max(MIN, size[k] - 10))}
                  >
                    <Minus />
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label={label}
                    min={MIN}
                    max={MAX}
                    key={size[k]}
                    defaultValue={size[k]}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                    onBlur={(e) => {
                      const n = Math.round(+e.target.value)
                      e.target.value = String(size[k])
                      if (e.target.value !== String(n) && Number.isFinite(n) && n > 0)
                        resize(k, Math.min(MAX, Math.max(MIN, n)))
                    }}
                  />
                  <button
                    aria-label={T('زيادة ', 'Increase ') + label}
                    disabled={size[k] >= MAX}
                    onClick={() => resize(k, Math.min(MAX, size[k] + 10))}
                  >
                    <Plus />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <div className={'fitAnswer ' + (fits ? fit.verdict : 'big')} aria-live="polite">
        {fits && fit.verdict === 'roomy' ? <Check /> : <TriangleAlert />}
        <div>
          <strong>{answer}</strong>
          <span>{reason}</span>
        </div>
      </div>
      {otherFits && (
        <button className="soft wide" onClick={() => choose(other.id)}>
          {T('المقاس الآخر أنسب', 'The other size suits it better')} · <bdi dir="ltr">{N(other.w)} × {N(other.d)}</bdi>
        </button>
      )}
      <div className="fitStage">
        {three ? (
          <Suspense fallback={<div className="viewport loading">{T('نجهّز الغرفة', 'Preparing the room')}</div>}>
            <Preview
              plan={shown}
              db={db}
              index={fits ? last - 1 : -1}
              en={en}
              pick={() => {}}
              drop={drop}
              nudge={nudge}
              fallback={() => setThree(false)}
            />
          </Suspense>
        ) : (
          <PlanBoard
            plan={shown}
            db={db}
            index={fits ? last - 1 : -1}
            active={-1}
            en={en}
            pick={() => {}}
            selectOpening={() => {}}
            grab={() => {}}
            place={(i, x, z) => setMoved(movePiece(shown, i, x, z, db))}
            nudge={nudge}
            drop={drop}
          />
        )}
        <button className="fitView" onClick={() => setThree(!three)}>
          {three ? <LayoutGrid /> : <Box />}
          {three ? T('من أعلى', 'From above') : T('عرض 3D', '3D view')}
        </button>
      </div>
      <button className="primary wide" disabled={!fits} onClick={() => apply(shown, mine)}>
        <Scan />
        {T('أكمل في مخطط الغرفة', 'Continue in the room planner')}
      </button>
      <small>
        {T(
          'اسحب القطعة لتجربة مكان آخر. المقاسات حقيقية والأشكال تقريبية.',
          'Drag the piece to try another spot. Sizes are true, shapes approximate.',
        )}
      </small>
    </div>
  )
}
