import React, { useEffect, useRef, useState } from 'react'
import { box, model, obstructions, overlap, type Item, type Plan } from './domain'
import { movePiece, wallGaps } from './drag'
import { sides } from './gaps'
import { Dimension } from './GapGauge'
import { OpeningLayer } from './Openings'

const steps: Record<string, [number, number]> = {
  ArrowLeft: [-10, 0],
  ArrowRight: [10, 0],
  ArrowUp: [0, -10],
  ArrowDown: [0, 10],
}
/** Arrow keys on the focused plan or 3D room nudge the selected piece like the buttons below it. */
export function arrowMove(e: React.KeyboardEvent, nudge: (dx: number, dz: number) => void) {
  const by = steps[e.key]
  if (!by || e.ctrlKey || e.metaKey || e.altKey) return
  e.preventDefault()
  nudge(...by)
}

/** Green edge on each wall the moving piece is resting against. */
function WallContact({ plan, index, db }: { plan: Plan; index: number; db: Item[] }) {
  const g = wallGaps(plan, index, db)
  if (!g) return null
  const t = plan.items[index],
    { w, d } = box(t, db)
  const lines = [
    g.left.cm === 0 && `M0 ${t.z}v${d}`,
    g.right.cm === 0 && `M${plan.w} ${t.z}v${d}`,
    g.up.cm === 0 && `M${t.x} 0h${w}`,
    g.down.cm === 0 && `M${t.x} ${plan.d}h${w}`,
  ].filter(Boolean)
  return lines.length ? <path className="wallContact" d={lines.join('')} aria-hidden="true" /> : null
}

type Props = {
  plan: Plan
  shown?: Plan
  db: Item[]
  index: number
  active: number
  en: boolean
  pick: (i: number) => void
  selectOpening: (i: number) => void
  grab: () => void
  place: (index: number, x: number, z: number) => void
  nudge: (dx: number, dz: number) => void
  drop: (plan: Plan, index: number) => void
  children?: React.ReactNode
}
export function PlanBoard({
  plan,
  shown,
  db,
  index,
  active,
  en,
  pick,
  selectOpening,
  grab,
  place,
  nudge,
  drop,
  children,
}: Props) {
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<{
      pointer: number
      index: number
      x: number
      y: number
      from: DOMPoint
      next: Plan | null
    } | null>(null),
    // A drag ends with a click on the plan. That click must not send the selected piece anywhere.
    dragged = useRef(false)
  const [live, setLive] = useState<{ plan: Plan; index: number } | null>(null)
  const view = live?.plan ?? shown ?? plan
  const hits = obstructions(view, db)
  const N = (n: number) => n.toLocaleString(en ? 'en-US' : 'ar-SA')
  const point = (e: { clientX: number; clientY: number }) =>
    new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())

  function cancel() {
    if (!drag.current) return
    drag.current = null
    setLive(null)
  }
  useEffect(() => {
    if (!live) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [!live])

  const readings = live && wallGaps(live.plan, live.index, db)
  return (
    <svg
      ref={svg}
      className={'board' + (live ? ' dragging' : '')}
      viewBox={'0 0 ' + plan.w + ' ' + plan.d}
      role="group"
      tabIndex={0}
      aria-label={
        en
          ? 'Room plan. Drag a piece, or use the arrow keys to move the selected one.'
          : 'مخطط الغرفة. اسحب القطعة أو استخدم الأسهم لتحريك القطعة المحددة.'
      }
      style={
        {
          '--ratio': plan.w / plan.d,
          background: plan.floor,
          maxWidth: 'calc(46vh * ' + plan.w / plan.d + ')',
        } as React.CSSProperties
      }
      onKeyDown={(e) => {
        if (active === -1 && !drag.current) arrowMove(e, nudge)
      }}
      onPointerDownCapture={() => {
        if (!drag.current) dragged.current = false
      }}
      onPointerMove={(e) => {
        const now = drag.current
        if (!now || now.pointer !== e.pointerId) return
        if (!now.next && Math.hypot(e.clientX - now.x, e.clientY - now.y) < 4) return
        const at = point(e),
          t = plan.items[now.index]
        if (!t) return cancel()
        now.next = movePiece(plan, now.index, t.x + at.x - now.from.x, t.z + at.y - now.from.y, db)
        dragged.current = true
        setLive({ plan: now.next, index: now.index })
      }}
      onPointerUp={(e) => {
        const now = drag.current
        if (!now || now.pointer !== e.pointerId) return
        cancel()
        if (now.next && now.next !== plan) drop(now.next, now.index)
      }}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClick={(e) => {
        if (dragged.current) {
          dragged.current = false
          return
        }
        const t = plan.items[index]
        if (!t || active !== -1) return
        const at = point(e),
          b = box(t, db)
        place(index, at.x - b.w / 2, at.y - b.d / 2)
      }}
    >
      <defs>
        <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" stroke="#17211d44" fill="none" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#grid)" />
      {view.items.map((q, i) => {
        const b = box(q, db),
          v = db[q.id],
          round = [1, 4, 5, 8, 11, 13, 14, 15, 17].includes(model(v)),
          bad =
            hits.some((h) => h.item === i) ||
            (live !== null &&
              view.items.some(
                (r, j) =>
                  j !== i &&
                  (i === live.index || j === live.index) &&
                  overlap({ ...view, items: [q, r] }, db),
              ))
        return (
          <g
            key={i}
            className="piece"
            transform={'translate(' + (q.x + b.w / 2) + ' ' + (q.z + b.d / 2) + ')'}
            onPointerDown={(e) => {
              if (e.button || drag.current) return
              selectOpening(-1)
              pick(i)
              grab()
              svg.current!.setPointerCapture(e.pointerId)
              drag.current = {
                pointer: e.pointerId,
                index: i,
                x: e.clientX,
                y: e.clientY,
                from: point(e),
                next: null,
              }
              // Capture sends the closing click to the plan itself, where a tap would move the piece.
              dragged.current = true
            }}
            onClick={(e) => {
              e.stopPropagation()
              selectOpening(-1)
              pick(i)
            }}
          >
            <g transform={'rotate(' + q.a + ') translate(' + -v.w / 2 + ' ' + -v.d / 2 + ')'}>
              <rect
                width={v.w}
                height={v.d}
                rx={round ? 100 : 6}
                fill={v.color}
                stroke={bad ? '#b63820' : i === index ? '#fff' : '#17211d'}
                strokeWidth={bad ? 5 : i === index ? 3 : 1}
              />
              {[0, 3, 7, 10, 16].includes(model(v)) && (
                <path
                  d={'M9 ' + (v.d - 8) + 'V12H' + (v.w - 9) + 'V' + (v.d - 8)}
                  stroke="#ffffff55"
                  strokeWidth={12}
                  fill="none"
                />
              )}
            </g>
            <text fill="white" textAnchor="middle" y="5" fontSize="14">
              {N(i + 1)}
            </text>
          </g>
        )
      })}
      {!live && children}
      <OpeningLayer plan={view} db={db} active={active} select={selectOpening} />
      {live && readings && (
        <>
          <WallContact plan={live.plan} index={live.index} db={db} />
          {sides.map(
            (side) =>
              readings[side].cm > 0 && <Dimension key={side} g={readings[side]} plan={plan} en={en} />,
          )}
        </>
      )}
    </svg>
  )
}
