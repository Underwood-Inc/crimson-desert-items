import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const template = readFileSync(join(root, 'src/plugs/browser/service-worker.js'), 'utf8')

function walk(directory) {
  const entries = []
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) entries.push(...walk(path))
    else entries.push(path)
  }
  return entries
}

const files = walk(dist)
  .map((path) => relative(dist, path).split('\\').join('/'))
  .filter((path) => path !== 'sw.js')
  .sort()

const precache = ['./', './index.html', ...files.map((path) => `./${path}`)]
const unique = [...new Set(precache)]
const version = createHash('sha256').update(unique.join('\n')).digest('hex').slice(0, 12)
const source = template
  .replace('__CACHE_VERSION__', version)
  .replace('__PRECACHE__', JSON.stringify(unique))

writeFileSync(join(dist, 'sw.js'), source)
console.log(`wrote dist/sw.js with ${unique.length} precache entries`)
