// Local production preview only. Anonymous, disposable browser contexts.
import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { initial, composeRoom, saveDesign } from '../domain.ts'
import path from 'node:path'

const origin = 'http://127.0.0.1:5711'
const server = await preview({ preview: { port: 5711, strictPort: true, host: '127.0.0.1' } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  for (const w of [390, 1440, 360, 768]) {
    const touch = w < 900
    const ctx = await browser.newContext({
      viewport: { width: w, height: 900 },
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: w === 360 ? 3 : touch ? 2 : 1,
      reducedMotion: w === 360 ? 'no-preference' : 'reduce',
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(6000)
    // Show the planner tools that are folded away by default.
    await page.addInitScript(() => sessionStorage.setItem('daar-planner-tools', 'all'))
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const loc = (selector) => page.locator(selector).first()
    const hit = async (selector) => (touch ? loc(selector).tap() : loc(selector).press('Enter'))
    const go = async (url, sel) => {
      await page.goto(origin + url)
      await page.waitForSelector(sel)
    }
    const shot = async (name) => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (process.argv[2])
        await page.screenshot({ path: path.join(process.argv[2], name + '-' + w + '.png'), scale: 'css' })
    }
    const seed = async (en) => {
      const s = initial()
      s.en = en
      saveDesign(s, 'A', composeRoom(s, 0))
      saveDesign(s, 'B', composeRoom(s, 5))
      await page.evaluate(
        (state) =>
          new Promise((ok, bad) => {
            const request = indexedDB.open('daar-v1', 1)
            request.onsuccess = () => {
              const db = request.result,
                tx = db.transaction('demo', 'readwrite')
              tx.objectStore('demo').put(state, 1)
              tx.oncomplete = () => {
                db.close()
                ok()
              }
              tx.onabort = bad
            }
          }),
        s,
      )
    }
    const hasStages = () =>
      page.evaluate(() =>
        performance.getEntriesByType('resource').some((r) => r.name.includes('/StagePlanner-')),
      )
    const ready = '.scene > img[data-ready]'
    for (let n = 0; n < 6; n++) {
      await go('/rooms/' + n, ready)
      const probe = await page.evaluate(() => {
        const img = document.querySelector('.scene > img')
        const loaded = performance.getEntriesByName(img.currentSrc)
        // Chromium records 300 bytes of metadata for a cached revalidation.
        // Record all entries but count body transfers separately.
        const preload = document.querySelector('link[as=image]')
        return {
          bytes: loaded.map((r) => r.transferSize),
          matching: img.srcset === preload.imageSrcset && img.sizes === preload.imageSizes,
          pins: document.querySelectorAll('.pin').length,
        }
      })
      assert.ok(
        probe.bytes.length &&
          probe.bytes.filter((b) => b > 300).length <= 1 &&
          probe.matching &&
          probe.pins === 3,
        JSON.stringify(probe),
      )
      if (probe.bytes.length > 1) console.log(w, n, 'ResourceTiming', probe.bytes)
      assert.equal(await hasStages(), false)
    }
    await hit('.lang')
    await page.waitForSelector('html[lang=en]')
    await hit('.scene .pin')
    await page.waitForSelector('dialog[open] .focusPiece')
    await page.keyboard.press('Escape')
    await hit('.pager button:last-child')
    await page.waitForURL('**/rooms/0')
    await page.waitForSelector(ready)
    await loc('.roomcard[href="/rooms/4"]').scrollIntoViewIfNeeded()
    await loc('.roomcard[href="/rooms/4"] img').evaluate((i) => i.decode())
    await shot('english-gallery')
    await hit('.roomcard[href="/rooms/4"]')
    await page.waitForURL('**/rooms/4')
    await page.waitForSelector(ready)
    await page.goBack()
    await page.waitForSelector(ready)
    assert.ok(page.url().endsWith('/rooms/0'))
    await hit('.compose')
    await page.waitForSelector('.measure input')
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    assert.ok(await undo.isEnabled())
    await undo.click()
    assert.ok(await undo.isDisabled())

    for (const en of [false, true]) {
      await seed(en)
      await go('/studio', '.planTitle button')
      await hit('.planTitle button')
      assert.equal(await hasStages(), false)
      await hit('.design .stLaunch')
      await page.waitForSelector('.stSvg')
      assert.ok(await hasStages())
      await hit('.stPicker .owned')
      await hit('.stUndo')
      assert.equal(await loc('.stPicker .now').getAttribute('aria-pressed'), 'true')
      await shot(en ? 'en-plan' : 'ar-plan')
      await hit('.stExit')
      await page.waitForSelector('dialog[open] .design')
      await page.keyboard.press('Escape')
      await go('/designs', '.duoPlan .stLaunch')
      assert.equal(await hasStages(), false)
      await hit('.duoPlan .stLaunch')
      await page.waitForSelector('.stSvg')
      await hit('.reviewnow')
      await page.waitForSelector('.stAdd')
      await page.keyboard.press('Escape')
      await hit('.stExit')
      await go('/home-plan', '.hpForm')
      assert.equal(await hasStages(), false)
    }
    // The original is still usable if only the smaller WebP is missing.
    if (w === 390) {
      await page.route('**/small4.webp', (r) => r.abort())
      await go('/rooms/4', ready)
      assert.ok(await loc(ready).evaluate((i) => i.currentSrc.endsWith('/room4.webp')))
      await page.unrouteAll()
      await go('/discover', '.journalImage img')
      await loc('.journalImage img').evaluate((i) => i.decode())
      await go('/shops/0', '.story img')
      await loc('.story img').evaluate((i) => i.decode())
    }
    // Fail the responsive cover, then the original. Recovery must not navigate.
    await page.route(/\/(?:scene-0-\d+|small|room0)\.webp$/, (r) => r.abort())
    await go('/rooms/0', '.scene > button:not(.pin)')
    await shot('retry')
    await page.unrouteAll()
    await hit('.scene > button:not(.pin)')
    await page.waitForSelector(ready)
    assert.ok(page.url().endsWith('/rooms/0'))
    await page.route('**/StagePlanner-*.js', (r) => r.abort())
    await go('/studio', '.planTitle button')
    await hit('.planTitle button')
    await hit('.design .stLaunch')
    await page.waitForSelector('dialog[open] [role=alert]')
    await shot('stage-failure')
    await page.keyboard.press('Escape')
    await page.waitForSelector('dialog[open] .design')
    await page.unrouteAll()
    await page.reload()
    await hit('.planTitle button')
    await hit('.design .stLaunch')
    await page.waitForSelector('.stSvg')
    assert.deepEqual(errors, [])
    await ctx.close()
    console.log(w, 'PASS rooms, cover retry, gallery, history, undo, stages, comparison, chunk recovery')
  }
} finally {
  await browser?.close()
  await server.close()
}
