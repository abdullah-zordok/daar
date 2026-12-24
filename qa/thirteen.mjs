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
const snap = (name) => p.screenshot({ path: path.resolve('qa/round13', name + '.png') })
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
      await shot('before', '.board')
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
      await loc('.gaugeGoal input').fill('80')
      await tap('.gaugeInfo button')
      assert.equal(await gap('left'), 6)
      await tap('.gaugeInfo button')
      await tap('.lang')
      assert.equal(await p.locator('div[role=status]').count(), 0)
      assert.match(await loc('.gaugeGoal').innerText(), /74/)
      await loc('.gaugeGoal input').fill('6')
      assert.match(await loc('.gaugeGoal').innerText(), /Target met/)
      await loc('.gaugeGoal input').fill('901')
      assert.match(await loc('.gaugeGoal').innerText(), /900/)
      await loc('.gaugeGoal input').fill('80')
      await loc('[data-side=down]').press('Enter')
      assert.equal(await gap('down'), 204)
      await tap('[data-side=right]')
      assert.deepEqual((await state()).plan, original)
      const move = (i) => p.locator('.mover button').nth(i).tap()
      await move(3)
      assert.ok(
        await loc('.gaugeGoal b').evaluate((el) => {
          const r = el.getBoundingClientRect(),
            box = el.parentElement.getBoundingClientRect()
          return r.top >= box.top && r.bottom <= box.bottom && r.width > 0 && r.height > 0
        }),
      )
      assert.ok(
        await loc('.gapMarker').evaluate((el) =>
          [el, ...el.querySelectorAll('*')].every((node) => getComputedStyle(node).pointerEvents === 'none'),
        ),
      )
      assert.match(await loc('.gaugeInfo').innerText(), /Overlap/)
      if (mode === 'edge') await shot('edge', '.gaugeTop')
      await btn('Undo')
      assert.equal(await gap('right'), 6)
      await tap('.pieceTools button')
      assert.equal(await gap('right'), 14)
      await btn('Undo')
      await p.locator('.pieceTools button').last().tap()
      assert.equal(await gap('right'), 232)
      await btn('Undo')
      assert.equal(await gap('right'), 6)
      const input = loc('.measure input')
      await input.fill('350')
      await input.press('Tab')
      await tap('[data-side=right]')
      await tap('.gaugeInfo button')
      assert.equal(await gap('right'), 182)
      await btn('Undo')
      await p.locator('button.line').nth(1).tap()
      await loc('.board').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const pt = await loc('.board').evaluate((el) => {
        const { x, y } = new DOMPoint(260, 68).matrixTransform(el.getScreenCTM())
        return { x, y }
      })
      await p.touchscreen.tap(pt.x, pt.y)
      await loc('button.line').first().tap()
      await tap('[data-side=right]')
      assert.ok(Math.abs((await gap('right')) - 117) <= 2)
      // Selecting a side below the plan may scroll it out of view.
      await loc('.board').evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const line = await loc('.gapMarker path').first().boundingBox()
      await p.touchscreen.tap(line.x + line.width / 2, line.y + line.height / 2)
      assert.ok((await gap('right')) < 30)
      await btn('Undo')
      assert.ok(Math.abs((await gap('right')) - 117) <= 2)
      await loc('.gaugeGoal input').fill('130')
      await loc('.gaugeGoal input').blur()
      await check()
      if (mode === 'final')
        await shot(width === 1440 ? 'desktop' : width === 390 ? 'mobile' : 'en' + width, '.gaugeTop')
      await tap('.lang')
      await check()
      if (mode === 'final')
        await shot(
          width === 1440 ? 'ar-desktop' : width === 390 ? 'ar-mobile' : width === 360 ? 'after' : 'ar768',
          '.gaugeTop',
        )
      await btn('تراجع')
      assert.equal(await gap('left'), 6)
      await btn('أضف بابًا')
      assert.equal(await loc('.gauge').count(), 0)
      await btn('تراجع')
      assert.equal(await gap('left'), 6)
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
