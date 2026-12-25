/**
 * Split app.css into colocated *.module.scss using TSX class ownership.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const appCssPath = path.join(repoRoot, 'src/styles/app.css')

const CLASS_RE = /\.([a-zA-Z][a-zA-Z0-9_-]*)/g
const LITERAL_CLASS_RE =
  /className\s*=\s*(?:"([^"]+)"|'([^']+)'|`([^`$]+)`)|(?:scrollClassName|tipClassName)\s*=\s*(?:"([^"]+)"|'([^']+)'|`([^`$]+)`)/g

const FALLBACK_MODULE = 'src/views/App.module.scss'

const SCSS_HEADER = (rel) => {
  const depth = rel.split('/').length - 1
  const up = '../'.repeat(depth) + 'styles/tokens'
  return `@use '${up}' as tokens;\n\n`
}

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(full, out)
    else if (ent.name.endsWith('.tsx')) out.push(full)
  }
  return out
}

function modulePathForTsx(tsxPath) {
  const rel = path.relative(repoRoot, tsxPath)
  return rel.replace(/\.tsx$/, '.module.scss')
}

/** class -> owning module scss (relative path from repo root) */
const classOwner = new Map()

function extractClassesFromTsx(content) {
  const classes = new Set()
  let m
  LITERAL_CLASS_RE.lastIndex = 0
  while ((m = LITERAL_CLASS_RE.exec(content))) {
    const raw = m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6]
    if (!raw) continue
    for (const token of raw.split(/\s+/)) {
      if (!token || token.includes('${')) continue
      classes.add(token)
    }
  }
  // object field className: 'item-row'
  const objRe = /className:\s*['"`]([^'"`]+)['"`]/g
  while ((m = objRe.exec(content))) {
    for (const token of m[1].split(/\s+/)) {
      if (token && !token.includes('${')) classes.add(token)
    }
  }
  // template partials with static prefix/suffix
  const templRe = /className=\{`([^`]*)\$\{/g
  while ((m = templRe.exec(content))) {
    for (const token of m[1].split(/\s+/)) {
      if (token) classes.add(token)
    }
  }
  const templEndRe = /\$\{[^}]+\}([^`]*?)`/g
  while ((m = templEndRe.exec(content))) {
    for (const token of m[1].split(/\s+/)) {
      if (token) classes.add(token)
    }
  }
  return classes
}

const tsxFiles = [
  ...walk(path.join(repoRoot, 'src/views')),
  path.join(repoRoot, 'src/molecules/catalog/richTooltipSections.tsx'),
].filter((p) => fs.existsSync(p))

for (const tsx of tsxFiles) {
  const content = fs.readFileSync(tsx, 'utf8')
  const mod = modulePathForTsx(tsx)
  for (const c of extractClassesFromTsx(content)) {
    if (!classOwner.has(c)) classOwner.set(c, mod)
  }
}

// Utility / global classes
registerGlobal('sr-only', 'src/styles/utilities.scss')
registerGlobal('visually-hidden', 'src/styles/utilities.scss')

function registerGlobal(c, mod) {
  classOwner.set(c, mod)
}

// Rarity and compare tone classes (dynamic) -> App / CompareTable modules
const dynamicClasses = [
  'rarity-common',
  'rarity-uncommon',
  'rarity-rare',
  'rarity-epic',
  'rarity-legendary',
  'rarity-none',
  'compare-better',
  'compare-worse',
  'compare-up',
  'compare-down',
  'compare-same',
  'compare-neutral',
  'compare-mixed',
  'compare-missing',
  'is-up',
  'is-down',
  'is-same',
  'is-mixed',
  'is-plain',
  'is-loaded',
  'is-loading',
  'is-column-resizing',
  'is-dragging-tooltip',
  'is-tooltip-active',
  'compare-metric-cell',
  'compare-metric-grid',
  'compare-metric-head',
  'compare-metric-label',
  'compare-metric-row',
]
for (const c of dynamicClasses) {
  if (!classOwner.has(c)) {
    if (c.startsWith('compare-') || c.startsWith('is-up') || c.startsWith('is-down'))
      classOwner.set(c, 'src/views/components/CompareTable.module.scss')
    else if (c.startsWith('rarity-')) classOwner.set(c, 'src/views/App.module.scss')
    else if (c.startsWith('is-')) {
      // keep unassigned for rule routing
    }
  }
}

// Extra CSS-only hooks assigned explicitly
const explicit = {
  'src/views/App.module.scss': [
    'toolbar',
    'toolbar-compact',
    'filter-grid',
    'field',
    'toggle',
    'sort-row',
    'compact-menu',
    'stats-block',
    'compare-shell',
    'craft-layout',
    'is-pane-list',
    'is-pane-detail',
  ],
  'src/views/components/FilterPanel.module.scss': [],
  'src/views/containers/CatalogFilters.module.scss': [],
  'src/views/components/SummaryPanel.module.scss': ['result-summary', 'result-summary-compact', 'result-summary-details', 'result-summary-body'],
  'src/views/components/DrillBar.module.scss': ['drill-bar'],
  'src/views/components/GroupGrid.module.scss': ['list-panel'],
}
for (const [mod, list] of Object.entries(explicit)) {
  for (const c of list) classOwner.set(c, mod)
}

function parseCssRules(css) {
  const rules = []
  let i = 0
  const len = css.length

  function skipWs() {
    while (i < len && /\s/.test(css[i])) i++
  }

  while (i < len) {
    skipWs()
    if (i >= len) break
    if (css[i] === '@') {
      const atStart = i
      while (i < len && css[i] !== '{') i++
      if (i >= len) break
      const prelude = css.slice(atStart, i).trim()
      i++
      const innerStart = i
      let depth = 1
      while (i < len && depth > 0) {
        if (css[i] === '{') depth++
        else if (css[i] === '}') depth--
        i++
      }
      const inner = css.slice(innerStart, i - 1)
      if (prelude.startsWith('@media')) {
        rules.push(...parseCssRules(inner).map((r) => ({ ...r, media: prelude })))
      }
      continue
    }
    const selStart = i
    while (i < len && css[i] !== '{') i++
    if (i >= len) break
    const selector = css.slice(selStart, i).trim()
    i++
    const bodyStart = i
    let depth = 1
    while (i < len && depth > 0) {
      if (css[i] === '{') depth++
      else if (css[i] === '}') depth--
      if (depth > 0) i++
    }
    const body = css.slice(bodyStart, i - 1)
    i++
    if (selector && !selector.startsWith('@')) {
      rules.push({ selector, body })
    }
  }
  return rules
}

function classesInSelector(selector) {
  const classes = []
  let m
  CLASS_RE.lastIndex = 0
  while ((m = CLASS_RE.exec(selector))) classes.push(m[1])
  return classes
}

function ownerForRule(rule) {
  const classes = classesInSelector(rule.selector)
  const counts = new Map()
  for (const c of classes) {
    const owner = classOwner.get(c)
    if (owner) counts.set(owner, (counts.get(owner) ?? 0) + 1)
  }
  if (counts.size === 0) return FALLBACK_MODULE
  let best = FALLBACK_MODULE
  let bestScore = -1
  for (const [owner, score] of counts) {
    if (score > bestScore) {
      bestScore = score
      best = owner
    }
  }
  return best
}

const appCss = fs.readFileSync(appCssPath, 'utf8')
const rules = parseCssRules(appCss)

const moduleRules = new Map()

function addRule(modPath, rule) {
  if (!moduleRules.has(modPath)) moduleRules.set(modPath, [])
  moduleRules.get(modPath).push(rule)
}

for (const rule of rules) {
  const owner = ownerForRule(rule)
  addRule(owner, rule)
}

// Don't write global utilities as scss module
moduleRules.delete('src/styles/utilities.scss')

for (const [modPath, modRuleList] of moduleRules) {
  if (modRuleList.length === 0) continue
  const rel = path.dirname(modPath)
  const grouped = new Map()
  for (const rule of modRuleList) {
    const key = rule.media ?? ''
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key).push(rule)
  }
  let output = SCSS_HEADER(modPath)
  for (const [media, mediaRules] of grouped) {
    const block = mediaRules
      .map((r) => `${r.selector} {\n${r.body.trim()}\n}`)
      .join('\n\n')
    output += media ? `${media} {\n${block}\n}\n\n` : `${block}\n\n`
  }
  const fullPath = path.join(repoRoot, modPath)
  fs.mkdirSync(path.dirname(fullPath), { recursive: true })
  fs.writeFileSync(fullPath, output.trim() + '\n')
}

const summary = [...moduleRules.entries()]
  .filter(([, rs]) => rs.length > 0)
  .sort((a, b) => b[1].length - a[1].length)
  .map(([p, rs]) => `${rs.length}\t${p}`)

fs.writeFileSync(path.join(repoRoot, 'scripts/migrate-scss-summary.txt'), summary.join('\n') + '\n')
console.log('Modules written:', summary.length)
console.log(summary.slice(0, 15).join('\n'))