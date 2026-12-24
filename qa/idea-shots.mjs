// Rebuild the planner pictures on the front page from the real planner, in both languages.
// Usage: npm run build && node qa/idea-shots.mjs (needs Chrome with a GPU)
import { preview } from 'vite'
import { chromium } from 'playwright'
import sharp from 'sharp'
const port = 5714,
  url = 'http://127.0.0.1:' + port
const server = await preview({ logLevel: 'error', preview: { port, host: '127.0.0.1', strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const write = async (shot, name) => {
  const img = sharp(shot).resize(1600)
  await img.clone().avif({ quality: 58 }).toFile('public/' + name + '.avif')
  await img.webp({ quality: 78 }).toFile('public/' + name + '.webp')
}
try {
  for (const en of [false, true]) {
    const p = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 }),
      tail = en ? '-en' : ''
    await p.goto(url + '/rooms/0')
    if (en) await p.locator('.lang').click()
    await p.locator('.compose').click()
    await p.locator('.viewSwitch button').nth(1).click()
    await p.waitForSelector('.viewport.ready')
    const frame = await p.addStyleTag({
      content:
        '.viewport{position:fixed!important;inset:0;width:1200px!important;height:800px!important;z-index:99999;border-radius:0!important}.viewport canvas{width:100%!important;height:100%!important}.camera,header,footer,[role=status]{display:none!important}.roomLabel{font-size:22px!important;padding:8px 14px!important}',
    })
    await p.waitForTimeout(3000)
    await write(await p.locator('.viewport').screenshot(), 'idea-3d' + tail)
    await frame.evaluate((el) => el.remove())
    await p.locator('.viewSwitch button').first().click()
    await p.waitForSelector('.board')
    await p.addStyleTag({
      content:
        '.board{position:fixed!important;inset:0;margin:auto!important;width:900px!important;height:720px!important;max-width:none!important;max-height:none!important;z-index:99999}body::after{content:"";position:fixed;inset:0;background:#edf4f1;z-index:99998}header,footer,[role=status]{display:none!important}',
    })
    await p.waitForTimeout(600)
    await write(await p.screenshot(), 'idea-2d' + tail)
    await p.close()
  }
} finally {
  await browser.close()
  await new Promise((done) => server.httpServer.close(done))
}
