import assert from 'node:assert/strict'
import path from 'node:path'
import { initial } from '../domain.ts'

export async function round4({ p, width, go, check, click, btn }) {
  const shot = async (name, focus = false) => {
    await p.evaluate(async (focus) => {
      await document.fonts.ready
      window.scrollTo(
        0,
        focus
          ? document.querySelector('.openingTools').getBoundingClientRect().top + window.scrollY - 12
          : 0,
      )
    }, focus)
    await p.waitForTimeout(320)
    await check()
    await p.screenshot({ path: path.resolve('qa/round4/' + name + '.png') })
  }
  const legacy = initial()
  legacy.plan.items = [
    { id: 0, x: 100, z: 60, a: 0 },
    { id: 2, x: 230, z: 88, a: 0 },
    { id: 4, x: 187, z: 198, a: 0 },
  ]
  legacy.designs = [{ name: 'ركن قديم', plan: structuredClone(legacy.plan) }]
  assert.equal(legacy.plan.openings, undefined)
  await go('/rooms/0')
  await p.evaluate(
    (data) =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open('daar-v1', 1)
        r.onerror = reject
        r.onsuccess = () => {
          const t = r.result.transaction('demo', 'readwrite')
          t.objectStore('demo').put(data, 1)
          t.oncomplete = () => {
            r.result.close()
            resolve(true)
          }
          t.onabort = reject
        }
      }),
    legacy,
  )
  await go('/studio')
  const entries = () => p.locator('.board [data-kind]').count()
  const blocked = async () => {
    await p.locator('.pathStatus.blocked').waitFor()
    assert.match(await p.locator('.hit').first().innerText(), /كرسي/)
  }
  const clear = () => p.waitForSelector('.pathStatus.clear')
  const edit = (i) => p.locator('.openingTools select').selectOption(String(i))
  const field = (k) => p.locator('[name=opening-' + k + ']')
  await click('.planTitle button')
  await click('.design button')
  assert.equal(await entries(), 0)
  assert.equal(await p.locator('button.line').count(), 3)
  await btn('أضف نافذة')
  await p.locator('.openingEdit select').selectOption('right')
  await field('width').fill('135')
  await field('width').press('Enter')
  await field('offset').fill('140')
  await field('offset').press('Enter')
  assert.equal(await field('offset').inputValue(), '140')
  await btn('تم')
  await btn('أضف بابًا')
  await clear()
  await btn('زيادة العرض')
  await blocked()
  await btn('إنقاص العرض')
  await clear()
  await click('.flip')
  await blocked()
  await click('.flip')
  await clear()
  await shot(width === 1440 ? 'desktop' : width === 390 ? 'mobile' : 'editor' + width, width < 600)
  await btn('تم')
  await btn('أعلى')
  await blocked()
  await shot(
    width === 1440 ? 'feature' : width === 390 ? 'feature-mobile' : 'blocked' + width,
    width < 600,
  )
  await btn('حفظ')
  await p.locator('.draft').waitFor()
  await check()
  await btn('مراجعة العائق')
  await click('.swapOpen')
  await p.locator('.swap select').selectOption('1')
  assert.ok(await p.locator('.swActions .primary').isDisabled())
  assert.match(await p.locator('.swStatus').innerText(), /الباب/)
  await p.locator('.swap select').selectOption('20')
  assert.ok(await p.locator('.swActions .primary').isEnabled())
  await shot(width === 1440 ? 'arabic' : 'swap' + width)
  await btn('استبدال القطعة')
  await clear()
  await btn('تراجع')
  await blocked()
  await btn('حفظ باسم')
  await btn('حفظ كمسودة')
  await p.locator('.saveForm input').fill('مسودة')
  await click('.saveForm button')
  await p.getByText('حُفظ التصميم').waitFor()
  await p.reload()
  await blocked()
  await btn('إبعاد القطعة')
  await clear()
  await btn('تراجع')
  await blocked()
  await btn('يمين')
  await clear()
  await btn('حفظ')
  await p.getByText('حُفظ المخطط').waitFor()
  await p.reload()
  await clear()
  assert.equal(await entries(), 2)
  assert.equal(await p.locator('.board>g').first().getAttribute('transform'), 'translate(157 93)')
  await shot(width === 1440 ? 'result' : 'clear' + width, width < 600)
  await edit(0)
  assert.equal(await field('width').inputValue(), '135')
  assert.equal(await field('offset').inputValue(), '140')
  await btn('حذف الفتحة')
  assert.equal(await entries(), 1)
  await btn('تراجع')
  assert.equal(await entries(), 2)
  assert.equal(await field('offset').inputValue(), '140')
  await edit(1)
  await click('.lang')
  await shot('en' + width, width < 600)
  await btn('Increase Width')
  await btn('Done')
  await btn('Undo')
  assert.equal(await field('width').inputValue(),'90')
  await btn('Done')
  await btn('Left')
  await p.locator('.blocked').waitFor()
  await btn('Move clear')
  await clear()
  await click('.planTitle button')
  await p.locator('.design button:first-child').last().click()
  assert.equal(await entries(), 0)
  await btn('Discard edits')
  assert.equal(await entries(), 2)
  await clear()
  await check()
  console.log('Round 4', width, 'OK')
}

