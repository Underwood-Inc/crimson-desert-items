import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const artifacts = '/opt/cursor/artifacts'
const SEARCH_DEBOUNCE_MS = 180
const baseUrl = process.env.APP_URL ?? 'http://127.0.0.1:4173/'
const managedPreview = !process.env.APP_URL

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

async function assertRapidTyping(page, selector, text) {
  await page.click(selector)
  const before = Date.now()
  await page.keyboard.type(text, { delay: 25 })
  const elapsed = Date.now() - before
  const value = await page.inputValue(selector)
  if (value !== text) {
    throw new Error(`Rapid typing dropped characters: expected "${text}", got "${value}"`)
  }
  // Typing should not block on heavy work longer than typing itself + small slack.
  if (elapsed > text.length * 25 + 800) {
    throw new Error(`Typing felt blocked (${elapsed}ms for "${text}")`)
  }
  await page.waitForTimeout(SEARCH_DEBOUNCE_MS + 80)
}

const errors = []
let preview = null
if (managedPreview) {
  preview = spawn('pnpm', ['preview', '--host', '127.0.0.1', '--port', '4173', '--bypass-lock'], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  })
  preview.on('error', (error) => errors.push(error))
}

try {
  await waitForServer(baseUrl)
  const browser = await chromium.launch()
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  desktop.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(new Error(`console: ${msg.text()}`))
  })
  desktop.on('pageerror', (error) => errors.push(error))

  await desktop.goto(baseUrl, { waitUntil: 'networkidle' })
  await desktop.waitForSelector('#catalog-search', { timeout: 30_000 })

  await assertRapidTyping(desktop, '#catalog-search', 'magic scythe')
  await desktop.getByText('Magic Scythe', { exact: true }).first().waitFor({ timeout: 20_000 })

  await desktop.locator('.search-field .search-clear').click()
  await assertRapidTyping(desktop, '#catalog-search', 'sword')
  await desktop
    .locator('.list-scroll [role="listitem"]')
    .filter({ hasText: /sword/i })
    .first()
    .waitFor({ timeout: 20_000, state: 'visible' })

  await desktop.screenshot({ path: `${artifacts}/search-fixed-desktop.png`, fullPage: true })
  await desktop.close()

  const mobile = await browser.newPage({ viewport: { width: 393, height: 852 } })
  mobile.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(new Error(`mobile console: ${msg.text()}`))
  })
  mobile.on('pageerror', (error) => errors.push(error))
  await mobile.goto(baseUrl, { waitUntil: 'networkidle' })
  await mobile.getByRole('button', { name: /search & filters/i }).click()
  await mobile.waitForSelector('#catalog-search')
  await assertRapidTyping(mobile, '#catalog-search', 'shield')
  await mobile
    .locator('.list-scroll [role="listitem"]')
    .filter({ hasText: /shield/i })
    .first()
    .waitFor({ timeout: 20_000, state: 'visible' })
  await mobile.screenshot({ path: `${artifacts}/search-fixed-mobile.png`, fullPage: true })

  await mobile.goto(baseUrl, { waitUntil: 'networkidle' })
  await mobile.getByRole('button', { name: /^crafting helper$/i }).click()
  const craftSearchOpen = mobile.getByRole('button', { name: /search recipes/i })
  if (await craftSearchOpen.count()) {
    await craftSearchOpen.click()
  }
  await mobile.waitForSelector('#crafting-search', { state: 'visible', timeout: 30_000 })
  await assertRapidTyping(mobile, '#crafting-search', 'iron')
  await mobile.waitForFunction(
    () =>
      [...document.querySelectorAll('.craft-row, [role="listitem"]')].some((row) =>
        row.textContent?.toLowerCase().includes('iron'),
      ),
    undefined,
    { timeout: 15_000 },
  )

  await browser.close()

  if (errors.length > 0) {
    console.error(errors)
    process.exitCode = 1
  } else {
    const serverNote = managedPreview ? 'preview on :4173' : baseUrl
    console.log(`Search verification passed (${serverNote}).`)
  }
} finally {
  preview?.kill('SIGTERM')
}