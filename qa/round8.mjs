import assert from 'node:assert/strict'
import path from 'node:path'
import { initial, empty, saveBoard, saveDesign } from '../domain.ts'
export async function round8({ p, width, go, check, click }) {
  const dir = path.resolve('qa/round8')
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
      if (name === 'differences' && width < 700)
        await loc('.duoSummary').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
      else if (focus)
        await loc(focus).evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }))
      else await p.evaluate(() => scrollTo(0, 0))
      await p.waitForTimeout(280)
      await check()
      for (const key of [name + '-' + tag, alias].filter(Boolean))
        await p.screenshot({ path: path.join(dir, key + '.png') })
    }
    await go('/rooms/0')
    const s = initial()
    s.en = en
    s.cart = { '1-2': 1 }

    const mobile = width < 700
    const chair = { id: 0, x: 45, z: 32, a: 0 }
    const a = {
      ...empty(),
      items: [chair, { ...chair, x: 195 }, { id: 2, x: 150, z: 46, a: 0 }, { id: 4, x: 95, z: 230, a: 0 }],
      openings: [
        { kind: 'door', wall: 'right', offset: 45, width: 85, reverse: false },
        { kind: 'window', wall: 'bottom', offset: 120, width: 130, reverse: false },
      ],
    }
    const b = {
      ...empty(),
      w: 340,
      d: 260,
      items: [
        { ...chair, x: 25, z: 32, a: 90 },
        { id: 1, x: 145, z: 30, a: 0 },
        { id: 4, x: 265, z: 85, a: 90 },
        { id: 8, x: 115, z: 147, a: 0 },
      ],
      openings: [{ kind: 'door', wall: 'bottom', offset: 8, width: 85, reverse: false }],
    }
    saveDesign(s, en ? 'Older plan' : 'تصميم قديم', { ...empty(), items: [chair] })
    saveDesign(s, en ? 'Same layout' : 'توزيع مطابق', a)
    saveDesign(s, en ? 'Evening lounge' : 'مجلس المساء', b)
    saveDesign(s, en ? 'Window seating' : 'جلسة النافذة', a)
    s.db[0].stock = 1
    s.plan = { ...empty(), items: [chair] }
    delete s.boards
    await state(s)
    await go('/studio')
    const widthField = loc('.measure input')
    await widthField.fill('460')
    await widthField.press('Tab')
    await click('.planTitle button')
    await loc('.compareStart').tap()
    await p.waitForSelector('.duoSvg')
    assert.ok(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
    const sides = p.locator('.duoPlan')
    const tabs = p.locator('.duoTabs button')
    const row = (id) => loc('.diffItem[data-id="' + id + '"]')
    const drawn = (i, id) => sides.nth(i).locator('g[data-id="' + id + '"]')
    const scale = (i) =>
      sides
        .nth(i)
        .locator('svg.duoSvg')
        .evaluate((el) => el.getScreenCTM().a)
    const firstScale = await scale(0)
    assert.equal(await drawn(0, 0).count(), 2)
    assert.equal(await p.locator('.diffItem').count(), 5)
    assert.equal(await row(0).locator('.deficit').count(), 1)
    assert.equal(await p.locator('.duoMakers tbody').count(), 4)
    assert.equal(await p.locator('.duoSvg [data-kind=door]').count(), 2)
    await shot('pair', null, !en && width === 1440 ? 'desktop' : !en && width === 390 ? 'mobile' : '')
    await drawn(0, 4).first().press('Enter')
    assert.equal(await row(4).getAttribute('aria-pressed'), 'true')
    assert.equal(await drawn(1, 4).first().getAttribute('aria-pressed'), 'true')
    if (mobile) {
      await tabs.nth(0).press('ArrowRight')
      assert.ok(await sides.nth(1).isVisible())
    }
    assert.ok(Math.abs(firstScale - (await scale(1))) < 0.0001)
    await drawn(1, 1).first().tap()
    assert.equal(await row(1).getAttribute('aria-pressed'), 'true')
    await click('.jumpDiff')
    assert.ok(await row(1).evaluate((el) => document.activeElement === el))
    await row(0).press('Enter')
    assert.equal(
      await drawn(0, 0).evaluateAll((els) => els.every((e) => e.getAttribute('aria-pressed') === 'true')),
      true,
    )
    await shot(
      'differences',
      '.duoList',
      en && width === 1440 ? 'feature' : en && width === 390 ? 'feature-mobile' : '',
    )
    await shot('makers', '.duoMakers', '')
    if (mobile) {
      await tabs.nth(0).tap()
      await p.waitForFunction(
        () => document.querySelector('.duoPlan.front').getBoundingClientRect().top >= 50,
      )
    }
    const cost = await loc('.duoSummary div:last-child strong').innerText()
    await click('.flipPlans')
    assert.notEqual(await loc('.duoSummary div:last-child strong').innerText(), cost)
    assert.equal(await sides.first().locator('select').inputValue(), '1')
    await shot('reversed', null, !en && width === 1440 ? 'arabic' : '')
    await sides.first().locator('select').selectOption('2')
    assert.match(await loc('.duoSummary').innerText(), en ? /Same dimensions/ : /نفس الأبعاد/)
    await sides.first().locator('select').selectOption('3')
    assert.equal(await sides.first().locator('[data-kind]').count(), 0)
    await sides.first().locator('select').selectOption('1')
    await click('.openPlan')
    await p.waitForSelector('dialog[open]')
    await p.keyboard.press('Escape')
    await p.waitForSelector('dialog[open]', { state: 'detached' })
    assert.deepEqual((await state()).designs, s.designs)
    await click('.openPlan')
    await p.fill('[name=backup]', s.designs[0].name)
    assert.ok(await loc('.protectPlan .primary').isDisabled())
    await p.fill('[name=backup]', en ? 'My working draft' : 'مسودّة العمل')
    await shot('backup', null, '')
    await p.evaluate(() => {
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function () {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Simulated quota error', 'QuotaExceededError')
      }
    })
    await click('.protectPlan .primary')
    await p.waitForSelector('.protectPlan p[role=alert]')
    await shot('storage', null, '')
    assert.equal(await p.locator('dialog[open]').count(), 1)
    assert.deepEqual((await state()).designs, s.designs)
    await click('.protectPlan .primary')
    await p.waitForSelector('.workspace')
    assert.equal(await widthField.inputValue(), '340')
    await shot('editor', null, en && width === 1440 ? 'result' : '')
    await p.getByRole('button', { name: en ? 'Undo' : 'تراجع', exact: true }).click()
    assert.equal(await widthField.inputValue(), '460')
    const after = await state()
    assert.equal(after.designs[0].plan.w, 460)
    assert.deepEqual(after.designs.slice(1), s.designs)
    assert.deepEqual(after.cart, s.cart)
    assert.deepEqual(after.plan, s.plan)
    after.db[0].price += 700
    await state(after)
    await go('/designs')
    await sides.first().locator('select').selectOption('2')
    if (mobile) await tabs.nth(1).tap()
    await sides.nth(1).locator('select').selectOption('1')
    assert.ok((await row(0).innerText()).includes(en ? '1,297' : '١٬٢٩٧'))
    await check()
    console.log('Round 8', tag, 'OK')
  }
}
