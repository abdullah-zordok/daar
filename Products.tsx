import React, { useState } from 'react'
import { catalog, materials, shops, model, submitProduct, review, type State, type Item } from './domain'
import { Plus } from 'lucide-react'
const urls = new WeakMap<Blob, string>()
export function productImage(s: State, v: Item) {
  const file = s.reviews[v.p]?.image
  if (!file) return '/p' + model(v) + '.webp'
  if (!urls.has(file)) urls.set(file, URL.createObjectURL(file))
  return urls.get(file)!
}
async function resize(file: File) {
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw Error()
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas'),
    side = Math.min(bitmap.width, bitmap.height)
  canvas.width = canvas.height = Math.min(side, 720)
  canvas
    .getContext('2d')!
    .drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    )
  bitmap.close()
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject()), 'image/webp', 0.84),
  )
}
type Props = { state: State; commit: (msg?: string) => void }
export function NewProduct({
  state: s,
  seller,
  commit,
  nav,
}: Props & { seller: number; nav: (url: string) => void }) {
  const [editing, set] = useState<number | null>(null),
    [kind, choose] = useState(0),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const T = (ar: string, en: string) => (s.en ? en : ar),
    L = +s.en
  const original = editing != null && editing >= 0 ? s.db[editing * 2] : null
  function open(id: number) {
    set(id)
    choose(id < 0 ? 0 : model(s.db[id * 2]))
    warn('')
  }
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget),
      n = (key: string) => Number(data.get(key)),
      image = data.get('file') as File
    const pair = [0, 1].map((i) => ({
      ...catalog[kind * 2],
      model: kind,
      name: ['ar', 'en'].map((k) => String(data.get(k)).trim()),
      m: n('material'),
      days: n('days'),
      w: n('w' + i),
      h: n('h' + i),
      d: n('d' + i),
      price: Math.round(n('price' + i) * 100),
      stock: n('stock' + i),
    }))
    wait(true)
    warn('')
    try {
      const file = image.size ? await resize(image) : undefined
      if (!submitProduct(s, seller, pair, file, original?.p))
        return warn(T('أدخل الاسمين ومقاسين مختلفين.', 'Enter both names and two distinct sizes.'))
      set(null)
      commit(T('أُرسل للمراجعة', 'Sent for review'))
    } catch {
      warn(
        T(
          'تعذرت قراءة الصورة. استخدم JPG أو PNG أو WebP حتى ٥ م.ب.',
          'Use a valid JPG, PNG or WebP up to 5 MB.',
        ),
      )
    } finally {
      wait(false)
    }
  }
  return (
    <div className="submission">
      {editing === null ? (
        <button className="soft" onClick={() => open(-1)}>
          <Plus />
          {T('إضافة منتج', 'Add product')}
        </button>
      ) : (
        <form className="create" onSubmit={send} key={editing}>
          <h3>{T('مواصفات القطعة', 'Product details')}</h3>
          <label>
            {T('الاسم بالعربية', 'Arabic name')}
            <input name="ar" dir="rtl" required maxLength={48} defaultValue={original?.name[0]} />
          </label>
          <label>
            {T('الاسم بالإنجليزية', 'English name')}
            <input name="en" dir="ltr" required maxLength={48} defaultValue={original?.name[1]} />
          </label>
          <label>
            {T('نموذج المعاينة', 'Preview model')}
            <select value={kind} onChange={(e) => choose(+e.target.value)}>
              {catalog
                .filter((v) => !(v.id % 2))
                .map((v) => (
                  <option key={v.p} value={v.p}>
                    {v.name[L]}
                  </option>
                ))}
            </select>
          </label>
          <div className="row">
            <img width="72" height="72" src={'/p' + kind + '.webp'} alt={catalog[kind * 2].name[L]} />
            <small>
              {T(
                'صورة محلية اختيارية حتى ٥ م.ب. يُستخدم النموذج عند غياب الصورة.',
                'Optional local image, up to 5 MB. Defaults to the model image.',
              )}
            </small>
          </div>
          <input
            type="file"
            name="file"
            aria-label={T('صورة المنتج', 'Product image')}
            accept="image/jpeg,image/png,image/webp"
          />
          <label>
            {T('الخامة', 'Material')}
            <select name="material" defaultValue={original?.m}>
              {materials.map((m, i) => (
                <option key={i} value={i}>
                  {m[L]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {T('أيام التجهيز', 'Lead time in days')}
            <input
              type="number"
              name="days"
              min="1"
              max="90"
              required
              defaultValue={original?.days || 3}
            />
          </label>
          {[0, 1].map((i) => {
            const v = original ? s.db[original.id + i] : catalog[kind * 2 + i]
            return (
              <fieldset key={kind + '-' + i}>
                <legend>
                  {T('المقاس', 'Variant')} {i + 1}
                </legend>
                {(['w', 'd', 'h', 'price', 'stock'] as const).map((k, j) => (
                  <label key={k}>
                    {
                      [
                        T('عرض سم', 'Width cm'),
                        T('عمق سم', 'Depth cm'),
                        T('ارتفاع سم', 'Height cm'),
                        T('السعر ر.س.', 'Price SAR'),
                        T('المخزون', 'Stock'),
                      ][j]
                    }
                    <input
                      type="number"
                      name={k + i}
                      required
                      min={j === 4 ? 0 : j === 3 ? 0.01 : 15}
                      max={j === 3 ? 100000 : j === 4 ? 999 : 500}
                      step={j === 3 ? 0.01 : 1}
                      defaultValue={j === 3 ? v.price / 100 : v[k]}
                    />
                  </label>
                ))}
              </fieldset>
            )
          })}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? '…' : T('إرسال للمراجعة', 'Submit for review')}
          </button>
          <button type="button" disabled={busy} onClick={() => set(null)}>
            {T('إلغاء', 'Cancel')}
          </button>
        </form>
      )}
      {Object.entries(s.reviews)
        .reverse()
        .map(([p, entry]) => {
          const v = s.db[Number(p) * 2]
          if (v.s !== seller) return null
          return (
            <div className="request" key={p}>
              <strong>{v.name[L]}</strong> ·{' '}
              {entry.status === 'pending'
                ? T('قيد المراجعة', 'Pending review')
                : entry.status === 'rejected'
                  ? T('مرفوض', 'Rejected')
                  : T('معتمد', 'Approved')}
              {entry.status === 'rejected' && (
                <>
                  <p>{entry.reason}</p>
                  <button onClick={() => open(v.p)}>
                    {T('تعديل وإعادة إرسال', 'Edit and resubmit')}
                  </button>
                </>
              )}
              {entry.status === 'approved' && s.stores[seller].visible && !s.hidden.includes(v.p) && (
                <button onClick={() => nav('/products/' + v.id)}>
                  {T('عرض المنتج', 'View product')}
                </button>
              )}
            </div>
          )
        })}
    </div>
  )
}
export function Queue({ state: s, commit }: Props) {
  const T = (ar: string, en: string) => (s.en ? en : ar),
    L = +s.en
  const pending = Object.keys(s.reviews)
    .map(Number)
    .filter((p) => s.reviews[p].status === 'pending')
  return (
    <section className="queue">
      <h2>{T('طلبات نشر المنتجات', 'Product submissions')}</h2>
      {!pending.length && <p>{T('لا طلبات معلّقة', 'No pending products')}</p>}
      {pending.map((p) => {
        const v = s.db[p * 2]
        function decide(ok: boolean, reason = '') {
          if (review(s, p, ok, reason))
            commit(ok ? T('اعتُمد المنتج', 'Product approved') : T('رُفض المنتج', 'Product rejected'))
        }
        return (
          <article key={p}>
            <img src={productImage(s, v)} alt={v.name[L]} />
            <div>
              <small>
                {shops[v.s][L]} · {materials[v.m][L]}
              </small>
              <h3>
                {v.name[L]} / {v.name[1 - L]}
              </h3>
              {[v, s.db[v.id + 1]].map((a) => (
                <div key={a.id}>
                  <bdi dir="ltr">
                    {a.w} × {a.d} × {a.h} {T('سم', 'cm')}
                  </bdi>{' '}
                  ·{' '}
                  {(a.price / 100).toLocaleString(T('ar-SA', 'en-US'), {
                    style: 'currency',
                    currency: 'SAR',
                  })}{' '}
                  · {T('المخزون', 'Stock')} {a.stock}
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                decide(false, String(new FormData(e.currentTarget).get('reason')))
              }}
            >
              <button className="primary" type="button" onClick={() => decide(true)}>
                {T('اعتماد المنتج', 'Approve product')}
              </button>
              <input
                name="reason"
                required
                pattern=".*\S.*"
                maxLength={160}
                placeholder={T('سبب الرفض', 'Rejection reason')}
              />
              <button>{T('رفض المنتج', 'Reject product')}</button>
            </form>
          </article>
        )
      })}
    </section>
  )
}
