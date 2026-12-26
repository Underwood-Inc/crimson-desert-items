import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const artifactsDir = '/opt/cursor/artifacts'

async function pickFreePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new Error('Could not resolve preview port'))
        return
      }
      const port = address.port
      server.close((error) => (error ? reject(error) : resolve(port)))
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

async function waitForCatalogShell(page) {
  await page.getByRole('heading', { name: 'Crimson Desert Items' }).waitFor({ timeout: 120_000 })
  await page.waitForFunction(
    () => !document.body.innerText.includes('Opening SQLite database'),
    undefined,
    { timeout: 240_000 },
  )
  await page.getByRole('button', { name: 'Crafting helper', exact: true }).waitFor({ timeout: 120_000 })
}

mkdirSync(artifactsDir, { recursive: true })

if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
  const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
  if (build.status !== 0) process.exit(build.status ?? 1)
}

const previewPort = await pickFreePort()
const baseUrl = `http://127.0.0.1:${previewPort}/`
const previewProc = spawn(
  'pnpm',
  ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort', '--bypass-lock'],
  { cwd: repoRoot, stdio: 'inherit' },
)

try {
  await waitForHttp(baseUrl)
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({ serviceWorkers: 'block' })

  const desktop = await context.newPage()
  await desktop.setViewportSize({ width: 1280, height: 800 })
  await desktop.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await waitForCatalogShell(desktop)
  await desktop.locator('[class*="group-card"]').first().waitFor({ timeout: 120_000 })
  await desktop.screenshot({
    path: path.join(artifactsDir, 'shell-content-gap-desktop-1280-category-cards.png'),
    fullPage: false,
  })

  await desktop.locator('[class*="group-card"]').first().click()
  await desktop.locator('[class*="list-panel"]').first().waitFor({ timeout: 60_000 })
  await desktop.screenshot({
    path: path.join(artifactsDir, 'shell-content-gap-desktop-1280-filtered-table.png'),
    fullPage: false,
  })

  const mobile = await context.newPage()
  await mobile.setViewportSize({ width: 393, height: 852 })
  await mobile.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await waitForCatalogShell(mobile)
  await mobile.locator('[class*="group-card"]').first().waitFor({ timeout: 120_000 })
  await mobile.screenshot({
    path: path.join(artifactsDir, 'shell-content-gap-mobile-393-category-cards.png'),
    fullPage: false,
  })

  await context.close()
  await browser.close()
} finally {
  previewProc.kill('SIGTERM')
}