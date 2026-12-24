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
const snap = (name) => p.screenshot({ path: path.resolve('qa/round15', name + '.png') })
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
        if (el.matches('.gaugeTop'))
          window.scrollBy({ top: innerWidth > 550 ? -102 : -48, behavior: 'instant' })
      })
      await p.waitForTimeout(300)
      await check()
      await snap(name)
    }

    await go('/rooms/0')

    await click('footer a[href="/seller"]')
    if (mode === 'before') {
      await loc('[name=qty]').fill('9')
      await shot('before', 'form:has([name=qty])')
      for (const id of ['1', '0']) {
        await p.selectOption('select[aria-label="القطعة"]', id)
        console.log(id, await loc('[name=qty]').inputValue())
      }
    } else {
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

      const tap = (sel) => loc(sel).tap()
      const field = (id) => loc('[data-count="' + id + '"]')
      const start = () => tap('.inventoryOpen')
      const review = async () => {
        await loc('.countReview').press('Enter')
        await loc('.countApply').waitFor()
        assert.ok(await loc('.countApply').isDisabled())
        await loc('.countCheck').press('Space')
        assert.ok(await loc('.countApply').isEnabled())
      }
      const view = async (name) => {
        await loc('.stocktake').evaluate(async (el) => {
          await document.fonts.ready
          el.scrollIntoView({ block: 'start', behavior: 'instant' })
          window.scrollBy(0, -10)
        })
        await p.waitForTimeout(200)
        await check()
        await snap(name)
      }
      await p.locator('main select').first().selectOption('1')
      await start()
      assert.equal(await field(0).count(), 0)
      await field(2).fill('3')
      await p.goBack()
      await p.locator('main select').first().selectOption('0')
      await start()
      assert.equal(await field(2).count(), 0)
      await field(0).fill('١٠٠٠')
      assert.ok(await loc('.countReview').isDisabled())
      await field(0).fill('١٢')
      await tap('.countReset')
      assert.equal(await field(0).inputValue(), '')
      await field(0).fill('٠')
      await field(1).fill('12')
      await tap('.countTools button')
      await p.waitForFunction(() => document.activeElement.dataset.count === '6')
      await field(6).fill('6')
      await tap('.countTools input')
      assert.equal(await p.locator('[data-count]').count(), 2)
      await field(1).fill('')
      await field(1).pressSequentially('72')
      assert.equal(await field(1).inputValue(), '72')
      await field(1).fill('12')
      await tap('.countTools input')
      if (mode === 'edge') await view('edge-form')
      if (mode === 'final')
        await view(width === 1440 ? 'ar-desktop' : width === 390 ? 'ar-mobile' : 'ar' + width)
      await tap('.lang')
      assert.equal(await field(0).inputValue(), '٠')
      if (mode === 'final') await view(width === 1440 ? 'desktop' : width === 390 ? 'mobile' : 'en' + width)
      await review()
      assert.equal(await p.locator('.countRow').count(), 2)
      await tap('.countActions button:first-child')
      await review()
      const second = await context.newPage()
      second.setDefaultTimeout(7000)
      const visit = async (path) => {
        await second.goto(new URL(path, p.url()).href)
        await second.waitForSelector('h1')
      }
      await visit('/seller')
      await second.fill('[name=coupon]', '12')
      await second.selectOption('[name=image]', 'scene')
      await second.locator('form:has([name=qty]) .primary').click()
      await second.getByText('Changes saved').waitFor()
      await visit('/products/0')
      await second.getByRole('button', { name: 'Add to bag', exact: true }).first().click()
      if (width === 360) {
        // Hard navigation right after a legacy full-record write must not lose the cart.
        await visit('/checkout')
        assert.equal((await state()).cart['0-0'], 1)
      } else {
        await second.locator('[role=status] a[href="/cart"]').click()
        await second.waitForURL('**/cart')
        await second.locator('main button.primary.wide').click()
        await second.waitForURL('**/checkout')
      }
      await second.check('main input[type=checkbox]')
      await second.selectOption('[name=city]', '0')
      await second.locator('main .primary').first().click()
      await second.waitForURL('**/success/1001')
      let pre = await state()
      assert.equal(pre.db[0].stock, 5)
      await tap('.countApply')
      await loc('.countConflict').waitFor()
      assert.deepEqual(await state(), pre)
      assert.equal(await field(1).inputValue(), '12')
      assert.equal(await field(0).inputValue(), '')
      assert.ok(await loc('.countReview').isDisabled())
      if (mode === 'edge') await view('edge')
      await field(0).fill('٠')
      await review()
      let revision = 2
      if (width === 360) {
        await visit('/seller')
        for (let step = 0; step < 3; step++) await second.locator('.shipment button').first().click()
        assert.equal((await state()).orders[0].parts[0].step, 3)
        await visit('/orders/1001')
        await second.locator('.startReturn').first().click()
        await second.selectOption('[name=reason]', '1')
        await second.locator('form.returnSlip button.primary').click()
        await second.waitForSelector('.pending')
        assert.ok((await state()).orders[0].parts[0].returns.length)
        await visit('/admin')
        await second.fill('[name=decision]', 'Approved for restocking')
        await second.locator('.reviewReturn .primary').click()
        await state()
        await visit('/seller')
        await second.selectOption('[name=good]', '1')
        await second.locator('.inspection button').click()
        await second.waitForSelector('.received')
        pre = await state()
        assert.equal(pre.db[0].stock, 6)
        await tap('.countApply')
        await loc('.countConflict').waitFor()
        assert.deepEqual(await state(), pre)
        assert.equal(await field(1).inputValue(), '12')
        await field(0).fill('0')
        await review()
        revision = 3
        if (mode === 'final') await view('review')
      }
      await visit('/seller')
      await second.fill('[name=price]', '222')
      const stale = width === 360 ? await context.newPage() : null
      if (stale) {
        await stale.goto(new URL('/products/0', p.url()).href)
        await stale.waitForSelector('h1')
      }
      await loc('.countApply').evaluate((el) => {
        el.click()
        el.click()
      })
      await loc('.countNotice').waitFor()
      const expected = structuredClone(pre)
      expected.db[0].stock = 0
      expected.db[0].stockRevision = revision
      expected.db[1].stock = 12
      expected.db[1].stockRevision = 1
      assert.deepEqual(await state(), expected)
      if (mode === 'final' && width === 390) await view('after')
      if (stale) {
        await stale.getByRole('button', { name: 'Add to bag', exact: true }).first().click()
        await stale.getByText(/stock changed in another tab/i).waitFor({ timeout: 5000 })
        assert.deepEqual(await state(), expected)
        await stale.close()
      }
      await second.locator('form:has([name=qty]) .primary').click()
      await second.getByText(/Data changed/).waitFor()
      assert.deepEqual(await state(), expected)
      await p.reload()
      await field(0).waitFor()
      assert.equal(await field(0).inputValue(), '')
      await visit('/products/0')
      await second.reload()
      assert.ok(await second.getByRole('button', { name: 'Unavailable', exact: true }).first().isDisabled())
      await second.close()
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
