import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  buildPrecacheUrls,
  computePrecacheContentVersion,
  listRuntimeIconWebpPaths,
} from './lib/serviceWorkerPrecache.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const templatePath = join(root, 'src/plugs/browser/service-worker.js')
const template = readFileSync(templatePath, 'utf8')

function walk(directory) {
  const entries = []
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) entries.push(...walk(path))
    else entries.push(path)
  }
  return entries
}

const relativeFiles = walk(dist)
  .map((path) => relative(dist, path).split('\\').join('/'))
  .sort()

const unique = buildPrecacheUrls(relativeFiles)
const runtimeIconWebps = listRuntimeIconWebpPaths(relativeFiles)
const version = computePrecacheContentVersion(dist, unique, [readFileSync(templatePath)], runtimeIconWebps)
const source = template
  .replace('__CACHE_VERSION__', version)
  .replace('__PRECACHE__', JSON.stringify(unique))

writeFileSync(join(dist, 'sw.js'), source)
console.log(`wrote dist/sw.js (${version}) with ${unique.length} precache entries`)