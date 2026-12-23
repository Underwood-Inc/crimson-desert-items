import { chromium } from 'playwright'

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.goto('https://vulkk.com/database/crimson-desert/items/abyss-cell/', {
  waitUntil: 'domcontentloaded',
  timeout: 120000,
})
await page.waitForTimeout(5000)
const title = await page.title()
const text = await page.locator('body').innerText()
console.log(JSON.stringify({ title, snippet: text.slice(0, 1200) }, null, 2))
await browser.close()