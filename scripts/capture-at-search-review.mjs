import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const artifacts = '/opt/cursor/artifacts'
const SEARCH_DEBOUNCE_MS = 200
const previewPort = process.env.PREVIEW_PORT ?? '43173'
const baseUrl = process.env.APP_URL ?? `http://127.0.0.1:${previewPort}/`

let preview = null
if (!process.env.APP_URL) {
  preview = spawn(
    'pnpm',
    ['preview', '--host', '127.0.0.1', '--port', previewPort, '--strictPort', '--bypass-lock'],
    {
      cwd: root,
      stdio: 'inherit',
      shell: true,
    },
  )
}

async function waitForServer(url, timeoutMs = 90_000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // retry
    }
    await delay(500)
  }
  throw new Error(`Server did not become ready at ${url}`)
}

async function typeSearch(page, text) {
  await page.click('#catalog-search')
  await page.fill('#catalog-search', '')
  await page.type('#catalog-search', text, { delay: 20 })
  await delay(SEARCH_DEBOUNCE_MS + 100)
}

try {
  await waitForServer(baseUrl)
  const browser = await chromium.launch()
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await desktop.goto(baseUrl, { waitUntil: 'networkidle' })
  await desktop.waitForSelector('#catalog-search', { timeout: 30_000 })

  await desktop.click('#catalog-search')
  await desktop.keyboard.type('@fi', { delay: 40 })
  await delay(200)
  await desktop.screenshot({ path: `${artifacts}/at-autocomplete-desktop-1280.png` })

  await typeSearch(desktop, '@fish')
  await desktop.locator('.list-scroll [role="listitem"]').first().waitFor({ timeout: 20_000 })
  await desktop.screenshot({ path: `${artifacts}/at-fish-results-desktop-1280.png` })

  await typeSearch(desktop, '@materials')
  await desktop.locator('.list-scroll [role="listitem"]').first().waitFor({ timeout: 20_000 })
  await desktop.screenshot({ path: `${artifacts}/at-materials-results-desktop-1280.png` })

  const mobile = await browser.newPage({ viewport: { width: 393, height: 852 } })
  await mobile.goto(baseUrl, { waitUntil: 'networkidle' })
  await mobile.getByRole('button', { name: /Search & filters/i }).click()
  await mobile.waitForSelector('#catalog-search', { timeout: 15_000 })
  await mobile.click('#catalog-search')
  await mobile.keyboard.type('@fi', { delay: 40 })
  await delay(200)
  await mobile.screenshot({ path: `${artifacts}/at-autocomplete-mobile-393.png` })

  await typeSearch(mobile, '@fish')
  await mobile.locator('.list-scroll [role="listitem"]').first().waitFor({ timeout: 20_000 })
  await mobile.screenshot({ path: `${artifacts}/at-fish-results-mobile-393.png` })

  await browser.close()
} finally {
  if (preview) preview.kill('SIGTERM')
}