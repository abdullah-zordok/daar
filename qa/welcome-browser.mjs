// The front page: the walk through the door, the fit tool, the room doors and both languages.
// Usage: npm run build && node qa/welcome-browser.mjs [folder for screenshots]
import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
const out = process.argv[2],
  port = 5716,
  url = 'http://127.0.0.1:' + port
const server = await preview({ logLevel: 'error', preview: { port, host: '127.0.0.1', strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' }),
  errors = []
const opacity = (loc) => loc.evaluate((el) => +getComputedStyle(el).opacity)
try {
  for (const width of [1440, 1024, 768, 390, 360])
    for (const en of [false, true]) {
      const context = await browser.newContext({ viewport: { width, height: width < 700 ? 760 : 800 } }),
        p = await context.newPage(),
        tag = (en ? 'en-' : 'ar-') + width
      p.setDefaultTimeout(9000)
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()))
      p.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()))
      const shot = async (name) => out && p.screenshot({ path: path.join(out, tag + '-' + name + '.png') })
      const at = async (sel, k = 0) => {
        await p.locator(sel).evaluate((el, k) => {
          const y = el.getBoundingClientRect().top + scrollY
          scrollTo({ top: y + (el.offsetHeight - innerHeight) * k, behavior: 'instant' })
        }, k)
        await p.waitForTimeout(150)
      }
      const fits = async () =>
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tag + ' overflow')

      await p.goto(url)
      await p.waitForSelector('.w-doors')
      if (en) {
        await p.locator('.lang').click()
        // The choice is remembered, so index.html paints the next visit in English before React runs.
        await p.route('**/main*.js', (r) => r.abort())
        await p.route('**/index-*.js', (r) => r.abort())
        await p.reload({ waitUntil: 'domcontentloaded' })
        assert.equal(await p.locator('.w-intro h1').innerText(), 'Try the room before you buy it')
        assert.equal(await p.evaluate(() => document.documentElement.dir), 'ltr')
        assert.equal(await p.locator('.w-leaf.w-shut').count(), 1, 'the door waits closed')
        await p.evaluate(() => document.fonts.ready)
        const early = await p.locator('.w-intro h1').boundingBox()
        await p.unrouteAll()
        errors.length = 0
        await p.reload()
        await p.waitForSelector('.w-doors')
        await p.evaluate(() => document.fonts.ready)
        const late = await p.locator('.w-intro h1').boundingBox()
        for (const k of ['x', 'y', 'width', 'height'])
          assert.ok(Math.abs(early[k] - late[k]) < 1, tag + ' title moves when the page wakes up: ' + k + ' ' + early[k] + ' → ' + late[k])
      }
      await fits()
      // Everything the visitor needs is in the first screen, and nothing on this page has a price.
      const seen = await p.locator('.w-intro .w-ghost').boundingBox()
      assert.ok(seen.y + seen.height < (width < 700 ? 760 : 800))
      assert.doesNotMatch(await p.locator('.welcome').innerText(), /SAR|ر\.س/)
      const boxes = await p.evaluate(() => ['.w-acts', '.w-ring'].map((q) => document.querySelector(q).getBoundingClientRect().toJSON()))
      if (width <= 900) assert.ok(boxes[0].bottom <= boxes[1].top, tag + ' arch covers the buttons')
      else assert.ok(boxes[0].left >= boxes[1].right || boxes[0].right <= boxes[1].left, tag + ' arch covers the buttons')
      // The photo always reaches the whole doorway.
      const [photo, door] = await p.evaluate(() => ['.w-photo', '.w-portal'].map((q) => document.querySelector(q).getBoundingClientRect().toJSON()))
      assert.ok(photo.top <= door.top + 1 && photo.bottom >= door.bottom - 1 && photo.left <= door.left + 1 && photo.right >= door.right - 1, tag + ' photo leaves a gap in the doorway')
      await shot('door')

      await at('.w-hero', 1)
      // Scroll timelines catch up on the next painted frame.
      await p.waitForFunction(() => getComputedStyle(document.querySelector('.w-inside')).opacity === '1')
      assert.equal(await opacity(p.locator('.w-photo li').last()), 1)
      assert.equal(await p.locator('.w-portal').evaluate((el) => getComputedStyle(el).visibility), 'hidden')
      const end = await p.locator('.w-photo').boundingBox()
      assert.ok(end.x <= 0.5 && end.x + end.width >= width - 0.5, tag + ' photo leaves a gap beside it')
      await p.waitForFunction(() => /room0|1152/.test(document.querySelector('.w-photo > img').currentSrc))
      await shot('inside')
      const wiped = () => p.locator('.w-frames img').nth(2).evaluate((el) => getComputedStyle(el).clipPath)
      await at('.w-idea', 0)
      await p.waitForTimeout(250)
      assert.match(await wiped(), /100%/)
      await at('.w-idea', 1)
      await p.waitForTimeout(250)
      assert.doesNotMatch(await wiped(), /100%/)
      const hold = await p.locator('.w-say').boundingBox()
      assert.ok(hold.y >= 0 && hold.y + hold.height <= (width < 700 ? 760 : 800), tag + ' idea text is cut')
      await shot('idea')

      // The fit tool uses the shop's own rules, then hands the same room to the planner.
      await at('.w-fit')
      const verdict = p.locator('.w-verdict')
      assert.match(await verdict.getAttribute('class'), /roomy/)
      await p.locator('[name=width]').fill('230')
      await p.locator('[name=depth]').fill('200')
      assert.match(await verdict.getAttribute('class'), /big/)
      assert.ok(await p.locator('.w-keep').isDisabled())
      await p.locator('.w-pick button').nth(1).click()
      assert.match(await verdict.getAttribute('class'), /roomy/)
      await fits()

      await at('.w-doors')
      await p.waitForSelector('.w-open')
      assert.equal(await p.locator('.w-door').count(), 6)
      // Every door is on screen without scrolling sideways, and the group sits in the middle.
      const doors = await p.locator('.w-door').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON())),
        [left, right] = [Math.min(...doors.map((d) => d.left)), Math.max(...doors.map((d) => d.right))],
        page = await p.evaluate(() => document.documentElement.clientWidth)
      assert.ok(left >= 0 && right <= page, tag + ' a door is cut off')
      assert.ok(Math.abs(left - (page - right)) < 2, tag + ' the doors are off centre')
      await p.locator('.w-door').nth(1).click()
      await p.waitForURL('**/rooms/1')
      await p.waitForSelector('.scene > img[data-ready]')
      assert.equal(await p.evaluate(() => scrollY), 0)
      await p.goBack()
      await p.waitForSelector('.w-doors')
      await p.waitForFunction(() => scrollY > 1000)

      await at('.w-fit')
      await p.locator('.w-pick button').nth(1).click()
      await p.locator('[name=width]').fill('300')
      await p.locator('.w-keep').click()
      await p.waitForURL('**/studio')
      await p.waitForSelector('button.line')
      assert.equal(await p.locator('button.line').count(), 1)
      assert.match(await p.locator('.plannerBox summary').first().innerText(), en ? /300 × 320/ : /٣٠٠ × ٣٢٠/)
      // With a plan under way the front page offers to continue it.
      await p.locator('.brand').first().click()
      await p.waitForSelector('.w-doors')
      assert.equal(await p.locator('.w-acts .primary').getAttribute('href'), '/studio')
      await p.locator('nav a').first().click()
      await p.waitForURL('**/rooms/0')
      await context.close()
      console.log(tag, 'OK')
    }
  // A phone on its side scrolls normally instead of pinning scenes it has no room for.
  const side = await browser.newPage({ viewport: { width: 844, height: 390 } })
  await side.goto(url)
  await side.waitForSelector('.w-doors')
  assert.notEqual(await side.locator('.w-stage').evaluate((el) => getComputedStyle(el).position), 'sticky')
  assert.ok(await side.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  if (out) await side.screenshot({ path: path.join(out, 'side.png'), fullPage: true })
  await side.close()
  // With less motion the same page simply stands still.
  const calm = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  await calm.goto(url)
  await calm.waitForSelector('.w-doors')
  assert.ok((await calm.locator('.w-hero').boundingBox()).height <= 800)
  for (const img of await calm.locator('.w-frames img').all()) assert.equal(await img.evaluate((el) => getComputedStyle(el).clipPath), 'none')
  await calm.locator('.w-ghost').click()
  await calm.waitForFunction(() => Math.abs(document.getElementById('fit').getBoundingClientRect().top) < 2)
  console.log('still OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await new Promise((done) => server.httpServer.close(done))
}
