import { chromium } from 'playwright'

const url = process.argv[2] ?? 'https://crimsondesert.th.gl/db/materials/item_honey'
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 })
await page.waitForTimeout(2000)

const data = await page.evaluate(() => {
  const body = document.body.innerText
  const lines = body.split('\n').map((l) => l.trim()).filter(Boolean)
  const priceIdx = lines.findIndex((l) => l === 'PRICE')
  const sellBlock =
    priceIdx >= 0
      ? {
          label: lines[priceIdx],
          value: lines[priceIdx + 1],
          next: lines.slice(priceIdx, priceIdx + 6),
        }
      : null
  const soldByIdx = lines.findIndex((l) => l === 'SOLD BY')
  const soldBy = soldByIdx >= 0 ? lines.slice(soldByIdx + 1, soldByIdx + 12) : []
  const h1 = document.querySelector('h1')?.textContent?.trim()
  return { h1, sellBlock, soldBy, title: document.title }
})

console.log(JSON.stringify(data, null, 2))
await browser.close()