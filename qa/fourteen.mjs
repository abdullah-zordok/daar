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
const snap = (name) => p.screenshot({ path: path.resolve('qa/round14', name + '.png') })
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
        if (el.matches('.gaugeTop'))
          window.scrollBy({ top: innerWidth > 550 ? -102 : -48, behavior: 'instant' })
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
    await click('nav a[href="/studio"]')
    await p.locator('button.line').first().click()
    if (mode === 'before') {
      await click('.gaugeTop button')
      await loc('.gaugeGoal input').fill('20')
      await shot('before', '.gaugeTop')
      for (let i = 0; i < 2; i++) {
        await click('.mover button')
        console.log(await loc('.gaugeInfo').innerText())
      }
      console.log(await loc('.drawing').innerText())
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

      await btn('حفظ')
      await p.waitForTimeout(300)
      const original = (await state()).plan
      assert.equal(original.items.length, 2)
      const tap = (sel) => loc(sel).tap()
      const gap = async (s) =>
        +(await loc('[data-side=' + s + '] b').innerText())
          .replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
          .replace(/\D/g, '')
      await tap('.gaugeTop button')
      assert.equal(await gap('right'), 6)
      const cart = (await state()).cart
      const goal = loc('.gaugeGoal input')
      const preview = () => tap('.shiftStart')
      const closed = async () => assert.equal(await p.locator('.shiftReview').count(), 0)
      const view = async (name) => {
        await loc('.board').evaluate(async (el) => {
          await document.fonts.ready
          el.scrollIntoView({ block: 'start', behavior: 'instant' })
          window.scrollBy({ top: -16, behavior: 'instant' })
        })
        await p.waitForTimeout(180)
        await check()
        await snap(name)
      }
      await goal.fill('20')
      await preview()
      await tap('.lang')
      assert.match(await loc('.shiftReview').innerText(), /Left 14 cm/)
      assert.equal(await gap('right'), 20)
      assert.equal(await gap('left'), 16)
      assert.ok(
        await p.locator('.gapMarker text').evaluateAll((nodes) => {
          const [a, b] = nodes.map((n) => n.getBoundingClientRect())
          return a.bottom < b.top || b.bottom < a.top || a.right < b.left || b.right < a.left
        }),
      )
      assert.match(await loc('.gaugeGoal').innerText(), /Target met/)
      await goal.fill('80')
      await closed()
      assert.match(await loc('.shiftBlocked').innerText(), /36 cm/)
      if (mode === 'edge') await view('edge')
      await tap('.shiftBlocked button')
      await preview()
      assert.match(await loc('.shiftTable').innerText(), /36/)
      await tap('[data-side=down]')
      await closed()
      await tap('[data-side=right]')
      await goal.fill('20')
      await preview()
      await tap('.shiftActions button:last-child')
      assert.equal(await gap('right'), 6)
      await loc('.shiftStart').press('Enter')
      assert.deepEqual((await state()).plan, original)
      if (mode === 'final') await view(width === 1440 ? 'desktop' : width === 390 ? 'mobile' : 'en' + width)
      await tap('.lang')
      if (mode === 'final')
        await view(width === 1440 ? 'ar-desktop' : width === 390 ? 'ar-mobile' : 'ar' + width)
      await tap('.shiftApply')
      await closed()
      assert.equal(await gap('right'), 20)
      assert.equal(await gap('left'), 16)
      assert.deepEqual((await state()).plan, original)
      if (mode === 'final' && width === 360) await view('after')
      await btn('تراجع')
      assert.equal(await gap('right'), 6)
      await preview()
      await p.locator('.pieceTools button').first().tap()
      await closed()
      assert.equal(await gap('right'), 14)
      await btn('تراجع')
      await closed()
      await preview()
      await p.locator('button.line').nth(1).tap()
      await closed()
      await p.locator('button.line').first().tap()
      await preview()
      assert.deepEqual((await state()).cart, cart)
      await p.reload()
      await loc('.board').waitFor()
      assert.deepEqual((await state()).plan, original)
      assert.equal(await loc('.gapMarker').count(), 0)
      await p.goBack()
      await loc('.pin').waitFor()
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
