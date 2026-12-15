import React from 'react'
import {
  DoorOpen,
  PanelsTopLeft,
  Minus,
  Plus,
  Trash2,
  Check,
  TriangleAlert,
  ArrowLeftRight,
  MousePointer2,
} from 'lucide-react'
import {
  openingFrame,
  obstructions,
  addOpening,
  clearPath,
  type Opening,
  type Plan,
  type Item,
} from './domain'

const walls = {
  top: ['علوي', 'Top'],
  right: ['أيمن', 'Right'],
  bottom: ['سفلي', 'Bottom'],
  left: ['أيسر', 'Left'],
}
export function openingLabel(plan: Plan, i: number, en: boolean) {
  const o = plan.openings![i]
  const number = plan.openings!.slice(0, i + 1).filter((q) => q.kind === o.kind).length
  const type = o.kind === 'door' ? ['باب', 'Door'] : ['نافذة', 'Window']
  return type[+en] + ' ' + number.toLocaleString(en ? 'en-US' : 'ar-SA') + ' · ' + walls[o.wall][+en]
}

export function OpeningLayer({
  plan,
  db,
  active = -1,
  select,
}: {
  plan: Plan
  db: Item[]
  active?: number
  select?: (i: number) => void
}) {
  const hits = obstructions(plan, db)
  return (
    <g className="openingLayer">
      {(plan.openings ?? []).map((o, i) => {
        const { x, z, ux, uz, vx, vz } = openingFrame(plan, o),
          r = o.width
        const blocked = hits.some((hit) => hit.door === i)
        const color = blocked ? '#b63820' : o.kind === 'door' ? '#005342' : '#116881'
        const path = 'M0 0 H' + r + ' A' + r + ' ' + r + ' 0 0 1 0 ' + r + ' Z'
        const weight = active === i ? 6 : 4
        return (
          <g
            key={i}
            transform={'matrix(' + [ux, uz, vx, vz, x, z].join(' ') + ')'}
            data-kind={o.kind}
            data-blocked={blocked}
          >
            <g pointerEvents="none">
              {o.kind === 'door' ? (
                <>
                  <path d={path} fill={color} fillOpacity={blocked ? 0.24 : 0.14} />
                  <path
                    d={'M' + r + ' 0 A' + r + ' ' + r + ' 0 0 1 0 ' + r}
                    stroke={color}
                    strokeWidth={2}
                    strokeDasharray="5 3"
                    fill="none"
                  />
                  <path d={'M-2 0 V' + r} stroke={color} strokeWidth={weight} />
                  <g transform={'translate(' + r * 0.7071 + ' ' + r * 0.7071 + ') rotate(135)'}>
                    <path d="M-8 -6L6 0L-8 6L-5 0Z" fill={color} stroke="white" strokeWidth=".9" />
                  </g>
                  <path d={'M0 3H' + r} stroke={color} strokeWidth={4} />
                  <circle r={5} cx="2" cy="3" fill="white" stroke={color} strokeWidth="3" />
                </>
              ) : (
                <>
                  <rect
                    width={r}
                    height={9}
                    fill={i === active ? '#bbdfed' : '#fff'}
                    stroke={color}
                    strokeWidth={2.5}
                  />
                  <path d={'M0 4.5H' + r + ' M' + r / 2 + ' 0V9'} stroke={color} strokeWidth={2} />
                </>
              )}
            </g>
            {select && (
              <rect
                width={r}
                height="14"
                fill="transparent"
                onClick={(e) => {
                  e.stopPropagation()
                  select(i)
                }}
              />
            )}
          </g>
        )
      })}
    </g>
  )
}

