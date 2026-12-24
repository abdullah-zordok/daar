import { preview } from 'vite'
import { chromium } from 'playwright'
import { initial, empty, saveDesign, composeRoom } from '../domain.ts'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
const out = process.argv[2],
  base = process.argv[3] === 'before'
const server = await preview({
  build: { outDir: base ? path.join(out, 'baseline') : 'dist' },
  preview: { port: 5711, host: '127.0.0.1', strictPort: true },
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = [],
  perf = []
try {
  for (const width of [390, 1440, 360, 768])
    for (const en of [false, true]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        hasTouch: width < 900,
        reducedMotion: 'reduce',
      })
      const p = await context.newPage()
      p.setDefaultTimeout(4500)
      // Show the planner tools that are folded away by default.
      await p.addInitScript(() => sessionStorage.setItem('daar-planner-tools', 'all'))
      p.on('pageerror', (e) => errors.push(e.message))
      const url = 'http://127.0.0.1:5711/'
      const tag = (en ? 'en' : 'ar') + width
      const go = async (page, sel = 'main:visible') => {
        const t = Date.now()
        await p.goto(url + page)
        await p.waitForSelector(sel)
        await p.evaluate(() => document.fonts.ready)
        perf.push({
          tag,
          page,
          ms: Date.now() - t,
          bytes: await p.evaluate(() =>
            performance.getEntriesByType('resource').reduce((n, r) => n + r.transferSize, 0),
          ),
        })
      }
      const tap = async (sel) => p.locator(sel).first()[width < 900 ? 'tap' : 'click']()
      const shot = async (name, sel) => {
        await p.evaluate(async (sel) => {
          if (sel) document.querySelector(sel).scrollIntoView({ block: 'start' })
          else scrollTo(0, 0)
          await document.fonts.ready
          await Promise.allSettled([...document.images].map((i) => i.decode()))
        }, sel)
        await p.waitForTimeout(190)
        assert.ok(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          name + ' ' + tag + ' overflow',
        )
        await p.screenshot({
          path: path.join(out, (base ? 'before-' : 'after-') + tag + '-' + name + '.png'),
        })
      }
      const state = async (data) =>
        p.evaluate(
          (s) =>
            new Promise((ok, no) => {
              const q = indexedDB.open('daar-v1', 1)
              q.onsuccess = () => {
                const db = q.result,
                  tx = db.transaction('demo', s ? 'readwrite' : 'readonly'),
                  st = tx.objectStore('demo'),
                  v = s ? st.put(s, 1) : st.get(1)
                tx.oncomplete = () => {
                  db.close()
                  ok(v.result)
                }
                tx.onabort = no
              }
            }),
          data,
        )
      const s = initial()
      s.en = en
      s.plan = composeRoom(s, 5)
      s.cart = { '0-0': 1 }
      const chairs = (n, door = false) => ({
        ...empty(),
        budget: 28000,
        items: Array.from({ length: n }, (_, i) => ({ id: 0, x: 20 + i * 140, z: 20, a: 0 })),
        openings: door ? [{ kind: 'door', wall: 'top', width: 90, offset: 0, reverse: false }] : [],
      })
      s.db[2].price = s.db[0].price - 500
      saveDesign(s, en ? 'Alternative' : 'البديل', { ...chairs(1), items: [{ id: 2, x: 20, z: 20, a: 0 }] })
      saveDesign(s, en ? 'Hall door' : 'مدخل بباب', chairs(1, true))
      saveDesign(s, en ? 'Office' : 'المكتب', chairs(1))
      saveDesign(s, en ? 'Lounge' : 'الصالة', chairs(2))
      await go('')
      await state(s)
      await go('room-budget', '.roomBudget article')
      await shot('budget')
      if (base) {
        await context.close()
        continue
      }
      const apply = async () => {
        await tap('.hpApply')
        await p.waitForSelector('.hpPreview', { state: 'hidden' })
      }
      await p.locator('.roomBudget > button').press('Enter')
      await p.waitForSelector('.hpForm')
      await shot('empty')
      const room = async (n) => {
        if (n) await tap('.hpNew')
        await p.fill('[name=room]', s.designs[n].name)
        await p.selectOption('[name=design]', String(n))
        await tap('.hpForm .primary')
        await apply()
      }
      await room(0)
      await room(1)
      await p.selectOption('[name=design]', '2')
      await tap('.hpForm .primary')
      await shot('preview', '.hpPreview')
      await apply()
      await tap('.hpUndo')
      await p.waitForSelector('.hpUndo', { state: 'hidden' })
      assert.deepEqual((await state()).home.rooms[1].plan, chairs(1))
      assert.equal(await p.inputValue('[name=design]'), '1')
      await shot('rooms')
      if (width === 390) {
        await p.selectOption('[name=design]', '3')
        await tap('.hpForm .primary')
        if (en) assert.match((await p.locator('.hpPreview').innerText()).replace(/\s+/g, ' '), /3,965.*4,005/)
        await shot('price', '.hpPreview')
        await apply()
        await tap('.hpUndo')
        await p.waitForSelector('.hpUndo', { state: 'hidden' })
        assert.deepEqual((await state()).home.rooms[1].plan, chairs(1))
        assert.equal(await p.inputValue('[name=design]'), '1')
      }
      if (width === 360 && en) {
        const q = await context.newPage()
        await q.goto(url + 'home-plan')
        await q.fill('[name=room]', 'Living room')
        await q.click('.hpForm .primary')
        await q.click('.hpApply')
        await q.waitForSelector('.hpPreview', { state: 'hidden' })
        await q.close()
        await p.fill('[name=room]', 'My study')
        await tap('.hpForm .primary')
        await tap('.hpApply')
        await p.waitForSelector('.hpConflict')
        await shot('room-conflict', '.hpConflict')
        assert.deepEqual(
          (await state()).home.rooms.map((r) => r.name),
          ['Living room', 'Office'],
        )
        await tap('.hpConflict button')
        await p.waitForSelector('.hpForm')
      }

      await go('home-plan/purchases', '.hpShop')
      await p.locator('.hpPhase').nth(1).selectOption('owned')
      await apply()
      await tap('.hpReview')
      await shot('shop', '.hpShop')
      if (width === 390 && en) {
        const q = await context.newPage()
        await q.goto(url + 'seller')
        await q.fill('[name=qty]', '5')
        await q.locator('form:has([name=qty]) .primary').click()
        await q.waitForSelector('#root > [role=status]')
        await q.close()
        await tap('.hpConfirm')
        await p.waitForSelector('.hpConflict')
        await shot('conflict', '.hpConflict')
        assert.equal((await state()).cart['0-0'], 1)
        await go('home-plan/purchases', '.hpShop')
        await tap('.hpReview')
        await p.evaluate(() => {
          const fn = IDBObjectStore.prototype.put
          IDBObjectStore.prototype.put = function () {
            IDBObjectStore.prototype.put = fn
            throw new DOMException('Test failure', 'QuotaExceededError')
          }
        })
        await tap('.hpConfirm')
        await p.waitForFunction(() => document.querySelector('.hpMessage').innerText.includes('not saved'))
        assert.equal((await state()).cart['0-0'], 1)
      }
      await p.locator('.hpConfirm').evaluate((e) => {
        e.click()
        e.click()
      })
      await p.waitForSelector('.hpConfirm', { state: 'hidden' })
      await p.reload()
      await p.waitForSelector('.hpReview')
      assert.equal((await state()).cart['0-0'], 2)
      assert.ok(await p.isDisabled('.hpReview'))
      await tap('.hpReceipt .actions button:last-child')
      await tap('main .primary.wide')
      await p.waitForURL('**/checkout')
      await p.selectOption('[name=city]', '0')
      await tap('main .primary.wide')
      await p.waitForURL('**/success/1001')
      await go('seller', '.shipment')
      for (let i = 0; i < 3; i++) await tap('.shipment > button')
      await go('home-plan/arrival', '.hpTarget')
      const assign = async (i, n) => {
        await p.selectOption('.hpUnit', { index: i })
        await p.selectOption('.hpTarget', { index: n })
        await tap('.hpMove')
        await apply()
      }
      await assign(0, 1)
      if (width === 390) {
        const changeOffice = async (i) => {
          await go('home-plan', '.hpForm')
          await p.locator('.roomsRow button').nth(1).click()
          await p.selectOption('[name=design]', String(i))
          await tap('.hpForm .primary')
        }
        await changeOffice(2)
        await apply()
        await go('home-plan/arrival', '.hpTarget')
        await p.selectOption('.hpUnit', { index: 0 })
        await p.selectOption('.hpTarget', { index: 3 })
        await tap('.hpMove')
        await p.waitForFunction(() => /Door swing|الباب/.test(document.querySelector('.hpMessage').innerText))
        assert.equal(await p.locator('.hpApply').count(), 0)
        assert.equal((await state()).home.rooms[0].slots[0].receipt, '1001/0/0/1')
        await shot('blocked-move', '.hpArrival')
        await changeOffice(1)
        await apply()
        await go('home-plan/arrival', '.hpTarget')
      }
      await assign(1, 3)
      if (width === 390) {
        const before = await state()
        await go('home-plan', '.hpForm')
        await p.locator('.roomsRow button').nth(1).click()
        await p.selectOption('[name=design]', '2')
        await tap('.hpForm .primary')
        await p.waitForSelector('.hpBlocked')
        assert.equal(await p.locator('.hpApply').count(), 0)
        await shot('blocked-version', '.hpPreview')
        await tap('.hpBlocked')
        await p.waitForSelector('.houseMap button:focus')
        assert.deepEqual((await state()).home, before.home)
        await go('home-plan/arrival', '.hpTarget')
      }
      await shot('arrival', '.hpArrival')
      const linked = await state()
      assert.equal(linked.home.rooms[1].slots[0].receipt, '1001/0/0/2')
      await go('orders/1001', '.startReturn')
      await tap('.startReturn')
      await tap('[data-unit="1"]')
      await p.selectOption('[name=reason]', '1')
      await shot('return', '.returnSlip')
      await tap('form.returnSlip .primary')
      await p.waitForSelector('.pending')
      if (width === 390) {
        await go('home-plan/purchases', '.hpShop')
        assert.ok(await p.isDisabled('.hpReview'))
        assert.ok(await p.locator('.hpPhase').first().isDisabled())
      }
      await go('admin', '.reviewReturn')
      await p.fill('[name=decision]', 'OK')
      await tap('.reviewReturn .primary')
      await p.waitForSelector('#root > [role=status]')
      await go('seller', '.inspection')
      await p.selectOption('[name=good]', '1')
      await tap('.inspection .primary')
      await p.waitForSelector('.received')
      await go('home-plan/purchases', '.hpShop')
      assert.deepEqual(await p.locator('.hpPhase').evaluateAll((els) => els.map((e) => e.value)), [
        'now',
        'owned',
        'owned',
      ])
      assert.ok(await p.isEnabled('.hpReview'))
      await shot('returned', '.hpShop')
      const returned = await state()
      await p.locator('.hpPhase').first().selectOption('later')
      await apply()
      await p.reload()
      await p.waitForSelector('.hpPhase')
      assert.deepEqual(await p.locator('.hpPhase').evaluateAll((els) => els.map((e) => e.value)), [
        'later',
        'owned',
        'owned',
      ])
      assert.deepEqual((await state()).orders, returned.orders)
      assert.ok(await p.isDisabled('.hpReview'))
      await shot('deferred', '.hpShop')
      await p.goBack()
      await p.waitForSelector('.received')
      console.log(tag, 'PASS')
      await context.close()
    }
  assert.deepEqual(errors, [])
} finally {
  fs.writeFileSync(
    path.join(out, base ? 'before-perf.json' : 'after-perf.json'),
    JSON.stringify(perf, null, 2),
  )
  await browser.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
