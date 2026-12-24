import assert from 'node:assert/strict'
import path from 'node:path'
import { initial, empty, saveBoard, saveDesign } from '../domain.ts'
export async function round7({ p, width, go, check, click }) {
  const dir = path.resolve('qa/round7')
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
    const originalName = en ? 'Study' : 'غرفة المكتب',
      newName = en ? 'Two seats' : 'مقعدان'
    const old = { ...empty(), items: [{ id: 0, x: 10, z: 0, a: 0 }] }
    const base = {
      ...old,
      w: 220,
      d: 190,
      openings: [{ kind: 'door', wall: 'top', offset: 0, width: 80, reverse: false }],
    }
    saveDesign(s, originalName, base)
    saveDesign(s, en ? 'Legacy' : 'تصميم قديم', old)
    saveBoard(s, en ? 'The reading pair' : 'جلسة القراءة', [0, 0, 6], 'mist')
    await state(s)
    await go('/boards/1')
    assert.ok(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
    await loc('.tryRoom').tap()
    const source = loc('[name=fitSource]')
    const match = (i) => loc('[name=match' + i + ']')
    assert.equal(await match(0).inputValue(), '-1')
    assert.equal(await match(1).inputValue(), '-2')
    await source.selectOption('0')
    await click('.beginTrial')
    assert.equal(await p.locator('.fitList .fitRow').count(), 2)
    assert.equal(await p.locator('.trialSvg [data-kind]').count(), 0)
    await click('.reviewAgain')
    await source.selectOption('1')
    assert.equal(await match(0).inputValue(), '0')
    assert.equal(await match(1).inputValue(), '-2')
    await match(1).selectOption('-1')
    await shot('matching', width < 901 ? '.matchPanel' : null, '')
    await loc('.beginTrial').press('Enter')
    const glyphs = p.locator('.trialSvg g[role=button]')
    const rows = p.locator('.fitList .fitRow')
    assert.equal(await glyphs.count(), 2)
    assert.equal(await rows.count(), 3)
    assert.equal(await p.locator('.fitList .missing').count(), 1)
    assert.equal(await p.locator('.fitList .conflict').count(), 1)
    assert.ok(await loc('.trialSave button').isDisabled())
    await shot(
      'warning',
      width < 901 ? '.trialMap' : null,
      !en && width === 1440 ? 'feature' : !en && width === 390 ? 'feature-mobile' : '',
    )
    await loc('.fitStats button:last-child').tap()
    assert.equal(await rows.last().getAttribute('aria-pressed'), 'true')
    await loc('.fitStats button:nth-child(2)').tap()
    assert.equal(await rows.first().getAttribute('aria-pressed'), 'true')
    await glyphs.nth(1).tap()
    assert.equal(await rows.nth(1).getAttribute('aria-pressed'), 'true')
    await rows.first().press('Enter')
    assert.equal(await glyphs.first().getAttribute('aria-pressed'), 'true')
    const before = await glyphs.first().getAttribute('transform')
    await glyphs.first().press('ArrowDown')
    assert.notEqual(await glyphs.first().getAttribute('transform'), before)
    const undo = loc('.nudges button:last-child')
    await undo.tap()
    assert.equal(await glyphs.first().getAttribute('transform'), before)
    await loc('.nudges button:nth-child(5)').tap()
    assert.match(await loc('.trialControls>small').innerText(), /90|٩٠/)
    await undo.tap()
    await loc('.fitActions button').tap()
    assert.equal(await p.locator('.fitList .conflict').count(), 0)
    await undo.press('Enter')
    assert.equal(await p.locator('.fitList .conflict').count(), 1)
    await click('.fitActions button')
    const cost = await loc('.fitCost strong').innerText()
    await p.selectOption('[name=fitSize]', '1')
    assert.notEqual(await loc('.fitCost strong').innerText(), cost)
    await undo.tap()
    assert.equal(await loc('.fitCost strong').innerText(), cost)
    await rows.last().tap()
    assert.match(await loc('.trialControls .fitNote').innerText(), en ? /Too big/ : /أكبر/)
    await click('.omit')
    await loc('.fitList summary').tap()
    assert.equal(await loc('.fitList').getAttribute('open'), null)
    await click('.fitList summary')
    await p.fill('[name=copyName]', originalName)
    assert.ok(await loc('.trialSave button').isDisabled())
    await p.fill('[name=copyName]', newName)
    await shot(
      'layout',
      width < 901 ? '.trialMap' : null,
      en && width === 1440 ? 'desktop' : en && width === 390 ? 'mobile' : '',
    )
    await click('.trialSave button')
    await p.waitForSelector('.trialSuccess')
    await shot(
      'saved',
      width < 901 ? '.trialSuccess' : null,
      en && width === 1440 ? 'result' : !en && width === 1440 ? 'arabic' : '',
    )
    await click('.trialSuccess .compareStart')
    await p.waitForSelector('.duo')
    assert.deepEqual(await p.locator('.duoPick select').evaluateAll(els=>els.map(e=>e.value)),['2','0'])
    await check()
    await click('.duoHead button')
    await click('.trialSuccess button')
    await p.waitForSelector('.board')
    assert.equal(await p.locator('button.line').count(), 2)
    await go('/studio')
    await click('.planTitle button')
    assert.equal(await p.locator('.design').count(), 3)
    await click('.design button')
    assert.equal(await p.locator('button.line').count(), 2)
    const data = await state()
    assert.deepEqual(data.boards, s.boards)
    assert.deepEqual(data.plan, s.plan)
    assert.deepEqual(data.designs.slice(1), s.designs)
    assert.deepEqual(data.cart, s.cart)
    assert.equal(data.designs[0].name, newName)
    assert.deepEqual(data.designs[0].plan.openings, base.openings)
    await check()
    console.log('Round 7', tag, 'OK')
  }
}
