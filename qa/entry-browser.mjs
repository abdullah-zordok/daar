// Run against a local production build with a disposable browser context.
import { preview } from 'vite'
import { chromium } from 'playwright'
import { initial, saveDesign, composeRoom } from '../domain.ts'
import assert from 'node:assert/strict'
import path from 'node:path'

const output = process.argv[2]
const server = await preview({ preview: { host: '127.0.0.1', strictPort: true, port: 5711 } })
const url = 'http://127.0.0.1:5711',
  route = '/entry-check'
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  for (const width of [390, 1440, 360, 768])
    for (const en of [false, true]) {
      const touch = width < 900
      const ctx = await browser.newContext({
        viewport: { width, height: 900 },
        isMobile: touch,
        hasTouch: touch,
        reducedMotion: width === 360 ? 'no-preference' : 'reduce',
      })
      const page = await ctx.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.setDefaultTimeout(6000)
      // Show the planner tools that are folded away by default.
      await page.addInitScript(() => sessionStorage.setItem('daar-planner-tools', 'all'))
      const tag = (en ? 'en' : 'ar') + width
      const go = async (path, sel) => {
        await page.goto(url + path)
        await page.waitForSelector(sel)
      }
      const hit = async (selector) => {
        const node = page.locator(selector).first()
        if (touch) await node.tap()
        else await node.press('Enter')
      }
      const shot = async (name) => {
        await page.evaluate(async () => {
          scrollTo(0, 0)
          await document.fonts.ready
        })
        await page.waitForTimeout(140)
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          tag + ' ' + name,
        )
        if (output)
          await page.screenshot({
            path: path.join(output, tag + '-' + name + '.png'),
            scale: 'css',
            fullPage: true,
          })
      }
      const data = async (seed) =>
        page.evaluate(
          (value) =>
            new Promise((resolve, reject) => {
              const req = indexedDB.open('daar-v1', 1)
              req.onsuccess = () => {
                const db = req.result,
                  t = db.transaction('demo', value ? 'readwrite' : 'readonly'),
                  store = t.objectStore('demo')
                const r = value ? store.put(value, 1) : store.get(1)
                t.oncomplete = () => {
                  db.close()
                  resolve(r.result)
                }
                t.onabort = reject
              }
            }),
          seed,
        )
      await go(route, '.entryEmpty')
      await hit('.entryEmpty button')
      await page.waitForSelector('.hpForm')
      const s = initial()
      s.en = en
      s.cart = { '0-0': 1 }
      const first = composeRoom(s, 0)
      first.items.push({ ...first.items[0], x: 0, z: 0 })
      saveDesign(s, en ? 'Entryway' : 'المدخل', composeRoom(s, 4))
      saveDesign(s, en ? 'Living room' : 'غرفة المعيشة', first)
      await data(s)
      await go('/home-plan', '.hpForm')
      for (const i of [0, 1]) {
        if (i) await hit('.hpNew')
        await page.fill('[name=room]', s.designs[i].name)
        await page.selectOption('[name=design]', String(i))
        await hit('.hpForm .primary')
        await hit('.hpApply')
        await page.waitForSelector('.hpPreview', { state: 'hidden' })
      }
      const saved = await data()
      await shot('home')
      await hit('.hpEntry')
      await page.waitForURL('**' + route)
      await page.waitForSelector('[data-testid=entry-check] .ecBox')
      assert.equal(await page.locator('.ecBox[data-state=incomplete]').count(), 3)
      await page.selectOption('.ecHead select', { index: 0 })
      assert.equal(await page.locator('.ecBox[data-state=incomplete]').count(), 4)
      assert.equal(await page.inputValue('[name=box-w-0]'), '')
      const fill = (field, value) => page.fill('[name=' + field + ']', value)
      const result = (state, opening, gap) =>
        page.waitForSelector(
          `[data-testid=entry-result][data-state=${state}][data-opening="${opening}"][data-gap-mm="${gap}"]`,
        )
      await fill('gate-w-0', en ? '64' : '٦٤')
      await fill('gate-h-0', '124')
      await page.fill('.ecGateName input', en ? 'Main entrance' : 'مدخل البيت')
      await hit('.ecAdd')
      await fill('gate-w-1', '70')
      await fill('gate-h-1', '150')
      await page
        .locator('.ecGateName input')
        .nth(1)
        .fill(en ? 'Room door' : 'باب الغرفة')
      await fill('margin', '2')
      await fill('box-w-0', '90')
      await fill('box-d-0', '60')
      await fill('box-h-0', '-1')
      await page.waitForSelector('[name=box-h-0][aria-invalid=true]')
      assert.equal(await page.locator('.ecOutcome').count(), 0)
      await fill('box-h-0', '120')
      await result('fits', 1, 0)
      await shot('fits')
      await fill('gate-w-1', '61')
      await result('blocked', 2, -30)
      if (width === 360) {
        await hit('.lang')
        await result('blocked', 2, -30)
        await hit('.lang')
      }
      await hit('.ecFilter')
      assert.equal(await page.locator('.ecBox').count(), 1)
      await hit('.ecOutcome summary')
      assert.equal(await page.locator('.ecChoice:visible').count(), 2)
      await page.locator('.ecTilt input').check()
      assert.equal(await page.locator('.ecChoice:visible').count(), 6)
      await shot('blocked')
      await hit('.ecUndo')
      await hit('.ecFilter')
      await fill('box-d-0', '')
      await page.locator('[name=box-d-0]').pressSequentially('57')
      await result('fits', 1, 0)
      await hit('.ecUndo')
      await result('blocked', 2, -30)
      if (width === 360) {
        await page.evaluate(() => {
          const put = Storage.prototype.setItem
          Storage.prototype.setItem = function (k, v) {
            if (k.startsWith('daar:entry:')) {
              Storage.prototype.setItem = put
              throw new DOMException('full', 'QuotaExceededError')
            }
            return put.call(this, k, v)
          }
        })
        await hit('.ecSave')
        await page.waitForSelector('.ecError')
      }
      await hit('.ecSave')
      await page.waitForSelector('.ecSave:disabled')
      await page.reload()
      await result('blocked', 2, -30)
      await page.locator('.ecToggle').nth(3).click()
      assert.equal(await page.inputValue('[name=box-w-3]'), '')
      await page.selectOption('.ecHead select', { index: 1 })
      assert.equal(await page.inputValue('[name=gate-w-0]'), '')
      await page.selectOption('.ecHead select', { index: 0 })
      await result('blocked', 2, -30)
      await page.goBack()
      await page.waitForSelector('.hpEntry')
      await page.goForward()
      await result('blocked', 2, -30)
      if (width === 390) {
        const other = await ctx.newPage()
        await other.goto(url + route)
        await other.waitForSelector('.ecOutcome')
        await fill('margin', '3')
        await other.fill('[name=margin]', '1')
        await other.locator('.ecSave').tap()
        await page.waitForSelector('.ecError')
        assert.equal(await page.isDisabled('.ecSave'), true)
        page.once('dialog', (d) => d.accept())
        await hit('.ecError button')
        await result('blocked', 2, -10)
        await other.close()
      }
      assert.deepEqual(await data(), saved)
      await go('/home-plan/packing', '.packItem')
      assert.equal(await page.locator('.packItem').count(), 7)
      await go('/home-plan/purchases', '.hpShop')
      await go('/home-plan/arrival', '.hpArrival')
      await go('/studio', '.measure input')
      // Hold the entry chunk to compare the real cover before and after the app takes over.
      if (touch) {
        let resume
        const gate = new Promise((resolve) => (resume = resolve))
        await page.route('**/assets/index-*.js', async (r) => {
          await gate
          await r.continue()
        })
        await page.goto(url + (url.endsWith('/') ? '' : '/') + 'rooms/0', { waitUntil: 'commit' })
        const cover = page.locator('.scene > img')
        await cover.waitFor()
        await cover.evaluate((img) => img.decode())
        const opening = await cover.boundingBox()
        resume()
        await page.waitForSelector('.scene > img[data-ready]')
        await page.evaluate(() => document.fonts.ready)
        const final = await cover.boundingBox()
        for (const k of ['x', 'y', 'width', 'height'])
          assert.ok(Math.abs(opening[k] - final[k]) < 1, tag + ' cover ' + k + ' ' + opening[k] + ' → ' + final[k])
        await page.unrouteAll()
      } else await go('/rooms/0', '.scene > img[data-ready]')
      assert.ok(
        await page.evaluate(
          () =>
            !performance.getEntriesByType('resource').some((r) => /StudioKit-|EntryCheckView-/.test(r.name)),
        ),
      )
      assert.deepEqual(errors, [])
      console.log(tag, 'PASS')
      await ctx.close()
    }
} finally {
  await browser?.close()
  await server.close()
}
