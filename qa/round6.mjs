import assert from 'node:assert/strict'
import path from 'node:path'
import { initial, composeRoom, saveDesign } from '../domain.ts'
export async function round6({ p, width, go, check, click }) {
  const dir = path.resolve('qa/round6')
  const loc = (sel) => p.locator(sel).first()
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
  for (const en of [false, true]) {
    const tag = (en ? 'en' : 'ar') + width
    async function shot(name, focus, alias) {
      await p.evaluate(async () => {
        await document.fonts.ready
        await Promise.allSettled([...document.images].map((i) => i.decode()))
      })
      if (focus)
        await loc(focus).evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }))
      else await p.evaluate(() => scrollTo(0, 0))
      await p.waitForTimeout(280)
      await check()
      for (const key of [name + '-' + tag, alias].filter(Boolean))
        await p.screenshot({ path: path.join(dir, key + '.png') })
    }
    await go('/rooms/0')
    const s = initial()
    s.en = en
    s.cart = { '1-2': 1 }
    saveDesign(s, 'Original', composeRoom(s, 0))
    delete s.boards
    await state(s)
    await go('/rooms/0')
    await loc('.brand img').evaluate((img) => img.decode())
    assert.ok(
      await loc('.brand img').evaluate(
        (img) => img.width >= 30 && img.alt === '' && getComputedStyle(img).transform === 'none',
      ),
    )
    assert.equal(await loc('link[rel=icon]').getAttribute('href'), '/brand/favicon.svg')
    await p.evaluate(async () => {
      const i = new Image(16, 16)
      i.src = '/brand/favicon.svg'
      await i.decode()
    })
    await shot('logo', null, !en && width === 1440 ? 'desktop' : !en && width === 390 ? 'mobile' : '')
    await p.locator('.pin').nth(1).press('Enter')
    await p.waitForSelector('dialog')
    await p.keyboard.press('Escape')
    await p.waitForSelector('dialog:has(> .pad)', { state: 'detached' })
    assert.equal(await p.locator('.lineinfo').nth(1).getAttribute('aria-pressed'), 'true')
    // Phones list the pieces right below the photo instead.
    if (width > 900) {
      assert.match(await loc('.pieceBar').innerText(), en ? /Qamar/ : /قمر/)
      await click('.pieceBar summary')
      assert.equal(await loc('.pieceBar').getAttribute('open'), null)
    } else assert.ok(await loc('.pieceBar').isHidden())
    await p.locator('.lineinfo').nth(2).click()
    await p.keyboard.press('Escape')
    await p.waitForSelector('dialog:has(> .pad)', { state: 'detached' })
    assert.equal(await p.locator('.pin').nth(2).getAttribute('aria-pressed'), 'true')
    await click('aside a[href="/boards/r0"]')
    await p.waitForSelector('.sheet')
    await shot('sheet', null, en && width === 1440 ? 'feature' : !en && width === 390 ? 'feature-mobile' : '')
    await click('.editPiece .soft')
    await p.selectOption('[name=replacement]', {
      label: await p
        .locator('[name=replacement] option')
        .evaluateAll((opts) => opts.find((o) => /Shade chair|كرسي ظل/.test(o.textContent)).textContent),
    })
    await shot('swap', '.alternative')
    await click('.alternative button:last-child')
    assert.match(await loc('.sample').innerText(), en ? /Sakan/ : /كرسي سَكَن/)
    await click('.editPiece .soft')
    await p.selectOption('[name=replacement]', {
      index: await p
        .locator('[name=replacement] option')
        .evaluateAll((opts) => opts.findIndex((o) => /Shade chair|كرسي ظل/.test(o.textContent))),
    })
    await click('.alternative .primary')
    await click('.editPiece .actions button:nth-child(2)')
    await click('.tones button:last-child')
    await p.fill('[name=boardName]', en ? 'Quiet afternoon' : 'هدوء الظهيرة')
    await click('.saveBoard')
    await p.waitForURL('**/boards/1')
    await go('/boards/1')
    await p.waitForSelector('.sheet.ink')
    const after = await state()
    assert.deepEqual(after.boards[0].ids, [2, 20, 4])
    assert.deepEqual(after.plan, s.plan)
    assert.deepEqual(after.designs, s.designs)
    assert.deepEqual(after.cart, s.cart)
    await shot('saved', null, !en && width === 1440 ? 'arabic' : en && width === 1440 ? 'result' : '')
    await p.evaluate(() => {
      window.print = () => (window.didPrint = true)
    })
    await click('.fTop button:last-child')
    await p.waitForFunction(() => window.didPrint)
    await p.emulateMedia({ media: 'print' })
    assert.ok(await loc('.boardTools').isHidden())
    if (width === 1440) {
      const pdf = await p.pdf({ format: 'A4', printBackground: true, path: path.join(dir, tag + '.pdf') })
      assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1)
    }
    await p.emulateMedia({ media: 'screen' })
    await click('.toBag')
    await p.waitForSelector('main .line')
    await go('/boards/1')
    await click('.toBag')
    await p.waitForSelector('main .line')
    const changed = await state()
    assert.deepEqual(changed.cart, { '1-2': 1, '2-20': 1, '2-4': 1 })
    changed.db[20].stock = 0
    changed.db[4].price += 2500
    await state(changed)
    await go('/me')
    await click('.boardLink[href="/boards"]')
    await click('.boardEntry button')
    await p.waitForSelector('.unavailable')
    assert.equal(await p.locator('.sheet [role=alert]').count(), 2)
    assert.ok(await loc('.toBag').isDisabled())
    await shot('changed', '.sheetSum')
    await go('/studio')
    await click('.planTitle button')
    await click('.design button')
    await click('.workspace a[href="/boards/plan"]')
    await p.waitForSelector('.sheet')
    assert.equal(await p.locator('.sample').count(), 3)
    await check()
    console.log('Round 6', tag, 'OK')
  }
}
