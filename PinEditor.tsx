import React, { useState } from 'react'
import { pins, rooms, type State } from './domain'
export function PinEditor({ state: s, commit }: { state: State; commit: (msg: string) => void }) {
  const [room, choose] = useState(0),
    [idx, pick] = useState(0),
    [draft, set] = useState(s.points ?? pins),
    [invalid, fail] = useState(false)
  const T = (ar: string, en: string) => (s.en ? en : ar),
    L = +s.en,
    k = room * 3 + idx
  function move(u: number, v: number) {
    const placed = {
      ...draft[k],
      u: Math.max(0.08, Math.min(0.92, u)),
      v: Math.max(0.12, Math.min(0.88, v)),
    }
    if (
      (placed.v < 0.31 && (placed.u > 0.78 || placed.u < 0.22)) ||
      draft
        .slice(room * 3, room * 3 + 3)
        .some((p, i) => i !== idx && Math.hypot((p.u - placed.u) * 310, (p.v - placed.v) * 206) < 47)
    ) {
      fail(true)
      return
    }
    fail(false)
    set(draft.map((p, i) => (i === k ? placed : p)))
  }
  return (
    <details className="editor">
      <summary>{T('تعديل نقاط الغرف', 'Edit room pins')}</summary>
      <div className="actions">
        <select
          aria-label={T('الغرفة', 'Room')}
          value={room}
          onChange={(e) => {
            choose(+e.target.value)
            pick(0)
            fail(false)
          }}
        >
          {rooms.map((r, i) => (
            <option key={i} value={i}>
              {r[L]}
            </option>
          ))}
        </select>
        <select aria-label={T('النقطة', 'Pin')} value={idx} onChange={(e) => pick(+e.target.value)}>
          {draft.slice(room * 3, room * 3 + 3).map((p, i) => (
            <option key={i} value={i}>
              {s.db[p.variantId].name[L]}
            </option>
          ))}
        </select>
      </div>
      <p>
        {T(
          'اختر القطعة ثم اضغط مكان النقطة في الصورة.',
          'Choose a piece, then click its position in the photo.',
        )}
      </p>
      <div
        className="scene"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          move((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
        }}
      >
        <img src={'/room' + room + '.webp'} alt={rooms[room][L]} />
        {draft.slice(room * 3, room * 3 + 3).map((p, i) => (
          <button
            key={i}
            className={'pin ' + (idx === i ? 'active' : '')}
            style={{ left: p.u * 100 + '%', top: p.v * 100 + '%' }}
            aria-label={s.db[p.variantId].name[L]}
            onClick={(e) => {
              e.stopPropagation()
              pick(i)
            }}
          >
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
      <div className="actions">
        {(['u', 'v'] as const).map((a) => (
          <label key={a}>
            {a === 'u' ? T('أفقي', 'Horizontal') : T('عمودي', 'Vertical')}
            <input
              type="range"
              dir="ltr"
              min="0"
              max="100"
              value={Math.round(draft[k][a] * 100)}
              onChange={(e) =>
                move(
                  a === 'u' ? +e.target.value / 100 : draft[k].u,
                  a === 'v' ? +e.target.value / 100 : draft[k].v,
                )
              }
            />
          </label>
        ))}
      </div>
      {invalid && (
        <p role="alert">{T('اختر مكانًا أبعد عن الأزرار والنقاط.', 'Move away from other controls.')}</p>
      )}
      <div className="actions">
        <button
          className="primary"
          onClick={() => {
            s.points = draft
            commit(T('حُفظت النقاط', 'Pins saved'))
          }}
        >
          {T('حفظ النقاط', 'Save pins')}
        </button>
        <button
          onClick={() => {
            set(draft.map((p, i) => (Math.floor(i / 3) === room ? pins[i] : p)))
            fail(false)
          }}
        >
          {T('استعادة مواضع الغرفة', 'Restore room positions')}
        </button>
      </div>
    </details>
  )
}
