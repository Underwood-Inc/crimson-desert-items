import { chromium } from 'playwright'
import { mkdir, stat } from 'node:fs/promises'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'

const outDir = '/opt/cursor/artifacts'
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'

const itemIds = [
  'beacon-of-knowledge',
  'arrow',
  'grey-wolf-leather-armor',
  'ynitium-leather-armor',
  'packaged-arms',
  'a-regulars-letter',
  'azurite',
]

const catalog = new SqliteItemCatalog(
  openNodeSqlite('./public/data/crimson-desert-items.sqlite'),
)

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ serviceWorkers: 'block' })
const page = await context.newPage({ viewport: { width: 1400, height: 1000 } })

async function ready() {
  await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 180000 })
  await page.getByRole('button', { name: 'Crafting helper' }).waitFor({ timeout: 180000 })
  await page.locator('.search-input').first().waitFor({ timeout: 180000 })
}

function categoryAtToken(category) {
  const slug = category.trim().toLowerCase().replace(/\s+/g, '-')
  return `@${slug}`
}

async function drillCategoryGroup(category) {
  const label = category.trim().replace(/\b\w/g, (char) => char.toUpperCase())
  const card = page.locator('.group-card').filter({ hasText: new RegExp(`\\b${label}\\b`) })
  if ((await card.count()) > 0) {
    await card.first().click()
    await page.waitForTimeout(900)
  }
}

function rowButtonForExactName(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return page.locator('.item-name', { hasText: new RegExp(`^${escaped}$`) }).first().locator(
    'xpath=ancestor::button[@data-detail-trigger][1]',
  )
}

async function clickGroupPath(indices) {
  for (const index of indices) {
    await page.locator('.group-card').nth(index).click()
    await page.waitForTimeout(700)
  }
}

async function findItemGroupPath(name, searchQuery, prefix = []) {
  await ready()
  await page.locator('.search-input').first().fill(searchQuery)
  await page.waitForTimeout(2200)
  await clickGroupPath(prefix)
  if ((await rowButtonForExactName(name).count()) > 0) return prefix
  const cards = page.locator('.group-card')
  const count = await cards.count()
  for (let index = 0; index < count; index += 1) {
    const path = await findItemGroupPath(name, searchQuery, [...prefix, index])
    if (path) return path
  }
  return null
}

async function findItemRow(name, searchQuery) {
  const path = await findItemGroupPath(name, searchQuery)
  if (!path) return null
  const button = rowButtonForExactName(name)
  await button.scrollIntoViewIfNeeded()
  return button
}

async function openItemByName(name, item) {
  const category = item.category
  const sub = item.subcategory?.trim()
  const queries = [
    `${categoryAtToken(category)} "${name}"`,
    sub ? `${categoryAtToken(sub)} "${name}"` : null,
    `"${name}"`,
    `${categoryAtToken(category)} ${name.split(' ').pop()}`,
    sub ? `${categoryAtToken(sub)} ${name}` : null,
    name,
  ].filter(Boolean)
  await page.keyboard.press('Escape')
  let row = null
  let usedQuery = ''
  for (const query of queries) {
    row = await findItemRow(name, query)
    if (row) {
      usedQuery = query
      break
    }
  }
  if (!row) throw new Error(`Could not find table row for ${name} (tried ${queries.join(', ')})`)
  console.log('opened', name, 'via', usedQuery)
  await row.click()
  await page.waitForTimeout(1200)
  const tip = page.getByRole('tooltip').filter({ hasText: name })
  await tip.first().waitFor({ timeout: 60000 })
  const soldBy = tip.getByText(/sold by/i)
  if ((await soldBy.count()) > 0) {
    await soldBy.first().scrollIntoViewIfNeeded()
  } else {
    await tip.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await page.waitForTimeout(400)
  }
  await page.waitForTimeout(500)
}

for (const id of itemIds) {
  const item = catalog.getItemDetail(id)
  if (!item) throw new Error(`missing item ${id}`)
  const name = item.name
  await openItemByName(name, item)
  const path = `${outDir}/built-${id}.png`
  await page.getByRole('tooltip').first().screenshot({ path })
  const size = (await stat(path)).size
  const tipText = await page.getByRole('tooltip').first().innerText()
  if (!tipText.includes(name) || /failed to fetch/i.test(tipText)) {
    throw new Error(`Tooltip for ${id} invalid: ${tipText.slice(0, 120)}`)
  }
  if (!/sold by/i.test(tipText)) {
    const afterScroll = await page.getByRole('tooltip').first().innerText()
    if (!/sold by/i.test(afterScroll)) {
      throw new Error(`Sold By section not visible for ${id}`)
    }
  }
  if (size < 20_000) {
    throw new Error(`Screenshot too small for ${id} (${size} bytes)`)
  }
  console.log('screenshot', id, name, size, 'bytes')
}

await context.close()
await browser.close()