import assert from 'node:assert/strict'
import path from 'node:path'
import { initial, empty, saveBoard, saveDesign } from '../domain.ts'
export async function round9({ p, width, go, check, click }) {
  const dir = path.resolve('qa/round9')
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

    s.cart = { '1-2': 1, '2-4': 2 }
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
    await loc('.measure input').fill('460')
    await loc('.measure input').press('Tab')
    await open()
    assert.ok(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
    const piece = (i) => p.locator('.stSvg [role=button]').nth(i)
    await piece(0).tap()
    await loc('.stPicker .owned').tap()
    await piece(3).press('Enter')
    await loc('.stPicker .later').press('Space')
    await piece(4).tap()
    await click('.stPicker .owned')
    await click('.stUndo')
    await p.locator('.stRow button').nth(1).tap()
    assert.equal(await piece(1).getAttribute('aria-pressed'), 'true')
    p.once('dialog', (dlg) => dlg.dismiss())
    await click('.stExit')
    await click('.stSave')
    await p.waitForFunction(() => document.querySelector('.stMsg')?.textContent.match(/saved$|حُفظت/))
    const alias = width === 1440 ? 'desktop' : width === 390 ? 'mobile' : null
    await shot('plan', null, alias ? (en ? '' : 'ar-') + alias : null)
    await shot('fees', '.stFees', !en && width === 390 ? 'arabic' : null)
    await click('.reviewnow')
    await shot('preview', null, en && alias ? (width === 1440 ? 'feature' : 'feature-mobile') : null)
    await click('.stAdd')
    await p.waitForFunction(() => document.querySelector('.stReview [aria-live]')?.textContent)
    assert.ok(await loc('.stAdd').isDisabled())
    if (en && width === 1440) await shot('added', null, 'result')
    await p.keyboard.press('Escape')
    await click('.stExit')
    await p.keyboard.press('Escape')
    assert.equal(await loc('.measure input').inputValue(), '460')
    const saved = await state()
    assert.deepEqual(saved.designs[0].schedule.steps, ['owned', 'now', 'now', 'later', 'now'])
    assert.deepEqual(saved.plan, s.plan)
    assert.deepEqual(saved.cart, { '1-2': 1, '2-4': 2, '0-0': 1, [s.db[8].s + '-8']: 1 })
    await go('/designs')
    await click('.duoPlan .stLaunch')
    await click('.reviewnow')
    assert.ok(await loc('.stAdd').isDisabled())
    await p.keyboard.press('Escape')
    await click('.stExit')
    if (width < 700) await p.locator('.duoTabs button').nth(1).tap()
    await p.locator('.duoPick select').nth(1).selectOption('-1')
    await p.locator('.duoPlan .stLaunch').nth(1).tap()
    await loc('.stName input').fill('Copy')
    await loc('.stBudget input').fill('750')
    await click('.stSave')
    await p.waitForSelector('.stName', { state: 'detached' })
    const copy = await state()
    assert.equal(copy.designs[2].schedule.budget, 75000)
    assert.deepEqual(copy.designs.slice(0, 2), saved.designs)
    assert.deepEqual(copy.plan, s.plan)
    await click('.stExit')
    saved.db[0].price += 750
    saved.db[0].stock = 0
    saved.designs[0].plan.items.pop()
    await state(saved)
    await go('/studio')
    await open()
    assert.ok(await loc('.reviewnow').isDisabled())
    await click('.stSave')
    await p.waitForSelector('.stWarn', { state: 'detached' })
    await click('.reviewnow')
    assert.ok(await loc('.stAdd').isDisabled())
    assert.ok(await loc('.stReviewItem .later').isVisible())
    assert.deepEqual((await state()).cart, saved.cart)
    await check()
    console.log('Round9', tag, 'OK')
  }
}
