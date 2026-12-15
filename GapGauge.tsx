import { sides, type Side, type Gap } from './gaps'
import { Ruler } from 'lucide-react'
import { type Plan } from './domain'
import './gaps.css'

export function Dimension({
  g,
  plan,
  en,
  span,
}: {
  g: Gap
  plan: Plan
  en: boolean
  span?: [number, number]
}) {
  const { horizontal, from, sign, cross, cm } = g
  const end = from + sign * cm
  const unit = Math.min(Math.max(plan.w, plan.d) / 360, plan.w / 78, plan.d / 50)
  const point = (a: number, b: number) => (horizontal ? a + ' ' + b : b + ' ' + a)
  const tick = (a: number) => 'M' + point(a, cross - unit * 7) + 'L' + point(a, cross + unit * 7)
  const path = 'M' + point(from, cross) + 'L' + point(end, cross) + tick(from) + tick(end)
  const mid = (from + end) / 2
  const clamp = (v: number, size: number, pad: number) => Math.max(pad * unit, Math.min(size - pad * unit, v))
  // In a comparison put the two labels on opposite flanks of the selected footprint.
  const flank = span ? span[sign > 0 ? 0 : 1] - sign * (horizontal ? 18 : 38) * unit : null
  const x = clamp(horizontal ? mid : (flank ?? cross + (cross < plan.w / 2 ? 42 : -42) * unit), plan.w, 35)
  const y = clamp(horizontal ? (flank ?? cross + (cross < plan.d / 2 ? 21 : -21) * unit) : mid, plan.d, 14)
  const ink = g.cm === 0 ? '#a03920' : '#004f41'
  return (
    <g className="gapMarker" aria-hidden="true" pointerEvents="none">
      <path d={path} stroke="white" strokeWidth={6 * unit} fill="none" />
      <path d={path} stroke={ink} strokeWidth={3 * unit} fill="none" />
      {span && (
        <line
          x1={horizontal ? mid : cross}
          y1={horizontal ? cross : mid}
          x2={x}
          y2={y}
          stroke={ink}
          strokeWidth={unit * 1.5}
          strokeDasharray={3 * unit + ' ' + 2 * unit}
        />
      )}
      <g transform={'translate(' + x + ' ' + y + ') scale(' + unit + ')'}>
        <rect x="-32" y="-11" width="64" height="22" rx="6" fill={ink} stroke="white" />
        <text y="5" fontSize="14" fontWeight="700" fill="white" textAnchor="middle">
          {cm.toLocaleString(en ? 'en' : 'ar-EG') + (en ? ' cm' : ' سم')}
        </text>
      </g>
    </g>
  )
}

type Props = {
  children?: React.ReactNode
  preview: boolean
  en: boolean
  values: Record<Side, Gap> | null
  side: Side
  setSide: (s: Side) => void
  open: boolean
  toggle: () => void
  target: string
  setTarget: (v: string) => void
  name: string
  obstacle: string
  jump: () => void
}
export function GapGauge({
  children,
  preview,
  en,
  values,
  side,
  setSide,
  open,
  toggle,
  target,
  setTarget,
  name,
  obstacle,
  jump,
}: Props) {
  const T = (ar: string, eng: string) => (en ? eng : ar)
  const cm = (n: number) => n.toLocaleString(en ? 'en' : 'ar-EG') + T(' سم', ' cm')
  const g = values?.[side]
  const short = g ? +target - g.cm : 0
  const labels = en ? ['Left', 'Up', 'Down', 'Right'] : ['يسار', 'أعلى', 'أسفل', 'يمين']
  return (
    <div className="gauge">
      <div className="gaugeTop">
        <button aria-expanded={open} onClick={toggle}>
          <Ruler />
          {T('قياس الفراغ', 'Measure gaps')}
        </button>
        {open && <strong>{name}</strong>}
      </div>
      {open &&
        (values && g ? (
          <div className="gaugeRead">
            {preview && (
              <strong className="shiftCaption">
                {T('الفراغ بعد الإزاحة المقترحة', 'Gaps after proposed move')}
              </strong>
            )}
            <div className="gaugeSides" dir="ltr">
              {sides.map((s, i) => (
                <button key={s} data-side={s} aria-pressed={side === s} onClick={() => setSide(s)}>
                  <span>
                    {['←', '↑', '↓', '→'][i]} {labels[i]}
                  </span>
                  <b dir={en ? 'ltr' : 'rtl'}>{cm(values[s].cm)}</b>
                </button>
              ))}
            </div>
            {!preview && (
              <div className="gaugeInfo" aria-live="polite">
                <div>
                  {labels[sides.indexOf(side)]} ·{' '}
                  {g.clash ? T('تداخل', 'Overlap') : !g.cm ? T('ملامسة', 'Touching') : cm(g.cm)} ·{' '}
                  <b>{obstacle}</b>
                </div>
                {g.index >= 0 && <button onClick={jump}>{T('تحديد العائق', 'Select obstacle')}</button>}
              </div>
            )}
            <div className="gaugeGoal">
              <label>
                {T('المطلوب (سم)', 'Target (cm)')}
                <input
                  type="number"
                  min="0"
                  max="900"
                  step="1"
                  inputMode="numeric"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </label>
              <b aria-live="polite" className={short > 0 || g.clash ? 'low' : ''}>
                {target === ''
                  ? ''
                  : +target < 0 || +target > 900 || !Number.isInteger(+target)
                    ? T('أدخل عددًا صحيحًا من ٠ إلى ٩٠٠', 'Use 0–900 whole cm')
                    : short > 0
                      ? T('ينقصك ', 'Short by ') + cm(short)
                      : g.clash
                        ? T('تداخل', 'Overlap')
                        : T('الفراغ كافٍ', 'Target met')}
              </b>
            </div>
            {children}
            <small>
              {T(
                'قياس تقريبي في اتجاه واحد إلى الجدار أو قطعة أرضية. لا يضمن ممرًا متصلًا.',
                'Approximate distance to a wall or floor piece in one direction. A continuous route is not guaranteed.',
              )}
            </small>
          </div>
        ) : (
          <small>
            {T('اختر قطعة على الأرض لقياس الفراغ.', 'Select a floor piece to measure clearance.')}
          </small>
        ))}
    </div>
  )
}
