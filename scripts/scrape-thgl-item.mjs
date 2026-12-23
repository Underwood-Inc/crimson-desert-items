import { chromium } from 'playwright'

const url = process.argv[2] ?? 'https://crimsondesert.th.gl/db/materials/item_honey'
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 })
await page.waitForTimeout(2500)
const text = await page.locator('body').innerText()
console.log(JSON.stringify({ url, snippet: text.slice(0, 2500) }, null, 2))
await browser.close()