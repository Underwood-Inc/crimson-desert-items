import { chromium } from 'playwright'

const url = process.argv[2]
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 })
await page.waitForTimeout(2000)

const data = await page.evaluate(() => {
  const entries = []
  document.querySelectorAll('dt, th, [class*="label"], h2, h3, strong').forEach((el) => {
    const t = el.textContent?.trim()
    if (!t || t.length > 40) return
    const next = el.nextElementSibling?.textContent?.trim()
    if (next && next.length < 80) entries.push({ label: t, value: next })
  })
  const text = document.body.innerText
  const idx = text.indexOf('PRICE')
  const chunk = idx >= 0 ? text.slice(idx, idx + 800) : text.slice(0, 800)
  return { entries: entries.slice(0, 40), chunk }
})

console.log(JSON.stringify(data, null, 2))
await browser.close()