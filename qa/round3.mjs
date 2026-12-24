import path from 'node:path'
import assert from 'node:assert/strict'
export async function round3({ p, width, go, check, click, btn }) {
  const shot = async (name) => {
    await p.evaluate(async () => {
      await document.fonts.ready
      // Photos far below the fold load lazily, so ask for them before waiting.
      for (const img of document.images) img.loading = 'eager'
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})))
    })
    await p.waitForTimeout(340)
    await check()
    await p.screenshot({ path: path.resolve('qa/round3/' + name + '.png') })
  }
  const top = () => p.evaluate(() => scrollTo(0, 0))
  await go('/discover')
  await shot(width === 1440 ? 'desktop' : width === 390 ? 'mobile' : 'catalog' + width)
  await click('.directory a[href="/shops/2"]')
  await shot('maker' + width)
  await btn('متابعة الصانع')
  await p.getByText('إلغاء المتابعة').waitFor()
  await click('.lang')
  await p.getByText('Unfollow').waitFor()
  await check()
  await click('.lang')
  await go('/rooms/4')
  await shot('entry' + width)
  await click('.compose')
  await btn('الغرفة 3D')
  await p.waitForSelector('canvas[data-view]', { timeout: 15000 })
  await top()
  await shot('entryModel' + width)
  await btn('المخطط 2D')
  await click('.swapOpen')
  await p.locator('.swap select').selectOption('6')
  assert.ok(await p.locator('.swActions .primary').isDisabled())
  await btn('إلغاء')
  assert.match(await p.locator('button.line').first().innerText(), /مقعد/)
  await go('/discover')
  await click('.journal a[href="/rooms/5"]')
  await shot(width === 1440 ? 'arabic' : 'breakfast' + width)
  await click('.compose')
  await btn('الغرفة 3D')
  await p.waitForSelector('canvas[data-view]', { timeout: 15000 })
  await top()
  await shot('breakfastModel' + width)
  await btn('المخطط 2D')
  await p.locator('[name=budget]').fill('3000')
  await p.locator('button.line').nth(1).click()
  await click('.swapOpen')
  await p.locator('.swap select').selectOption('20')
  await shot(width === 1440 ? 'feature' : width === 390 ? 'feature-mobile' : 'swap' + width)
  assert.match(await p.locator('.swStatus').innerText(), /١٦٥/)
  await p.keyboard.press('Escape')
  assert.match(await p.locator('button.line').nth(1).innerText(), /كرسي وَرَق/)
  async function apply() {
    await click('.swapOpen')
    await p.locator('.swap select').selectOption('20')
    await btn('استبدال القطعة')
    await p.getByText('تحدّثت قائمة المخطط').waitFor()
  }
  await apply()
  await btn('تراجع')
  assert.match(await p.locator('button.line').nth(1).innerText(), /كرسي وَرَق/)
  await apply()
  await btn('حفظ')
  await p.getByText('حُفظ المخطط').waitFor()
  await p.reload()
  await p.waitForSelector('button.line')
  assert.match(await p.locator('button.line').nth(1).innerText(), /كرسي ظل/)
  await p.locator('button.line').nth(1).click()
  await top()
  await shot(width === 1440 ? 'result' : 'plan' + width)
  await click('.lang')
  await p.locator('button.line').nth(1).click()
  await click('.swapOpen')
  await p.locator('.swap select').selectOption('32')
  await shot('english' + width)
  await btn('Cancel')
  await click('.planBuy .primary')
  await p.waitForURL('**/cart')
  assert.match(await p.locator('main').innerText(), /3,155/)
  await btn('Checkout')
  await p.selectOption('[name=city]', '0')
  await btn('Confirm demo order')
  await click('main .primary')
  await p.waitForSelector('.shipment')
  assert.equal(await p.locator('.shipment').count(), 2)
  await shot('order' + width)
  await go('/orders/1001')
  assert.match(await p.locator('main').innerText(), /3,155/)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await go('/discover')
  assert.equal(await p.locator('.journal').evaluate((el) => getComputedStyle(el).animationName), 'none')
  await p.locator('input[type=search]').fill('no matches in this store')
  await btn('No results, clear filters')
  assert.equal(await p.locator('.grid article').count(), 18)
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await click('.lang')
  await p.getByText('مختارات دَار').waitFor()
  if (width === 390) {
    // Synthetic legacy record in the disposable Playwright browser context.
    await p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const r = indexedDB.open('daar-v1', 1)
          r.onerror = reject
          r.onsuccess = () => {
            const tx = r.result.transaction('demo', 'readwrite'),
              store = tx.objectStore('demo'),
              read = store.get(1)
            read.onsuccess = () => {
              const s = read.result
              s.version = 2
              s.db.length = 24
              s.points.length = 12
              s.covers = [1, 0, 3, 2]
              s.orders = []
              s.reviews = { 12: { status: 'approved', reason: '' } }
              s.db.push(
                ...s.db.slice(0, 2).map((v, i) => ({
                  ...v,
                  model: 0,
                  p: 12,
                  id: i + 24,
                  name: ['مقعد سابق', 'Legacy chair'],
                })),
              )
              s.cart = { '0-24': 1 }
              s.plan.items = [{ id: 25, x: 30, z: 30, a: 90 }]
              s.designs = [{ name: 'Legacy', plan: s.plan }]
              store.put(s, 1)
            }
            tx.oncomplete = () => {
              r.result.close()
              resolve(true)
            }
            tx.onabort = reject
          }
        }),
    )
    await go('/studio')
    await p.getByText('مقعد سابق', { exact: false }).first().waitFor()
    assert.equal(await p.locator('[role=alert]').count(), 0)
    await btn('حفظ')
    await p.getByText('حُفظ المخطط').waitFor()
    await go('/cart')
    assert.match(await p.locator('main').innerText(), /مقعد سابق/)
    await go('/products/36')
    assert.equal(await p.locator('h1').innerText(), 'مقعد سابق')
  }
  console.log('Round 3', width, 'OK')
}
