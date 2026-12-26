import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const SQLITE_DATABASE_RELATIVE_PATH = 'data/crimson-desert-items.sqlite'

/** @param {string} sqliteFilePath */
export function computeSqliteContentSha256(sqliteFilePath) {
  return createHash('sha256').update(readFileSync(sqliteFilePath)).digest('hex')
}

/** @param {string} contentSha256 */
export function sqliteDatabaseFetchQuery(contentSha256) {
  return `v=${contentSha256}`
}

/** @param {string} contentSha256 */
export function sqliteDatabaseRelativeFetchPath(contentSha256) {
  return `${SQLITE_DATABASE_RELATIVE_PATH}?${sqliteDatabaseFetchQuery(contentSha256)}`
}

/** Service worker precache URLs use a ./ prefix. @param {string} contentSha256 */
export function sqliteDatabasePrecacheUrl(contentSha256) {
  return `./${sqliteDatabaseRelativeFetchPath(contentSha256)}`
}