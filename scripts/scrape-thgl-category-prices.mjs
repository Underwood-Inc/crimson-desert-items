/**
 * Scrape every materials + consumables item page (full category coverage).
 * Appends to thgl-prices.jsonl; skips hrefs already present.
 */
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'

const INDEX_PATH = new URL('../data/scraped/thgl-item-index.json', import.meta.url).pathname
const TARGET_PATH = new URL('../data/scraped/scrape-target-names.json', import.meta.url).pathname

const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8'))
const targets = new Set(JSON.parse(readFileSync(TARGET_PATH, 'utf8')))
for (const entry of index) {
  if (entry.category === 'materials' || entry.category === 'consumables') {
    targets.add(entry.name)
  }
}
import { writeFileSync } from 'node:fs'
writeFileSync(TARGET_PATH, JSON.stringify([...targets].sort(), null, 2))
console.error(`Expanded targets to ${targets.size}`)

const child = spawn(process.execPath, ['scripts/scrape-thgl-prices.mjs'], {
  stdio: 'inherit',
  cwd: new URL('..', import.meta.url).pathname,
  env: process.env,
})
child.on('exit', (code) => process.exit(code ?? 0))