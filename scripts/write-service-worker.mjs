import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SQLITE_DATABASE_RELATIVE_PATH,
  computeSqliteContentSha256,
  sqliteDatabasePrecacheUrl,
  sqliteDatabaseRelativeFetchPath,
} from './lib/sqliteDatabaseAsset.mjs'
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

const sqlitePath = join(dist, SQLITE_DATABASE_RELATIVE_PATH)
const sqliteSha256 = computeSqliteContentSha256(sqlitePath)
const sqliteFetchPath = sqliteDatabaseRelativeFetchPath(sqliteSha256)
const sqlitePrecacheUrl = sqliteDatabasePrecacheUrl(sqliteSha256)

const relativeFiles = walk(dist)
  .map((path) => relative(dist, path).split('\\').join('/'))
  .sort()

const unique = buildPrecacheUrls(relativeFiles)
  .filter((url) => url !== `./${SQLITE_DATABASE_RELATIVE_PATH}`)
  .concat(sqlitePrecacheUrl)
const runtimeIconWebps = listRuntimeIconWebpPaths(relativeFiles)
const version = computePrecacheContentVersion(dist, unique, [readFileSync(templatePath)], runtimeIconWebps)
const source = template
  .replace('__CACHE_VERSION__', version)
  .replace('__PRECACHE__', JSON.stringify(unique))
  .replace('__SQLITE_FETCH_PATH__', `./${sqliteFetchPath}`)

writeFileSync(join(dist, 'sw.js'), source)
console.log(`wrote dist/sw.js (${version}) with ${unique.length} precache entries`)
console.log(`sqlite precache ${sqlitePrecacheUrl}`)