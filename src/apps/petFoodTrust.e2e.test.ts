/** @vitest-environment node */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const artifactsDir = '/opt/cursor/artifacts'
const BEAVER_ID = 'pet-beaver'

let previewProc: ChildProcess | undefined
let baseUrl = ''

async function pickFreePort(): Promise<number> {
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

async function waitForHttp(url: string, timeoutMs = 120_000) {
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

beforeAll(async () => {
  mkdirSync(artifactsDir, { recursive: true })
  if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
    const build = spawnSync('pnpm', ['build'], { cwd: repoRoot, stdio: 'inherit' })
    if (build.status !== 0) throw new Error('pnpm build failed before pet food e2e')
  }
  const previewPort = await pickFreePort()
  baseUrl = `http://127.0.0.1:${previewPort}/`
  previewProc = spawn(
    'pnpm',
    [
      'exec',
      'vite',
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(previewPort),
      '--strictPort',
      '--bypass-lock',
    ],
    { cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  await waitForHttp(baseUrl)
}, 240_000)

afterAll(async () => {
  previewProc?.kill('SIGTERM')
})

describe('pet food trust points copy', () => {
  test('beaver shows resolved branch names (desktop and mobile)', async () => {
    const browser = await chromium.launch()
    const viewports = [
      { name: 'desktop', width: 1280, height: 800 },
      { name: 'mobile', width: 393, height: 852 },
    ] as const
    try {
      for (const viewport of viewports) {
        const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } })
        await page.goto(`${baseUrl}#item=${encodeURIComponent(BEAVER_ID)}`, {
          waitUntil: 'domcontentloaded',
          timeout: 120_000,
        })
        await page.waitForFunction(
          () => !document.body.innerText.includes('Opening SQLite database'),
          undefined,
          { timeout: 240_000 },
        )
        await page.getByRole('button', { name: 'Back to catalog' }).waitFor({ timeout: 120_000 })
        const body = await page.locator('body').innerText()
        expect(body).toContain('Rough Tree Branch')
        expect(body).toContain('Rough and Sturdy Tree Branch')
        expect(body).not.toMatch(/Item #\d+/)
        await page.screenshot({
          path: path.join(artifactsDir, `pet-beaver-food-trust-${viewport.name}.png`),
          fullPage: true,
        })
        await page.close()
      }
    } finally {
      await browser.close()
    }
  }, 300_000)
})