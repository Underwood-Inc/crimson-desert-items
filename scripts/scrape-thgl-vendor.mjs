import { chromium } from 'playwright'

const url = process.argv[2] ?? 'https://crimsondesert.th.gl/db/vendors'
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.goto('https://crimsondesert.th.gl/db/vendors/vendor_southernstreetvendor1', {
  waitUntil: 'networkidle',
  timeout: 120000,
})
await page.waitForTimeout(2500)
const text = await page.locator('body').innerText()
const iron = text.match(/Iron Ore[\s\S]{0,120}/)?.[0]
console.log(text.slice(text.indexOf('STOCK') || 0, (text.indexOf('STOCK') || 0) + 1500))
console.log('IRON', iron)
await browser.close()