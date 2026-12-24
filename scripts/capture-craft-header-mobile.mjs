import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const outDir = '/opt/cursor/artifacts'
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4175/'

await mkdir(outDir, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()
for (const width of [390, 360]) {
  await page.setViewportSize({ width, height: 844 })
  await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: 'Crafting helper' }).click()
  await page.waitForTimeout(1000)
  const head = page.locator('.craft-list-head')
  await head.screenshot({ path: `${outDir}/craft-list-head-${width}.png` })
  console.log('wrote', width, await head.innerText())
}
await browser.close()