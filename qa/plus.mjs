import { requestReturn, decide, receive } from '../returns.ts'
import assert from 'node:assert/strict'
import path from 'node:path'
import { initial, empty, confirmOrder, saveDesign } from '../domain.ts'
export async function plus({ p, width, go, check, click }) {
  const dir = path.resolve('qa/round9-plus')
  const loc = (sel) => p.locator(sel).first()
  const state = (data) =>
    p.evaluate(
      (data) =>
        new Promise((resolve, reject) => {
          const r = indexedDB.open('daar-v1', 1)
          r.onerror = reject
          r.onsuccess = () => {
            const t = r.result.transaction('demo', 'readwrite'),
              store = t.objectStore('demo')
            const q = data ? store.put(data, 1) : store.get(1)
            t.oncomplete = () => {
              r.result.close()
              resolve(q.result)
            }
            t.onabort = reject
          }
        }),
      data,
    )
  for (const en of [false, true]) {
    const tag = (en ? 'en' : 'ar') + width
    async function shot(name, focus, alias) {
      await p.evaluate(async () => {
        await document.fonts.ready
        await Promise.allSettled([...document.images].map((i) => i.decode()))
      })
      if (focus)
        await loc(focus).evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }))
      else if (name === 'plan') await loc('.staging').evaluate((el) => (el.scrollTop = 0))
      await p.waitForTimeout(280)
      await check()
      for (const key of [name + '-' + tag, alias].filter(Boolean))
        await p.screenshot({ path: path.join(dir, key + '.png') })
    }
    await go('/rooms/0')
    const s = initial()
    s.en = en

    s.cart = { '0-0': 2, '1-2': 1, [s.db[8].s + '-8']: 1 }
    confirmOrder(s)
    for (const part of s.orders[0].parts) part.step = part.s === 1 ? 2 : 3
    s.cart = { '2-4': 2 }
    const a = {
      ...empty(),
      budget: 35000,
      items: [
        { id: 0, x: 34, z: 40, a: 0 },
        { id: 0, x: 258, z: 40, a: 0 },
        { id: 2, x: 176, z: 30, a: 0 },
        { id: 1, x: 45, z: 180, a: 90 },
        { id: 8, x: 174, z: 150, a: 0 },
      ],
      openings: [{ kind: 'door', wall: 'right', offset: 215, width: 80, reverse: false }],
    }
    saveDesign(s, 'B', { ...a, items: a.items.slice(0, 1) })
    saveDesign(s, en ? 'Window seating' : 'جلسة النافذة', a)
    s.plan = structuredClone(a)
    delete s.boards
    await state(s)
    await go('/studio')
    const open = async () => {
      await click('.planTitle button')
      await loc('.design .stLaunch').tap()
      await p.waitForSelector('.stSvg')
    }

    await open()
    await p.locator('.stSvg [role=button]').nth(3).press('Enter')
    await loc('.stPicker .owned').tap()
    await click('.reviewnow')
    assert.ok(await loc('.stReview .delAlert').isVisible())
    await p.keyboard.press('Escape')
    await loc('.delLaunch').tap()
    assert.ok(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
    const alias = width === 1440 ? 'desktop' : width === 390 ? 'mobile' : null
    const choose = (i, k) => p.locator('.delUnit select').nth(i).selectOption(String(k))
    assert.equal(await p.locator('.delUnit select').count(), 3)
    await p.locator('.delFilters button').nth(1).tap()
    assert.equal(await p.locator('.delUnit').count(), 3)
    await choose(0, 0)
    await click('.delReset')
    await choose(0, 0)
    await choose(1, 1)
    await shot('preview', null, alias ? (en ? '' : 'ar-') + alias : null)
    await loc('.delApply').press('Enter')
    await click('.stUndo')
    assert.equal(await p.locator('.stSvg .owned').count(), 1)
    await click('.delLaunch')
    await choose(0, 0)
    await choose(1, 1)
    await click('.delApply')
    await click('.stSave')
    const saved = () =>
      p.waitForFunction(() => document.querySelector('.stMsg')?.textContent.match(/saved$|حُفظت/))
    await saved()
    const data = await state()
    assert.deepEqual(data.orders, s.orders)
    assert.deepEqual(data.cart, s.cart)
    assert.deepEqual(data.designs[0].schedule.steps, ['owned', 'owned', 'now', 'owned', 'now'])
    if (en && width === 1440) await shot('saved', null, 'result')
    await click('.stExit')
    await p.locator('.design .stLaunch').nth(1).tap()
    await click('.delLaunch')
    assert.equal(await p.locator('.delUnit select').count(), 0)
    await p.keyboard.press('Escape')
    await click('.stExit')
    const part = data.orders[0].parts[0]
    requestReturn(part, 0, 1, 1)
    decide(part, part.returns[0], true, 'ok')
    receive(part, part.returns[0], 1, data.db, 0)
    data.designs[0].plan.items.reverse()
    await state(data)
    await go('/studio')
    await open()
    assert.ok(await loc('.staging>.delAlert').isVisible())
    assert.ok(await loc('.reviewnow').isDisabled())
    if (!en && width === 390) await shot('review', null, 'arabic')
    await click('.delLaunch')
    await shot('return', '.delNote', en && alias ? (width === 1440 ? 'feature' : 'feature-mobile') : null)
    await choose(0, -1)
    await click('.delApply')
    await click('.stUndo')
    await click('.stSave')
    await saved()
    const result = await state()
    assert.deepEqual(result.designs[0].schedule.steps, ['now', 'owned', 'now', 'later', 'owned'])
    assert.deepEqual(result.orders, data.orders)
    assert.deepEqual(result.cart, data.cart)
    await check()
    console.log('Plus', tag, 'OK')
  }
}
