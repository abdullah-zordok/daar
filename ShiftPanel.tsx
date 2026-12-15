import { opposite, type Move, type suggest } from './shift'
import { type Side, type Gap } from './gaps'
import { type Place } from './domain'

export function ShiftPanel({
  result,
  preview,
  side,
  before,
  start,
  cancel,
  apply,
  setTarget,
  label,
  door,
  en,
  origin,
  index,
}: {
  result: NonNullable<ReturnType<typeof suggest>>
  preview: boolean
  side: Side
  before: Record<Side, Gap>
  start: () => void
  cancel: () => void
  apply: (m: Move) => void
  setTarget: (v: string) => void
  label: (i: number) => string
  door: (i: number) => string
  en: boolean
  origin: Place
  index: number
}) {
  const T = (ar: string, eng: string) => (en ? eng : ar)
  const n = (v: number) => v.toLocaleString(en ? 'en' : 'ar-EG')
  const cm = (v: number) => n(v) + T(' سم', ' cm')
  const names = {
    left: T('يسار', 'Left'),
    right: T('يمين', 'Right'),
    up: T('أعلى', 'Up'),
    down: T('أسفل', 'Down'),
  }
  const back = opposite[side]
  if (result.kind !== 'move') {
    const i = result.index
    const reason =
      result.kind === 'carry'
        ? T('انقل القطعة المحمولة أولًا', 'Move the supported piece first') + ' · ' + label(i)
        : result.kind === 'overlap'
          ? T('عالج التداخل أولًا', 'Resolve overlap first') + ' · ' + label(i)
          : result.kind === 'door'
            ? T('مسار فتح ', 'Swing of ') + door(i)
            : result.kind === 'wall'
              ? T('جدار الغرفة', 'Room wall')
              : label(i)
    return (
      <div className="shiftBlocked" aria-live="polite">
        <b>
          {T('تعذّرت الإزاحة', 'Move blocked')} · {reason}
        </b>
        {result.max > before[side].cm && (
          <button onClick={() => setTarget(String(result.max))}>
            {T('استخدم أقصى فراغ متاح', 'Use maximum gap')} · {cm(result.max)}
          </button>
        )}
      </div>
    )
  }
  if (!preview)
    return (
      <button className="shiftStart" onClick={start}>
        {T('عاين الإزاحة', 'Preview move')} · {names[back]} {cm(result.distance)}
      </button>
    )
  const axis = before[side].horizontal ? 'x' : 'z'
  const row = (text: string, a: number, b: number) => (
    <div>
      <span>{text}</span>
      <b>{n(a)}</b>
      <b>{n(b)}</b>
    </div>
  )
  return (
    <div className="shiftReview">
      <strong>
        {T('معاينة', 'Preview')} · {names[back]} {cm(result.distance)}
      </strong>
      <div className="shiftTable" aria-live="polite">
        <div>
          <span>{T('بالسنتيمتر', 'In cm')}</span>
          <span>{T('قبل ⋯', 'Before ⋯')}</span>
          <span>{T('بعد ━', 'After ━')}</span>
        </div>
        {row(T('الموضع ', 'Position ') + axis.toUpperCase(), origin[axis], result.next.items[index][axis])}
        {row(names[side], before[side].cm, result.after[side].cm)}
        {row(names[back], before[back].cm, result.after[back].cm)}
      </div>
      <div className="shiftActions">
        <button className="shiftApply" onClick={() => apply(result)}>
          {T('طبّق الإزاحة', 'Apply move')}
        </button>
        <button onClick={cancel}>{T('إلغاء', 'Cancel')}</button>
      </div>
    </div>
  )
}
