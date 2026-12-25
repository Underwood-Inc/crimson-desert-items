import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = '/opt/cursor/artifacts'
const itemId = 'sorcerers-staff'
const itemName = "Sorcerer's Staff"

async function pickFreePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new Error('no port'))
        return
      }
      server.close((error) => (error ? reject(error) : resolve(address.port)))
    })
    server.on('error', reject)
  })
}

async function waitForHttp(url, timeoutMs = 120_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  throw new Error(`Timed out waiting for ${url}`)
}

let baseUrl = process.env.PREVIEW_URL?.trim()
let previewProc

if (!baseUrl) {
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    throw new Error('Run pnpm build first')
  }
  const port = await pickFreePort()
  baseUrl = `http://127.0.0.1:${port}/`
  previewProc = spawn(
    'pnpm',
    ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: repoRoot, stdio: 'ignore' },
  )
  await waitForHttp(baseUrl)
}
if (!baseUrl.endsWith('/')) baseUrl += '/'

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage({ viewport: { width: 1280, height: 800 } })

async function openDetails() {
  await page.goto(`${baseUrl}#item=${itemId}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
  await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 300000 })
  await page.locator('[data-refinement-chart-marker]').first().waitFor({ timeout: 120000 })
}

await openDetails()
await page.screenshot({ path: `${outDir}/details-page-desktop-unwrapped.png`, fullPage: true })

const refinementBlock = page
  .getByRole('heading', { name: /Refinement alternatives/i })
  .locator('xpath=ancestor::section[1]')
if ((await refinementBlock.count()) > 0) {
  await refinementBlock.first().scrollIntoViewIfNeeded()
  await page.getByRole('heading', { name: /^Refinement$/i }).first().scrollIntoViewIfNeeded()
  await page.locator('[data-item-details-body]').screenshot({ path: `${outDir}/details-page-refinement-closeup.png` })
} else {
  const refine = page.getByRole('heading', { name: /^Refinement$/i }).first()
  await refine.scrollIntoViewIfNeeded()
  await refine.locator('xpath=ancestor::section[1]').screenshot({ path: `${outDir}/details-page-refinement-closeup.png` })
}

await page.setViewportSize({ width: 393, height: 852 })
await page.waitForTimeout(300)
await page.screenshot({ path: `${outDir}/details-page-mobile-393.png`, fullPage: true })

await page.setViewportSize({ width: 1280, height: 800 })
await page.getByRole('button', { name: 'Back to catalog' }).click()
await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 180000 })
await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 300000 })
await page.waitForTimeout(2000)
for (let attempt = 0; attempt < 20; attempt += 1) {
  if ((await page.locator('[data-detail-trigger]').count()) > 0) break
  const card = page.locator('[class*="group-card"]').first()
  if ((await card.count()) === 0) break
  await card.click({ force: true })
  await page.waitForTimeout(800)
}
await page.getByRole('textbox', { name: /search/i }).first().fill(`"${itemName}"`)
await page.waitForTimeout(2500)
const row = page.locator('[data-item-row]').first()
await row.locator('button[data-detail-trigger]').hover()
await page.waitForTimeout(900)
await row.getByRole('button', { name: 'Pin floating card' }).click()
await page.waitForTimeout(600)
const pinned = page.locator('[class*="tooltip-layer"]').filter({ has: page.getByRole('button', { name: 'Unpin tooltip' }) }).last()
await pinned.getByRole('heading', { name: /^Refinement$/i }).first().scrollIntoViewIfNeeded()
await page.waitForTimeout(400)
await pinned.screenshot({ path: `${outDir}/floating-tooltip-refinement-desktop.png` })

await browser.close()
previewProc?.kill('SIGTERM')
console.log('saved screenshots to', outDir)