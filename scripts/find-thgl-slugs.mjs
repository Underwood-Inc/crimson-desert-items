import { chromium } from 'playwright'

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
for (const cat of ['materials', 'miscellaneous', 'consumables']) {
  await page.goto(`https://crimsondesert.th.gl/db/${cat}`, { waitUntil: 'networkidle', timeout: 120000 })
  await page.waitForTimeout(1500)
  const links = await page.locator(`a[href*="/db/${cat}/"]`).evaluateAll((els) =>
    els.map((a) => ({ href: a.getAttribute('href'), text: a.textContent?.trim() })),
  )
  const targets = links.filter((l) =>
    /iron ore|abyss cell|honey|amaranth/i.test(l.text ?? '') || /iron|abyss|honey|amaranth/i.test(l.href ?? ''),
  )
  console.log(cat, JSON.stringify(targets.slice(0, 20), null, 2))
}
await browser.close()