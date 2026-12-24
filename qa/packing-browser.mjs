// Run against a local production build with a disposable browser context.
import { preview } from 'vite'
import { chromium } from 'playwright'
import { initial, saveDesign, composeRoom } from '../domain.ts'
import assert from 'node:assert/strict'
import path from 'node:path'

const output = process.argv[2]
const server = await preview({ preview: { host: '127.0.0.1', strictPort: true, port: 5711 } })
const url = 'http://127.0.0.1:5711',
  route = '/home-plan/packing'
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
      const check = async (i) => {
        const label = page.locator('.packItem:visible').nth(i)
        if (touch) await label.tap()
        else await label.locator('input').press('Space')
      }
      const count = async (n) => {
        await page.waitForSelector('[data-testid=packing-progress][data-packed="' + n + '"]')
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
      await go(route, '.packEmpty')
      await hit('.packEmpty button')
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
      await hit('.hpPacking')
      await count(0)
      await page.waitForURL('**' + route)
      assert.equal(await page.locator('.packItem').count(), 7)
      await check(0)
      await count(1)
      assert.equal(await page.locator('.packItem input').nth(3).isChecked(), false)
      await check(4)
      await count(2)
      await shot('packing')
      await hit('.packActions button[aria-pressed]')
      assert.equal(await page.locator('.packItem:visible').count(), 5)
      await check(0)
      await count(3)
      await hit('.packUndo')
      await count(2)
      assert.equal(await page.locator('.packNotice').evaluate((e) => getComputedStyle(e).position), 'static')
      await shot('remaining')
      await page.emulateMedia({ media: 'print' })
      assert.equal(await page.locator('.packItem:visible').count(), 7)
      assert.equal(await page.locator('.packTop:visible').count(), 0)
      if (width === 1440 && output) {
        await shot('print')
        await page.pdf({ path: path.join(output, tag + '-print.pdf'), format: 'A4', preferCSSPageSize: true })
      }
      await page.emulateMedia({ media: 'screen' })
      await page.reload()
      await count(2)
      assert.equal(await page.locator('.packItem input').first().isChecked(), true)
      assert.deepEqual(await data(), saved)
      if (width === 360) {
        await hit('.packActions button[aria-pressed]')
        for (let i = 0; i < 5; i++) await check(0)
        await count(7)
        assert.equal(await page.locator('.packItem:visible').count(), 0)
        assert.equal(await page.locator('.packComplete').count(), 2)
        await shot('complete')
        for (let i = 0; i < 5; i++) await hit('.packUndo')
        await count(2)
      }
      await page.goBack()
      await page.waitForSelector('.hpPacking')
      await page.goForward()
      await count(2)
      if (width === 390) {
        await page.evaluate(() => {
          const old = Storage.prototype.setItem
          Storage.prototype.setItem = function () {
            Storage.prototype.setItem = old
            throw new DOMException('quota', 'QuotaExceededError')
          }
        })
        await check(1)
        await page.waitForSelector('.packNotice[role=alert]')
        await count(2)
        await check(1)
        await count(3)
        const other = await ctx.newPage()
        await other.goto(url + route)
        await other.locator('.packItem').nth(1).tap()
        await count(2)
        assert.ok(await page.isDisabled('.packUndo'))
        await other.close()
        const changed = await data()
        const room = changed.home.rooms[0]
        room.slots.reverse()
        room.plan.items.reverse()
        changed.home.rooms.pop()
        await data(changed)
        await page.reload()
        await count(1)
        assert.ok(await page.locator('.packItem input').nth(3).isChecked())
        await page.evaluate(() =>
          localStorage.setItem(
            Object.keys(localStorage).find((k) => k.startsWith('daar:packing:')),
            'bad',
          ),
        )
        await page.reload()
        await page.waitForSelector('.packIssue')
        await shot('error')
        page.once('dialog', (d) => d.accept())
        await hit('.packIssue button:last-child')
        await count(0)
      }
      await go('/home-plan/purchases', '.hpShop')
      await go('/home-plan/arrival', '.hpArrival')
      await go('/seller', '.submission')
      await hit('.submission .soft')
      await page.waitForSelector('.create')
      await go('/admin', '.queue')
      await page.waitForSelector('.editor')
      await go('/rooms/0', '.scene > img[data-ready]')
      assert.ok(
        await page.evaluate(
          () =>
            !performance
              .getEntriesByType('resource')
              .some((r) => /PackingView-|Products-|PinEditor-/.test(r.name)),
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
