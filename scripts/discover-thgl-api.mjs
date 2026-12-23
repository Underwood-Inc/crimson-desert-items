import { chromium } from 'playwright'

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
const urls = []
page.on('response', async (res) => {
  const url = res.url()
  if (/crimson|th\.gl|json|api|db|item|material|vendor/i.test(url) && res.request().resourceType() !== 'image') {
    const ct = res.headers()['content-type'] ?? ''
    if (url.includes('th.gl') || url.includes('crimson')) {
      urls.push({ url, status: res.status(), ct: ct.slice(0, 40) })
    }
  }
})
await page.goto('https://crimsondesert.th.gl/db/materials', { waitUntil: 'networkidle', timeout: 120000 })
await page.waitForTimeout(3000)
const unique = [...new Map(urls.map((u) => [u.url, u])).values()]
console.log(JSON.stringify(unique.slice(0, 80), null, 2))
await browser.close()