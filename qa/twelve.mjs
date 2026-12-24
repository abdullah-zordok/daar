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
const snap = (name) => p.screenshot({ path: path.resolve('qa/round12', name + '.png') })
const check = async () =>
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url() + ' overflow')
try {
  browser = await chromium.launch({
    executablePath: fs.existsSync(exe) ? exe : undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const mode = process.argv[2]
  for (const width of mode === 'before' ? [1440] : mode === 'edge' ? [360] : [1440, 390, 768, 360]) {
    const context = await browser.newContext({
      hasTouch: true,
      reducedMotion: 'reduce',
      viewport: { width, height: width === 1440 ? 900 : 844 },
    })
    p = await context.newPage()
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

    await p.waitForSelector('.saveForm', { state: 'detached' })
    await go('/seller')
    for (const [id, value] of [
      ['0', '120.03'],
      ['1', '145.03'],
    ]) {
      await p.selectOption('select[aria-label="القطعة"]', id)
      await p.fill('[name=price]', value)
      await p.fill('[name=coupon]', '17')
      await click('form:has([name=coupon]) button.primary')
      // Stock-safe seller edits must finish the IndexedDB transaction before hard navigation.
      await p.waitForSelector('form[aria-busy="false"]:has([name=coupon])')
      assert.equal(await loc('[name=price]').inputValue(),value)
    }
    for (const id of [0, 6]) {
      await go('/products/' + id)
      await btn('أضف للسلة')
      await p.waitForSelector('[role=status] a[href="/cart"]')
    }
    await go('/cart')
    await p.check('.narrow input[type=checkbox]')
    const total = () => loc('main h2.row bdi').innerText()
    console.log('current', await total())
    await go('/studio')
    await open()
    await p.fill('.stBudget input', '400')
    await click('.stSave')
    await p.waitForFunction(() => document.querySelector('.stMsg')?.textContent.includes('حُفظت'))
    await click('.reviewnow')
    if (mode === 'before') {
      await shot('before', '.stReview')
      console.log(await loc('.stReview').innerText())
      await click('.stAdd')
      await p.waitForFunction(() => document.querySelector('.stReview [aria-live]')?.textContent)
      await go('/cart')
      console.log('after', await total())
      await shot('previous-cart', 'main h2.row')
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

      const initial = await state()
      const review = async () => {
        await click('.reviewnow')
        await p.waitForSelector('.delta')
      }
      const exit = async () => {
        await p.keyboard.press('Escape')
        await click('.stExit')
        await p.keyboard.press('Escape')
      }
      const readMoney = async (sel) =>
        Number(
          (await loc(sel).innerText())
            .replace(/[٠-٩]/g, (m) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(m)))
            .replace('٫', '.')
            .replace(/[,٬]/g, '')
            .match(/[0-9]+(?:\.[0-9]+)?/)[0],
        )
      const checkPrice = async () => {
        assert.equal(await readMoney('.deltaTotal'), 4008.7)
        assert.equal(await readMoney('.deltaIncrease'), 585.38)
      }
      assert.ok(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
      await checkPrice()
      await loc('.simulate').tap()
      assert.equal(await readMoney('.deltaIncrease'), 610.03)
      assert.ok(await loc('.stAdd').isDisabled())
      assert.deepEqual(await state(), initial)
      await loc('.actual').press('Space')
      await loc('.deltaKept summary').tap()
      assert.ok(await loc('.deltaKept small').isVisible())
      await checkPrice()
      if (mode === 'final') {
        await shot('ar' + width, '.delta')
        if ([390, 1440].includes(width)) await shot(width === 390 ? 'ar-mobile' : 'ar-desktop', '.delta')
      }
      await exit()
      await click('.lang')
      await open()
      await review()
      await checkPrice()
      if (mode === 'final') {
        await shot('en' + width, '.delta')
        if ([390, 1440].includes(width)) await shot(width === 390 ? 'mobile' : 'desktop', '.delta')
      }
      const second = await p.context().newPage()
      try {
        await second.goto(new URL('/cart', p.url()).href)
        const toggle = second.locator('.narrow input[type=checkbox]')
        const attempt = async () => {
          await click('.stAdd')
          await p.waitForSelector('.ack')
          assert.ok(await loc('.stAdd').isDisabled())
        }
        await toggle.uncheck()
        await attempt()
        assert.equal((await state()).coupon, false)
        assert.equal(await readMoney('.deltaIncrease'), 610.03)
        if (mode === 'edge') await shot('edge', '.delta')
        if (mode === 'final' && width === 360) {
          await shot('conflict', '.delta')
          await click('.simulate')
          assert.ok(await loc('.ack').isDisabled())
          await click('.actual')
        }
        await click('.ack')
        await second.getByRole('button', { name: 'Increase' }).nth(1).click()
        await attempt()
        assert.equal((await state()).cart['0-6'], 2)
        await click('.ack')
        await second.getByRole('button', { name: 'Decrease' }).nth(1).click()
        await toggle.check()
        await attempt()
        await checkPrice()
        await click('.ack')
      } finally {
        await second.close()
      }
      const expected = await loc('.deltaTotal').innerText()
      if (mode === 'final' && width === 360) {
        const race = await context.newPage()
        try {
          await race.goto(new URL('/studio', p.url()).href)
          for (const sel of ['.planTitle button', '.design .stLaunch', '.reviewnow'])
            await race.locator(sel).first().click()
          await Promise.all([loc('.stAdd').press('Enter'), race.locator('.stAdd').press('Enter')])
          const results = await Promise.all(
            [p, race].map(async (tab) => {
              const msg = tab.locator('.deltaMsg:is(.changed,.added)')
              await msg.waitFor()
              return msg.getAttribute('class')
            }),
          )
          assert.equal(results.filter((c) => c.includes('added')).length, 1)
          assert.equal(results.filter((c) => c.includes('changed')).length, 1)
        } finally {
          await race.close()
        }
      } else {
        await loc('.stAdd').press('Enter')
        await p.waitForSelector('.deltaMsg.added')
      }
      assert.ok(await loc('.stAdd').isDisabled())
      const data = await state()
      assert.deepEqual(data.cart, { '0-0': 1, '0-6': 1, '0-1': 1, '1-2': 1 })
      assert.ok(data.coupon)
      assert.deepEqual(data.orders, [])
      await exit()
      await go('/cart')
      assert.equal(await total(), expected)
      if (mode === 'final' && width === 1440) await shot('after', 'main h2.row')
      await p.goBack()
      await p.reload()
      await open()
      await review()
      assert.ok(await loc('.stAdd').isDisabled())
      assert.equal(await readMoney('.deltaIncrease'), 0)
      await check()
    }
    console.log(width, 'OK')
    await context.close()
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
