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
const snap = (name) => p.screenshot({ path: path.resolve('qa/round10', name + '.png') })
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
    p.setDefaultTimeout(6500)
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
    await click('.pin')
    await click('dialog .actions button')
    await click('nav a[href="/studio"]')
    for (const name of ['جلسة الشرفة', 'ركن القراءة']) {
      await btn('حفظ باسم')
      await p.fill('[name=title]', name)
      await click('.saveForm button')
      await p.waitForSelector('.saveForm', { state: 'detached' })
    }
    await click('.planBuy .primary')
    await p.waitForURL('**/cart')
    await btn('زيادة')
    await click('main .primary')
    await p.waitForURL('**/checkout')
    await p.selectOption('[name=city]', '0')
    await click('main .primary')
    await p.waitForURL('**/success/1001')
    await click('main .primary')
    await click('main a[href="/seller"]')
    for (let i = 0; i < 3; i++) await click('.shipment button')
    await go('/studio')
    for (let i = 0; i < 2; i++) {
      await click('.planTitle button')
      await p.locator('.design .stLaunch').nth(i).tap()
      await click('.delLaunch')
      await loc('.delUnit select').selectOption('0')
      await click('.delApply')
      await click('.stSave')
      await p.waitForFunction(() => document.querySelector('.stMsg')?.textContent.includes('حُفظت'))
      await click('.stExit')
      await p.keyboard.press('Escape')
    }
    await go('/orders/1001')
    await click('.startReturn')
    await p.selectOption('[name=reason]', '0')
    if (mode === 'before') {
      await shot('before')
      assert.equal(await p.locator('[name=units] option').count(), 2)
      await click('form.returnSlip .primary')
      await p.waitForSelector('.pending')
      p.on('dialog', async (dlg) => {
        console.log(dlg.message())
        await dlg.accept()
      })
      await go('/studio')
      await click('.planTitle button')
      for (let i = 0; i < 2; i++) {
        await p.locator('.design .stLaunch').nth(i).click()
        console.log('design', i, await loc('.delLaunch').innerText())
        await shot('before-' + i, '.stMap')
        await click('.stExit')
      }
    }
    if (mode !== 'before') {
      const form = loc('form.returnSlip .primary')
      assert.ok(await form.isDisabled())
      await loc('[data-unit="2"]').tap()
      await click('.lang')
      assert.equal(await loc('[data-unit="2"]').getAttribute('aria-pressed'), 'true')
      await p.selectOption('[name=units]', '2')
      assert.equal(await p.locator('.unitImpact strong').count(), 2)
      await p.selectOption('[name=units]', '1')
      assert.ok(await form.isDisabled())
      await click('.returnHead button')
      await click('.startReturn')
      assert.equal(await loc('[name=reason]').inputValue(), '')
      await p.reload()
      await click('.startReturn')
      await p.selectOption('[name=reason]', '1')
      await loc('[data-unit="1"]').press('Space')
      assert.match(await loc('.unitImpact').innerText(), /1,385/)
      if (mode === 'final') {
        assert.match(await loc('.unitGap b').innerText(), /15/)
        assert.ok(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
      }
      const alias = width === 1440 ? 'desktop' : width === 390 ? 'mobile' : null
      if (mode === 'edge') await shot('edge')
      else {
        await shot('en' + width)
        if (alias) await shot(alias)
      }
      await click('.lang')
      assert.equal(await loc('[data-unit="1"]').getAttribute('aria-pressed'), 'true')
      if (mode === 'final') {
        await shot('ar' + width)
        if (alias) await shot('ar-' + alias)
      }
      await form.press('Enter')
      await p.waitForSelector('.pending .unitReceipt')
      await p.reload()
      await p.waitForSelector('.pending')
      assert.equal(await p.locator('.startReturn').count(), 0)
      await go('/admin')
      await p.fill('[name=decision]', 'تم التحقق')
      await click('.reviewReturn .primary')
      await go('/seller')
      await p.selectOption('[name=good]', '1')
      await click('.inspection button')
      await p.waitForSelector('.received')
      await go('/orders/1001')
      await click('.startReturn')
      assert.equal(await p.locator('[data-unit]').count(), 1)
      assert.equal(await loc('[data-unit]').getAttribute('data-unit'), '2')
      await click('.returnHead button')
      await go('/studio')
      await click('.planTitle button')
      for (let i = 0; i < 2; i++) {
        await p.locator('.design .stLaunch').nth(i).click()
        // The stage planner is fetched on first use.
        await p.waitForSelector('.staging .stMap')
        assert.equal(await p.locator('.staging>.delAlert').count(), i === 0 ? 1 : 0)
        assert.equal(await p.locator('.stMap .owned[role=button]').count(), i)
        assert.equal(await loc('.stMsg').innerText(), '')
        if (mode === 'final' && width === 1440) await shot(i ? 'unaffected' : 'after', '.stMap')
        await click('.stExit')
        await p.waitForSelector('.staging', { state: 'detached' })
      }
      await p.goBack()
      await p.reload()
      await p.waitForSelector('.received .unitReceipt')
      await check()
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
