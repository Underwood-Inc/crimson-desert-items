import {
  SQLITE_DATABASE_CONTENT_SHA256,
  SQLITE_DATABASE_RELATIVE_PATH,
} from '../../generated/sqliteDatabaseAsset.ts'

export { SQLITE_DATABASE_CONTENT_SHA256, SQLITE_DATABASE_RELATIVE_PATH }

/** Tables that must exist for the current app bundle (guards stale cached databases). */
export const REQUIRED_SQLITE_TABLES = [
  'meta',
  'items',
  'item_usable_by',
  'item_usable_on',
] as const

export function sqliteDatabaseVersionQuery(): string {
  return `v=${SQLITE_DATABASE_CONTENT_SHA256}`
}

export function sqliteDatabaseRelativeFetchPath(): string {
  return `${SQLITE_DATABASE_RELATIVE_PATH}?${sqliteDatabaseVersionQuery()}`
}