type Props = {
  plan: Plan
  db: Item[]
  en: boolean
  active: number
  select: (n: number) => void
  change: (p: Plan, i?: number) => void
  notify: (msg: string) => void
  pick: (i: number) => void
}
export function OpeningTools({ plan, en, active, select, change, notify }: Props) {
  const L = +en,
    T = (ar: string, english: string) => (en ? english : ar)
  const entries = plan.openings ?? [],
    current = entries[active]
  function add(kind: Opening['kind']) {
    const next = addOpening(plan, kind)
    if (!next) return notify(T('لا يوجد جدار يتسع لهذه الفتحة', 'No wall has enough space'))
    change(next)
    select(entries.length)
  }
  return (
    <div className="openingTools">
      <button onClick={() => add('door')}>
        <DoorOpen />
        {T('أضف بابًا', 'Add door')}
      </button>
      <button onClick={() => add('window')}>
        <PanelsTopLeft />
        {T('أضف نافذة', 'Add window')}
      </button>
      {entries.length > 0 && (
        <select
          aria-label={T('تحرير الفتحات', 'Edit openings')}
          value={current ? active : -1}
          onChange={(e) => select(+e.target.value)}
        >
          <option value="-1">{T('الأثاث', 'Furniture')}</option>
          {entries.map((o, i) => (
            <option key={i} value={i}>
              {openingLabel(plan, i, en)}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
export function OpeningEdit({ plan, en, active, select, change }: Props) {
  const L = +en,
    T = (ar: string, english: string) => (en ? english : ar)
  const entries = plan.openings ?? [],
    o = entries[active]
  if (!o) return null
  const { horizontal, length, depth } = openingFrame(plan, o)
  function update(changes: Partial<Opening>) {
    const next = { ...o, ...changes }
    if (changes.wall)
      next.offset = Math.max(0, Math.min(next.offset, openingFrame(plan, next).length - next.width))
    change({ ...plan, openings: entries.map((q, i) => (i === active ? next : q)) })
  }
  const start = horizontal ? T('اليسار', 'left') : T('الأعلى', 'top')
  const end = horizontal ? T('اليمين', 'right') : T('الأسفل', 'bottom')
  return (
    <div className="openingEdit">
      <div className="row">
        <strong>{openingLabel(plan, active, en)}</strong>
        <select
          aria-label={T('الجدار', 'Wall')}
          value={o.wall}
          onChange={(e) => update({ wall: e.target.value as Opening['wall'] })}
        >
          {Object.entries(walls).map(([key, labels]) => (
            <option key={key} value={key}>
              {labels[L]}
            </option>
          ))}
        </select>
        <button
          aria-label={T('حذف الفتحة', 'Remove opening')}
          onClick={() => {
            change({ ...plan, openings: entries.filter((_, i) => i !== active) })
            select(-1)
          }}
        >
          <Trash2 />
        </button>
        <button className="soft" onClick={() => select(-1)}>
          <Check />
          {T('تم', 'Done')}
        </button>
      </div>
      <div className="sizes">
        {(['width', 'offset'] as const).map((k) => {
          const title = k === 'width' ? T('العرض', 'Width') : T('من ', 'From ') + start
          const max =
            k === 'width'
              ? Math.min(length - o.offset, o.kind === 'door' ? depth : length)
              : length - o.width
          const min = k === 'width' ? 20 : 0
          return (
            <div key={k}>
              <small>
                {title} ({T('سم', 'cm')})
              </small>
              <div className="stepper" dir="ltr">
                <button
                  aria-label={T('إنقاص ', 'Decrease ') + title}
                  disabled={o[k] <= min}
                  onClick={() => update({ [k]: Math.max(min, o[k] - 5) })}
                >
                  <Minus />
                </button>
                <input
                  aria-label={title}
                  name={'opening-' + k}
                  type="number"
                  min={min}
                  max={max}
                  key={active + '-' + o[k]}
                  defaultValue={o[k]}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  onBlur={(e) => {
                    const field = e.currentTarget,
                      n = field.value === '' ? -1 : Number(field.value)
                    field.value = String(o[k])
                    if (n !== o[k]) update({ [k]: n })
                  }}
                />
                <button
                  aria-label={T('زيادة ', 'Increase ') + title}
                  disabled={o[k] >= max}
                  onClick={() => update({ [k]: Math.min(max, o[k] + 5) })}
                >
                  <Plus />
                </button>
              </div>
            </div>
          )
        })}
      </div>
      {o.kind === 'door' ? (
        <button className="flip" onClick={() => update({ reverse: !o.reverse })}>
          <ArrowLeftRight />
          {T('عكس المفصلة', 'Flip hinge')}
          <small>
            {T('يفتح للداخل من ', 'Swings inward from ')}
            {o.reverse ? end : start}
          </small>
        </button>
      ) : (
        <small>{T('النافذة لا تحجز مساحة على الأرض.', 'Windows reserve no floor space.')}</small>
      )}
    </div>
  )
}

export function Clearance({ plan, db, en, pick, select, notify, change }: Props) {
  const T = (ar: string, english: string) => (en ? english : ar)
  const hits = obstructions(plan, db)
  if (!plan.openings?.some((o) => o.kind === 'door')) return null
  if (!hits.length)
    return (
      <div className="pathStatus clear" aria-live="polite">
        <Check />
        {T('مسار الفتح خالٍ من الأثاث', 'Door swing clear of furniture')}
      </div>
    )
  return (
    <div className="pathStatus blocked" role="alert">
      {hits.map(({ door, item }) => {
        const name = db[plan.items[item].id].name[+en],
          label = openingLabel(plan, door, en).split(' · ')[0]
        return (
          <div className="hit" key={door + '-' + item}>
            <strong>
              <TriangleAlert />
              {name}
              {T(' يعوق فتح ', ' blocks ')}
              {label}
            </strong>
            <button
              onClick={() => {
                select(-1)
                pick(item)
              }}
            >
              <MousePointer2 />
              {T('تحديد', 'Select')}
            </button>
            <button
              onClick={() => {
                const next = clearPath(plan, item, db)
                if (!next)
                  return notify(
                    T('لم نجد موضعًا خاليًا على الشبكة', 'No clear position found on the grid'),
                  )
                change(next, item)
                select(-1)
              }}
            >
              {T('إبعاد القطعة', 'Move clear')}
            </button>
          </div>
        )
      })}
    </div>
  )
}
