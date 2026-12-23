import { chromium } from 'playwright'

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
await page.goto('https://crimsondesert.th.gl/db/materials', { waitUntil: 'networkidle', timeout: 120000 })
await page.waitForTimeout(2000)
const links = await page.locator('a[href*="/db/"]').evaluateAll((els) =>
  els.map((a) => ({ href: a.getAttribute('href'), text: a.textContent?.trim().slice(0, 60) })).slice(0, 30),
)
const text = await page.locator('main, [role="main"], body').first().innerText()
console.log(JSON.stringify({ links: links.slice(0, 20), snippet: text.slice(0, 1500) }, null, 2))
await browser.close()