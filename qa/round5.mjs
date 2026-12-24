import { initial, quote } from '../domain.ts'
import assert from 'node:assert/strict'
import path from 'node:path'
export async function round5({ p, width, go, check, click }) {
  const loc = (sel) => p.locator(sel).first()
  async function state(data) {
    return p.evaluate(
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
  }
  for (const en of [false, true]) {
    const lang = en ? 'en' : 'ar'
    const shot = async (sel, kind, alias) => {
      await check()
      await loc(sel).evaluate(async (el) => {
        await document.fonts.ready
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
      })
      await p.waitForTimeout(260)
      const names = [kind + '-' + lang + width]
      if (alias) names.push(alias)
      for (const n of names) await p.screenshot({ path: path.resolve('qa/round5/' + n + '.png') })
    }
    const s = initial()
    s.en = en
    s.stores[0].discount = 10
    s.cart = { '0-0': 3, '0-6': 1, '1-2': 1 }
    await go('/rooms/0')
    await state(s)
    await go('/checkout')
    await p.check('main input[type=checkbox]')
    await p.selectOption('[name=city]', '0')
    await click('main .primary')
    await p.waitForURL('**/success/1001')
    await go('/seller')
    for (let i = 0; i < 3; i++) await click('.shipment button')
    await go('/orders/1001')
    assert.equal(await p.locator('.startReturn').count(), 1)
    const original = (await state()).orders[0]
    const request = async (id, qty, first) => {
      await loc('.startReturn').press('Enter')
      assert.ok(await loc('[name=item]').evaluate((el) => el === document.activeElement))
      await p.selectOption('[name=item]', id)
      await p.selectOption('[name=units]', qty)
      assert.ok(await loc('form.returnSlip button.primary').isDisabled())
      await p.selectOption('[name=reason]', first ? '1' : '3')
      if (first)
        await shot(
          'form.returnSlip',
          'request',
          !en && width === 1440 ? 'desktop' : !en && width === 390 ? 'mobile' : '',
        )
      await loc('form.returnSlip button.primary').press('Enter')
      await p.waitForSelector('.pending')
      await check()
    }
    await request('0', '2', true)
    await go('/orders/1001')
    await click('.startReturn')
    assert.equal(await p.locator('[name=item] option').count(), 1)
    assert.equal(await loc('[name=item]').inputValue(), '6')
    await click('.returnHead button')
    await go('/admin')
    assert.ok(await loc('.reviewReturn button').isDisabled())
    const approval = en ? 'Two seats arrived damaged.' : 'وصل كرسيّان بتلف في القماش.'
    await p.fill('[name=decision]', approval)
    await shot('.pending', 'review', en && width === 1440 ? 'feature' : '')
    await click('.reviewReturn .primary')
    await go('/seller')
    assert.equal(await loc('[name=qty]').inputValue(), '3')
    assert.ok(await loc('.inspection button').isDisabled())
    await p.selectOption('[name=good]', '1')
    await shot('.approved', 'inspect', !en && width === 390 ? 'feature-mobile' : '')
    await loc('.inspection button').press('Enter')
    await p.waitForSelector('.received')
    assert.equal(await p.locator('.inspection').count(), 0)
    assert.equal(await loc('[name=qty]').inputValue(), '4')
    await go('/seller')
    assert.equal(await loc('[name=qty]').inputValue(), '4')
    assert.match(await loc('.retained strong').innerText(), en ? /4,289.04/ : /٤٬٢٨٩٫٠٤/)
    await check()
    await go('/orders/1001')
    await p.waitForSelector('.received')
    await shot(
      '.returns',
      'received',
      en && width === 1440 ? 'result' : !en && width === 1440 ? 'arabic' : '',
    )
    assert.ok((await loc('.received').innerText()).includes(approval))
    const data = await state(),
      [first, second] = data.orders[0].parts
    assert.deepEqual(second, original.parts[1])
    assert.deepEqual(first.lines, original.parts[0].lines)
    assert.equal(first.cut, 77600)
    assert.equal(data.db[0].stock, 4)
    assert.equal(data.db[2].stock, 5)
    await request('6', '1', false)
    await go('/admin')
    await p.fill('[name=decision]', en ? 'Outside the return period.' : 'انتهت مهلة الإرجاع.')
    await click('.reviewReturn button:last-child')
    await go('/orders/1001')
    await p.waitForSelector('.declined')
    await shot('.declined', 'declined', '')
    await click('.startReturn')
    assert.equal(await p.locator('[name=item] option').count(), 2)
    assert.equal(await p.locator('[name=units] option').count(), 1)
    await check()
    assert.equal((await state()).db[6].stock, 5)
    const legacy = initial()
    legacy.en = en
    legacy.orders = [4, 5, 6].map((step) => ({
      id: 1000 + step,
      date: Date.now(),
      parts: quote({ '0-0': 1 }, legacy.db, legacy.stores, false).map((v) => ({ ...v, step })),
    }))
    await state(legacy)
    await go('/admin')
    await p.fill('[name=decision]', 'OK')
    await click('.reviewReturn .primary')
    await go('/seller')
    assert.equal(await p.locator('.shipment').count(), 3)
    assert.equal(await p.locator('.inspection').count(), 1)
    assert.equal((await state()).db[0].stock, 6)
    await check()
    console.log('Round 5', width, lang, 'OK')
  }
}
