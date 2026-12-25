/**
 * Report items whose SQLite `icon` is empty or whose icon file is missing under public/.
 */
import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const db = new DatabaseSync(`${root}/public/data/crimson-desert-items.sqlite`)

const rows = db.prepare(`SELECT id, name, category, icon FROM items ORDER BY id`).all()
let emptyIcon = 0
let missingFile = 0
let ok = 0

for (const row of rows) {
  const icon = row.icon?.trim()
  if (!icon) {
    emptyIcon++
    continue
  }
  const rel = icon.startsWith('icons/') ? icon : `icons/${icon}`
  if (!existsSync(`${root}/public/${rel}`)) {
    missingFile++
    continue
  }
  ok++
}

console.log(
  JSON.stringify(
    {
      total: rows.length,
      emptyIcon,
      missingFile,
      ok,
    },
    null,
    2,
  ),
)