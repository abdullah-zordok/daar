import { plus } from './plus.mjs'
import { round9 } from './round9.mjs'
import { round8 } from './round8.mjs'
import { round7 } from './round7.mjs'
import { round6 } from './round6.mjs'
import { round5 } from './round5.mjs'
import { round4 } from './round4.mjs'
import { round3 } from './round3.mjs'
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
const errors = [],
  metrics = []
const snap = (name) => p.screenshot({ path: path.resolve('qa', name + '.png') })
const check = async () =>
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url() + ' overflow')
try {
  browser = await chromium.launch({
    executablePath: fs.existsSync(exe) ? exe : undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  for (const width of [1440, 390, 768, 360]) {
    p = await browser.newPage({
      ...(process.argv.includes('--round7') ||
      process.argv.includes('--round8') ||
      process.argv.includes('--round9') ||
      process.argv.includes('--plus')
        ? { hasTouch: true, reducedMotion: 'reduce' }
        : {}),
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
    await p.addInitScript(() => {
      window.vitals = { cls: 0, lcp: 0 }
      for (const type of ['largest-contentful-paint', 'layout-shift'])
        new PerformanceObserver((l) => {
          for (const e of l.getEntries())
            if (e.entryType === 'layout-shift') {
              if (!e.hadRecentInput) vitals.cls += e.value
            } else vitals.lcp = e.startTime
        }).observe({ type, buffered: true })
    })
    const go = async (url) => {
      await p.goto('http://127.0.0.1:' + port + url)
      await p.waitForSelector('h1:visible')
      await check()
    }
    const click = (sel) => p.locator(sel).first().click()
    const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
    if (process.argv.includes('--plus')) {
      await plus({ p, width, go, check, click })
      await p.close()
      continue
    }
    if (process.argv.includes('--round9')) {
      await round9({ p, width, go, check, click })
      await p.close()
      continue
    }
    if (process.argv.includes('--round8')) {
      await round8({ p, width, go, check, click })
      await p.close()
      continue
    }
    if (process.argv.includes('--round7')) {
      await round7({ p, width, go, check, click })
      await p.close()
      continue
    }
    if (process.argv.includes('--round6')) {
      await round6({ p, width, go, check, click })
      await p.close()
      continue
    }
    if (process.argv.includes('--round5')) {
      await round5({ p, width, go, check, click, btn })
      await p.close()
      continue
    }
    if (process.argv.includes('--round4')) {
      await round4({ p, width, go, check, click, btn })
      await p.close()
      continue
    }
    if (process.argv.includes('--round3')) {
      await round3({ p, width, go, check, click, btn })
      await p.close()
      continue
    }
    await go('/rooms/0')
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(450)
    await snap('home' + width)
    metrics.push({ width, ...(await p.evaluate(() => window.vitals)) })
    for (let i = 0; i < 3; i++) {
      const pin = p.locator('.pin').nth(i)
      await pin.focus()
      await pin.press('Enter')
      await p.waitForSelector('dialog')
      await check()
      if (!i) {
        await p.waitForTimeout(280)
        await snap('pin' + width)
      }
      await p.keyboard.press('Escape')
      await p.waitForSelector('dialog:has(> .pad)', { state: 'detached' })
      assert.ok(await pin.evaluate((e) => document.activeElement === e), 'focus')
    }
    for (let i = 0; i < 2; i++) {
      await p.locator('.pin').nth(i).click()
      await click('dialog .actions button')
    }
    await click('nav a[href="/studio"]')
    await check()
    await snap('studio' + width)
    await btn('تدوير')
    await btn('تراجع')
    await btn('حفظ')
    await p.getByText('حُفظ المخطط').waitFor()
    await p.reload()
    await p.waitForSelector('.board')
    assert.equal(await p.locator('button.line').count(), 2)
    await btn('حذف')
    await btn('إلغاء التعديلات')
    assert.equal(await p.locator('button.line').count(), 2)
    if (width === 1440) {
      await btn('الغرفة 3D')
      await p.waitForSelector('canvas')
      await p.waitForTimeout(500)
      await snap('model')
      await btn('المخطط 2D')
    }
    await click('.planBuy .primary')
    await p.waitForURL('**/cart')
    await check()
    await snap('cart' + width)
    await click('main .primary')
    await p.waitForURL('**/checkout')
    await check()
    await p.selectOption('[name=city]', '0')
    await click('main .primary')
    await p.waitForURL('**/success/1001')
    await click('main .primary')
    await p.waitForSelector('.shipment')
    assert.equal(await p.locator('.shipment').count(), 2)
    await check()
    await click('main a[href="/seller"]')
    await check()
    await p.waitForFunction(() => document.querySelectorAll('.shipment').length === 1)
    assert.equal(await p.locator('.shipment').count(), 1)
    await click('.shipment button')
    await click('.shipment button')
    await p.goBack()
    await p.reload()
    await p.waitForSelector('.shipment')
    assert.deepEqual(await p.locator('.badge').allTextContents(), ['تم الشحن', 'مؤكد'])
    await snap('track' + width)
    if (width === 390) {
      await go('/seller')
      await click('.shipment button')
      await go('/orders/1001')
      await btn('طلب إرجاع')
      await p.selectOption('[name=reason]', '1')
      await btn('إرسال للمراجعة')
      await go('/admin')
      await p.fill('[name=decision]', 'موافقة')
      await btn('قبول الإرجاع')
      await go('/seller')
      await p.selectOption('[name=good]', '0')
      await btn('تأكيد الاستلام والفحص')
      await go('/orders/1001')
      await p.waitForSelector('.received')
      await go('/products/0')
      await btn('أضف للسلة')
      await go('/seller')
      await p.locator('[name=qty]').fill('0')
      await btn('حفظ')
      await p.getByText('حُفظت التغييرات').waitFor()
      await go('/checkout')
      assert.ok(await p.locator('main button.primary').isDisabled())
      await go('/cart')
      assert.equal(await p.locator('main .line').count(), 1)
      await go('/studio')
      for (const [i, val] of ['200', '180'].entries()) {
        const input = p.locator('.measure input').nth(i)
        await input.fill(val)
        await input.blur()
      }
      await click('main a[href="/discover"].soft')
      await click('a[href="/products/6"]')
      await btn('أضف للمخطط')
      await p.getByText('القطعة أكبر من مساحة الغرفة').waitFor()
      await btn('المقارنة')
      await click('a[href="/compare"]')
      assert.equal(await p.locator('article').count(), 1)
    }
    await click('.lang')
    await check()
    await go('/rooms/0')
    await snap('en' + width)
    for (const url of [
      '/discover',
      '/products/0',
      '/shops/1',
      '/studio',
      '/admin',
      '/me',
      '/rooms/1',
      '/rooms/2',
      '/rooms/3',
    ])
      await go(url)
    for (const i of [1, 2, 3, 4, 5]) {
      await go('/rooms/' + i)
      for (const pin of await p.locator('.pin').all()) {
        assert.ok(
          await pin.evaluate((el) => {
            const r = el.getBoundingClientRect()
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          }),
        )
        await pin.press('Enter')
        await p.waitForSelector('dialog')
        await p.keyboard.press('Escape')
      }
    }
    await go('/rooms/0')
    await btn('Design this room')
    await p.waitForSelector('button.line')
    await check()
    assert.equal(await p.locator('button.line').count(), 3)
    await btn('Undo')
    assert.equal(await p.locator('button.line').count(), 2)
    await go('/rooms/0')
    await btn('Design this room')
    await p.waitForSelector('button.line')
    await p.locator('[name=budget]').fill('500')
    await p.getByText('Over budget', { exact: false }).first().waitFor()
    await btn('Save as')
    await p.locator('[name=title]').fill('Reading · ' + width)
    await click('.saveForm button')
    await p.getByText('Design saved').waitFor()
    await btn('Remove')
    await btn('Save as')
    await p.locator('[name=title]').fill('Light · ' + width)
    await click('.saveForm button')
    await p.waitForSelector('dialog:has(> .pad)', { state: 'detached' })
    await p.reload()
    await p.locator('.planTitle button').click()
    await p.waitForTimeout(250)
    await snap('designs' + width)
    assert.equal(await p.locator('.design').count(), 2)
    await p.locator('.design button:first-child').last().click()
    assert.equal(await p.locator('button.line').count(), 3)
    await p.locator('button.line').nth(1).click()
    await btn('3D room')
    await p.waitForSelector('canvas[data-view]', { timeout: 15000 })
    const view = () => p.locator('canvas').getAttribute('data-view')
    const before = await view()
    await btn('Orbit right')
    await btn('Zoom in')
    await p.waitForTimeout(300)
    assert.notEqual(await view(), before)
    await btn('Reset camera')
    await p.waitForTimeout(400)
    assert.equal(await view(), before)
    await check()
    await p.evaluate(() => window.scrollTo(0, 0))
    await snap('roomModel' + width)
    const canvas = p.locator('canvas')
    const rect = await canvas.boundingBox()
    for (const x of [0.37, 0.33, 0.41, 0.3]) {
      await canvas.click({ position: { x: rect.width * x, y: rect.height * 0.58 } })
      if ((await p.locator('button.line').first().getAttribute('aria-pressed')) === 'true') break
    }
    await p.locator('button.line[aria-pressed=true]').first().waitFor()
    assert.equal(await p.locator('button.line').first().getAttribute('aria-pressed'), 'true')
    await btn('2D plan')
    await go('/seller')
    await btn('Add product')
    await p.locator('[name=ar]').fill('مقعد اختبار')
    await p.locator('[name=en]').fill('Studio chair')
    await p.locator('[name=price1]').fill('172.50')
    await p.locator('[name=file]').setInputFiles('public/p0.webp')
    await check()
    await snap('seller' + width)
    await btn('Submit for review')
    await p.getByText('Sent for review').waitFor()
    await go('/discover')
    assert.equal(await p.locator('a[href="/products/36"]').count(), 0)
    await go('/admin')
    await check()
    await snap('review' + width)
    await p.locator('[name=reason]').fill('Check product name')
    await btn('Reject product')
    await p.getByText('Product rejected').waitFor()
    await go('/seller')
    await p.getByText('Check product name').waitFor()
    await btn('Edit and resubmit')
    await p.locator('[name=en]').fill('Studio lounge chair')
    await btn('Submit for review')
    await p.getByText('Sent for review').waitFor()
    await go('/admin')
    await btn('Approve product')
    await p.getByText('Product approved').waitFor()
    await go('/shops/0')
    await click('a[href="/products/36"]')
    await click('a[href="/products/37"]')
    await check()
    await snap('approved' + width)
    assert.equal(await p.locator('h1').innerText(), 'Studio lounge chair')
    await btn('Add to collection')
    await p.locator('[name=collection]').fill('Furniture')
    await click('.collectionForm button')
    await p.locator('dialog button.line').waitFor()
    await p.keyboard.press('Escape')
    await go('/me')
    await click('.collection summary')
    assert.equal(await p.locator('.collection a[href="/products/37"]').count(), 1)
    await go('/cart')
    if (width === 390) await btn('Decrease')
    await go('/products/37')
    await btn('Add to bag')
    // Adding stays on the product page and offers the bag.
    await click('[role=status] a[href="/cart"]')
    await btn('Checkout')
    await p.selectOption('[name=city]', '0')
    await btn('Confirm demo order')
    await p.getByText('Order confirmed').waitFor()
    assert.match(await p.locator('main').innerText(), /267.50/)
    await go('/admin')
    await click('.editor summary')
    await p.locator('.editor input').first().fill('43')
    await btn('Save pins')
    await p.getByText('Pins saved').waitFor()
    await check()
    await p.locator('.editor').scrollIntoViewIfNeeded()
    await snap('editor' + width)
    await go('/rooms/0')
    assert.equal(
      await p
        .locator('.pin')
        .first()
        .evaluate((el) => el.style.left),
      '43%',
    )
    console.log(width, 'OK')
    await p.close()
  }
  console.log(metrics, errors)
  assert.deepEqual(errors, [])
  if (metrics.length && !process.argv.includes('--no-artifacts'))
    fs.writeFileSync(path.resolve('qa/metrics.json'), JSON.stringify(metrics, null, 2))
} catch (e) {
  if (p && !p.isClosed()) await snap('failure')
  console.error(errors)
  throw e
} finally {
  await browser?.close()
  await new Promise((r) => server.httpServer.close(r))
}
