import { preview } from 'vite'
import { chromium } from 'playwright'
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
let port = 4711
const start = () => preview({ preview: { port, strictPort: true, host: '127.0.0.1' } })
const server = await start().catch((e) => {
  if (!['EACCES', 'EADDRINUSE'].includes(e.code)) throw e
  port = 14711
  console.log('4711 reserved, using', port)
  return start()
})
const exe = path.join(
  process.env.LOCALAPPDATA || '.',
  'ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe',
)
let browser, p
const errors = []
const snap = (name) => p.screenshot({ path: path.resolve('qa/round11', name + '.png') })
const check = async () =>
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url() + ' overflow')
try {
  browser = await chromium.launch({
    executablePath: fs.existsSync(exe) ? exe : undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const mode = process.argv[2]
  for (const width of mode === 'before' ? [1440] : mode === 'edge' ? [360] : [1440, 390, 768, 360]) {
    p = await browser.newPage({
      hasTouch: true,
      reducedMotion: 'reduce',
      viewport: { width, height: width === 1440 ? 900 : 844 },
    })
    if (process.argv.includes('--no-artifacts')) {
      const capture = p.screenshot.bind(p)
      p.screenshot = () => capture()
    }
    p.setDefaultTimeout(12000)
    // Show the planner tools that are folded away by default.
    await p.addInitScript(() => sessionStorage.setItem('daar-planner-tools', 'all'))
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    const go = async (url) => {
      await p.goto('http://127.0.0.1:' + port + url)
      await p.waitForSelector('h1:visible')
      await check()
    }
    const click = (sel) => p.locator(sel).first().click()
    const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()

    const loc = (x) => p.locator(x).first()
    const shot = async (name, sel = 'form.returnSlip') => {
      await loc(sel).evaluate(async (el) => {
        await document.fonts.ready
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
      })
      await p.waitForTimeout(300)
      await check()
      await snap(name)
    }
    await go('/rooms/0')

    for (const i of [0, 1]) {
      await p.locator('.pin').nth(i).click()
      await click('dialog .actions button')
    }
    await click('.pin')
    await click('dialog a[href="/products/0"]')
    await click('a[href="/products/1"]')
    await btn('أضف للمخطط')
    await click('a[href="/studio"]')
    await btn('حفظ باسم')
    await p.fill('[name=title]', 'جلسة النافذة')
    await click('.saveForm button')
    const open = async () => {
      await click('.planTitle button')
      await click('.design .stLaunch')
      await p.waitForSelector('.stSvg')
    }
    await open()
    const piece = (i) => p.locator('.stSvg [role=button]').nth(i)
    await piece(2).tap()
    await click('.stPicker .later')
    await p.fill('.stBudget input', '1855')
    await click('.stSave')
    await p.waitForFunction(() => document.querySelector('.stMsg')?.textContent.includes('حُفظت'))
    if (mode === 'before') {
      await shot('before', '.stFees')
      console.log(await loc('.stFees').innerText(), await loc('.stCosts').innerText())
      await click('.stPicker .now')
      console.log(await loc('.stBudget').innerText())
      await click('.stUndo')
    }
    if (mode !== 'before') {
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

      const original = await state()
      const review = async () => {
        await loc('.shipLaunch').tap()
        await p.waitForSelector('.shipReview')
      }
      const cancel = async () => {
        await p.keyboard.press('Escape')
        await p.waitForSelector('.shipReview', { state: 'detached' })
      }
      const disabled = async () => loc('.shipApply').isDisabled()
      const savePlan = async () => {
        await click('.stSave')
        await p.waitForFunction(() => document.querySelector('.stMsg')?.textContent.match(/saved$|حُفظت/))
      }
      const leave = async () => {
        await click('.stExit')
        await p.keyboard.press('Escape')
      }
      const act = async () => {
        await loc('.shipApply').press('Enter')
        await p.waitForSelector('.shipReview', { state: 'detached' })
      }
      assert.ok(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
      await review()
      assert.equal(await loc('.ship-later').getAttribute('aria-pressed'), 'true')
      assert.equal(await loc('.shipPieces .moving').getAttribute('data-piece'), '1')
      await click('.ship-now')
      assert.ok(await disabled())
      if (mode === 'edge') await shot('edge', '.shipReview')
      if (mode === 'final') {
        assert.match(await loc('.shipBlock span').innerText(), /٣٬٢٩٠/)
        assert.match(await p.locator('.shipSaving strong').last().innerText(), /١٬٤٤٠/)
        if (width === 360) await shot('budget360', '.shipReview')
      }
      await click('.shipBlock button')
      assert.ok(!(await disabled()))
      await p.selectOption('.shipShop select', '1')
      assert.ok(await disabled())
      await cancel()
      await piece(0).tap()
      if (mode === 'final') {
        await click('.shipLock')
        await click('.shipLock')
        assert.equal(await loc('.stMsg').innerText(), '')
      }
      await click('.shipLock')
      await savePlan()
      await p.reload()
      await open()
      assert.equal(await loc('.shipLock').getAttribute('aria-pressed'), 'true')
      await review()
      await click('.ship-later')
      assert.ok(await disabled())
      await cancel()
      await click('.shipLock')
      await savePlan()
      await review()
      if (mode === 'final') {
        await shot('ar' + width, '.shipReview')
        if ([1440, 390].includes(width))
          await shot(width === 1440 ? 'ar-desktop' : 'ar-mobile', '.shipReview')
      }
      await cancel()
      await leave()
      await click('.lang')
      await open()
      await review()
      if (mode === 'final') {
        await shot('en' + width, '.shipReview')
        if ([1440, 390].includes(width)) await shot(width === 1440 ? 'desktop' : 'mobile', '.shipReview')
      }
      const pre = await state()
      await act()
      assert.deepEqual(await state(), pre)
      assert.equal(await p.locator('.stSvg [role=button].later').count(), 2)
      if (mode === 'final' && width === 1440) await shot('after', '.stMap')
      await click('.stUndo')
      assert.equal(await p.locator('.stSvg [role=button].later').count(), 1)
      await p.fill('.stBudget input', '3290')
      await review()
      await click('.ship-now')
      assert.ok(!(await disabled()))
      await act()
      await savePlan()
      const saved = await state()
      assert.deepEqual(saved.designs[0].schedule.steps, ['now', 'now', 'now'])
      assert.deepEqual(saved.cart, original.cart)
      assert.deepEqual(saved.orders, original.orders)
      await leave()
      await p.goBack()
      await p.goForward()
      await p.reload()
      await open()
      assert.equal(await p.locator('.stSvg [role=button].now').count(), 3)
      await piece(2).tap()
      await click('.stPicker .later')
      await savePlan()
      for (const field of ['price', 'stock']) {
        await review()
        const changed = await state()
        if (field === 'price') changed.db[0].price += 100
        else changed.db[1].stock = 0
        await state(changed)
        await click('.shipApply')
        await p.waitForSelector('.shipBlock')
        assert.ok(await disabled())
        assert.deepEqual(await state(), changed)
        await cancel()
        assert.ok(await loc('.stSave').isDisabled())
        await p.reload()
        await open()
        assert.ok(await loc('.shipLaunch').isDisabled())
        await savePlan()
      }
      await review()
      await click('.ship-now')
      assert.ok(await disabled())
      assert.match(await loc('.shipBlock').innerText(), /Insufficient combined stock/)
      await check()
    }
    console.log(width, 'OK')
    await p.close()
  }
  console.log(errors)
  assert.deepEqual(errors, [])
} catch (e) {
  if (p && !p.isClosed()) await snap('failure')
  console.error(errors)
  throw e
} finally {
  await browser?.close()
  await new Promise((r) => server.httpServer.close(r))
}
