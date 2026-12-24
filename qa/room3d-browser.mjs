// Exercises dragging and the 3D room against the production build.
// Usage: npm run build && node qa/room3d-browser.mjs [folder for screenshots]
import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
const out = process.argv[2],
  port = 5712,
  url = 'http://127.0.0.1:' + port
const server = await preview({ logLevel: 'error', preview: { port, host: '127.0.0.1', strictPort: true } })
const errors = []
let browser
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()))
  p.on('requestfailed', (r) => errors.push('failed ' + r.url()))
  p.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()))
}
const launch = (gpu) =>
  chromium.launch({
    channel: 'chrome',
    args: gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--disable-gpu', '--enable-unsafe-swiftshader'],
  })
const tools = (p, touch) => {
  const kit = {
    items: () =>
      p.locator('.board .piece').evaluateAll((all) => all.map((g) => g.getAttribute('transform'))),
    settle: async () => {
      await p.waitForSelector('.viewport.ready canvas[data-frames]')
      for (let was = '', i = 0; i < 40; i++) {
        const now = await p.locator('.viewport canvas').getAttribute('data-frames')
        if (now === was) return +now
        was = now
        await p.waitForTimeout(200)
      }
      assert.fail('3D room never stops rendering')
    },
    view: (index) => p.locator('.viewSwitch button').nth(index).click(),
    // Room centimetres to page pixels.
    at: (x, z) =>
      p.locator('.board').evaluate(
        (el, [x, z]) => {
          const q = new DOMPoint(x, z).matrixTransform(el.getScreenCTM())
          return { x: q.x, y: q.y }
        },
        [x, z],
      ),
    press: async (from, to, { during, steps = 8 } = {}) => {
      if (!touch) {
        await p.mouse.move(from.x, from.y)
        await p.mouse.down()
        await p.mouse.move(to.x, to.y, { steps })
        await during?.()
        await p.mouse.up()
      } else {
        const cdp = await p.context().newCDPSession(p)
        const send = (type, q) =>
          cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q.x, y: q.y, id: 1 }] : [] })
        await send('touchStart', from)
        for (let i = 1; i <= steps; i++) {
          await send('touchMove', {
            x: from.x + ((to.x - from.x) * i) / steps,
            y: from.y + ((to.y - from.y) * i) / steps,
          })
          await p.waitForTimeout(16)
        }
        await during?.()
        await send('touchEnd')
        await cdp.detach()
      }
      await p.waitForTimeout(120)
    },
    // Hovering a piece changes the cursor, which locates it without test hooks in the app.
    find: async (over) => {
      const r = await p.locator('.viewport canvas').boundingBox()
      for (let y = 0.35; y < 0.85; y += 0.05)
        for (let x = 0.2; x < 0.8; x += 0.04) {
          const q = { x: r.x + r.width * x, y: r.y + r.height * y }
          await p.mouse.move(q.x, q.y)
          const on = (await p.locator('.viewport canvas').evaluate((el) => el.style.cursor)) === 'move'
          if (on === over) return q
        }
      assert.fail('nothing under the pointer')
    },
    shot: async (name, sel) => {
      if (!out) return
      const target = sel ? p.locator(sel) : p
      await target.screenshot({ path: path.join(out, name + '.png') })
    },
    fits: async () =>
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow'),
  }
  return kit
}
try {
  browser = await launch(true)
  for (const width of [1440, 390])
    for (const en of [false, true]) {
      const touch = width === 390,
        tag = (en ? 'en-' : 'ar-') + width
      const context = await browser.newContext({
        viewport: { width, height: touch ? 844 : 900 },
        hasTouch: touch,
        isMobile: touch,
        deviceScaleFactor: touch ? 2 : 1,
      })
      const p = await context.newPage()
      p.setDefaultTimeout(9000)
      // Show the planner tools that are folded away by default.
      await p.addInitScript(() => sessionStorage.setItem('daar-planner-tools', 'all'))
      watch(p)
      const t = tools(p, touch),
        T = (ar, english) => (en ? english : ar),
        button = (name) => p.getByRole('button', { name, exact: true }).first()
      await p.goto(url + '/rooms/0')
      await p.waitForSelector('.pin')
      if (en) await p.locator('.lang').click()
      await p.locator('.compose').click()
      // Hardware WebGL opens on the room itself.
      await t.settle()
      await t.fits()
      assert.deepEqual(await p.locator('.roomLabel:not([hidden])').allTextContents(), T(['٤٠٠ سم', '٣٢٠ سم'], ['400 cm', '320 cm']))
      await t.shot(tag + '-studio')
      await t.shot(tag + '-room', '.viewport')

      // An idle room draws nothing.
      const idle = await t.settle()
      await p.waitForTimeout(600)
      assert.equal(await t.settle(), idle)

      await t.view(0)
      const start = await t.items()
      await t.view(1)
      await t.settle()
      await p.locator('.viewport').scrollIntoViewIfNeeded()
      const piece = await t.find(true)
      await t.press(piece, { x: piece.x + 45, y: piece.y + 40 }, {
        during: async () => {
          assert.ok((await p.locator('.roomLabel.clearance:not([hidden])').count()) >= 3, 'live clearances')
          await t.shot(tag + '-drag3d')
        },
      })
      await t.settle()
      assert.equal(await p.locator('.roomLabel.clearance:not([hidden])').count(), 0)
      await t.view(0)
      const after = await t.items()
      assert.equal(after.filter((q, i) => q !== start[i]).length, 1, '3D drag moves one piece')
      await button(T('تراجع', 'Undo')).click()
      assert.deepEqual(await t.items(), start, 'one drag is one undo step')

      // Orbit from an empty spot changes the camera and nothing else.
      await t.view(1)
      await t.settle()
      await p.locator('.viewport').scrollIntoViewIfNeeded()
      const camera = () => p.locator('.viewport canvas').getAttribute('data-view')
      const was = await camera(),
        empty = await t.find(false)
      await t.press(empty, { x: empty.x + 70, y: empty.y + 2 })
      await t.settle()
      assert.notEqual(await camera(), was)
      await button(T('إعادة ضبط الكاميرا', 'Reset camera')).click()
      await t.settle()
      assert.equal(await camera(), was)

      if (touch) {
        const top = await p.evaluate(() => scrollY)
        await t.press({ x: empty.x, y: empty.y + 60 }, { x: empty.x, y: empty.y - 140 })
        await p.waitForTimeout(300)
        assert.ok((await p.evaluate(() => scrollY)) > top + 40, 'page scrolls from the empty 3D floor')
      }

      // Openings are drawn in the room and can be edited there.
      await button(T('أضف بابًا', 'Add door')).click()
      await button(T('أضف نافذة', 'Add window')).click()
      await t.settle()
      await t.shot(tag + '-openings', '.viewport')
      for (const n of [1, 2, 3, 4]) {
        await p.locator('.camera button').first().click()
        await p.locator('.camera button').first().click()
        await p.locator('.camera button').first().click()
        await p.locator('.camera button').first().click()
        await t.settle()
        if (!en) await t.shot(tag + '-orbit' + n, '.viewport')
      }
      await button(T('تراجع', 'Undo')).click()
      await button(T('تراجع', 'Undo')).click()

      // The 2D plan. The reported bug: dragging piece 1 while piece 2 is selected threw piece 2 instead.
      await t.view(0)
      await p.locator('button.line').nth(1).click()
      await p.locator('.board').scrollIntoViewIfNeeded()
      assert.deepEqual(await t.items(), start)
      const y0 = await p.evaluate(() => scrollY)
      await t.press(await t.at(105, 150), await t.at(145, 220), {
        during: async () => {
          assert.equal(await p.locator('.board .gapMarker').count(), 4)
          await t.shot(tag + '-drag2d')
        },
      })
      let now = await t.items()
      assert.notEqual(now[0], start[0])
      assert.deepEqual(now.slice(1), start.slice(1))
      assert.equal(await p.evaluate(() => scrollY), y0, 'page stays still while a piece is held')
      assert.equal(await p.locator('button.line').first().getAttribute('aria-pressed'), 'true')
      await button(T('تراجع', 'Undo')).click()
      assert.deepEqual(await t.items(), start)

      // Far outside the wall: stays flat against it. Armchair is 94 × 86.
      const edge = await t.at(105, 150),
        corner = await t.at(2, 4)
      await t.press(edge, corner)
      assert.equal((await t.items())[0], 'translate(47 43)')
      await button(T('تراجع', 'Undo')).click()

      // A press without movement selects only. A tap on the floor still places the selected piece.
      await t.press(edge, edge)
      assert.deepEqual(await t.items(), start)
      const spot = await t.at(300, 250)
      if (touch) await p.touchscreen.tap(spot.x, spot.y)
      else await p.mouse.click(spot.x, spot.y)
      const [, tx, tz] = (await t.items())[0].match(/\((\S+) (\S+)\)/)
      assert.ok(Math.abs(tx - 300) <= 1 && Math.abs(tz - 250) <= 1, 'tap to place')
      await button(T('تراجع', 'Undo')).click()

      await p.locator('.board').focus()
      await p.keyboard.press('ArrowRight')
      assert.equal((await t.items())[0], 'translate(115 145)')
      await button(T('تراجع', 'Undo')).click()

      if (!touch) {
        // Focusing the plan above may have scrolled the page.
        const held = await t.at(105, 150)
        await p.mouse.move(held.x, held.y)
        await p.mouse.down()
        await p.mouse.move(held.x + 60, held.y + 60, { steps: 4 })
        await p.keyboard.press('Escape')
        await p.mouse.up()
        assert.deepEqual(await t.items(), start, 'Escape cancels')
      } else {
        await p.evaluate(() => scrollTo(0, 0))
        const floor = await t.at(300, 280)
        await t.press(floor, { x: floor.x, y: floor.y - 200 })
        await p.waitForTimeout(300)
        assert.ok((await p.evaluate(() => scrollY)) > 40, 'page scrolls from the empty plan')
        assert.deepEqual(await t.items(), start)
      }
      await t.fits()

      // Contexts and scenes are released, so switching back and forth is safe.
      if (width === 1440 && !en)
        for (let i = 0; i < 20; i++) {
          await t.view(1)
          await p.waitForSelector('.viewport.ready canvas[data-frames]')
          await t.view(0)
          await p.waitForSelector('.board')
        }
      await context.close()
      console.log(tag, 'OK')
    }
  await browser.close()

  // Software rendering starts on the plan. 3D remains one press away.
  browser = await launch(false)
  {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    watch(p)
    await p.goto(url + '/rooms/0')
    await p.locator('.compose').click()
    await p.waitForSelector('.board')
    assert.equal(await p.locator('.viewport').count(), 0)
    await p.close()
  }
  const mark = errors.length
  for (const failure of ['webgl', 'download']) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
    p.on('pageerror', (e) => errors.push(e.message))
    if (failure === 'webgl')
      await p.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null
      })
    else await p.route('**/Preview-*.js', (r) => r.abort())
    await p.goto(url + '/rooms/0')
    await p.locator('.compose').click()
    await p.locator('.viewSwitch button').nth(1).click()
    await p.getByText('تعذّر عرض المجسم').waitFor()
    await p.waitForSelector('.board')
    assert.equal(await p.locator('.board .piece').count(), 3)
    await p.close()
  }
  assert.equal(errors.length, mark)
  console.log('Fallbacks OK')
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(errors)
  throw e
} finally {
  await browser?.close()
  await new Promise((r) => server.httpServer.close(r))
}
