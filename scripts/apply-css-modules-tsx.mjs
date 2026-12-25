/**
 * Rewrite TSX files to import colocated *.module.scss and use cls().
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(full, out)
    else if (ent.name.endsWith('.tsx')) out.push(full)
  }
  return out
}

function clsImportPath(tsxPath) {
  const dir = path.dirname(tsxPath)
  const viewsRoot = path.join(repoRoot, 'src/views')
  if (dir.startsWith(viewsRoot)) {
    const rel = path.relative(dir, viewsRoot)
    const ups = rel ? rel.split(path.sep).map(() => '..').join('/') : '.'
    return `${ups === '.' ? './' : `${ups}/`}cls.ts`
  }
  return '../../views/cls.ts'
}

function styleImportName(tsxPath) {
  return './' + path.basename(tsxPath).replace(/\.tsx$/, '.module.scss')
}

function transformSource(src, tsxPath) {
  const scssPath = tsxPath.replace(/\.tsx$/, '.module.scss')
  const relScss = path.relative(repoRoot, scssPath)
  if (!fs.existsSync(scssPath)) return { changed: false, src }

  let out = src
  const hasStylesImport = /from\s+['"].*\.module\.scss['"]/.test(out)
  const hasClsImport = /from\s+['"].*cls\.ts['"]/.test(out)

  const clsPath = clsImportPath(tsxPath)
  const stylePath = styleImportName(tsxPath)

  if (!hasStylesImport) {
    const importLine = `import styles from '${stylePath}'\n`
    const m = out.match(/^import .+\n/m)
    if (m) {
      const idx = out.indexOf(m[0]) + m[0].length
      out = out.slice(0, idx) + importLine + out.slice(idx)
    } else {
      out = importLine + out
    }
  }
  if (!hasClsImport) {
    const importLine = `import { cls, clsAllowGlobal } from '${clsPath}'\n`
    const m = out.match(/^import .+\n/m)
    if (m) {
      const idx = out.indexOf(m[0]) + m[0].length
      out = out.slice(0, idx) + importLine + out.slice(idx)
    } else {
      out = importLine + out
    }
  }

  // className="a b"
  out = out.replace(/className="([^"]+)"/g, (_, tokens) => `className={cls(styles, '${tokens.replace(/'/g, "\\'")}')}`)
  out = out.replace(/className='([^']+)'/g, (_, tokens) => `className={cls(styles, '${tokens}')}`)

  // scrollClassName / tipClassName string literals
  out = out.replace(/(scrollClassName|tipClassName)="([^"]+)"/g, (_, prop, tokens) => {
    return `${prop}={cls(styles, '${tokens}')}`
  })

  // Simple template without expressions: `foo bar`
  out = out.replace(/className={`([^$`]+)`}/g, (_, tokens) => `className={cls(styles, '${tokens.trim()}')}`)

  // Ternary: className={cond ? 'a b' : 'c'} or 'c d'}
  out = out.replace(
    /className=\{([^}?]+)\?\s*'([^']+)'\s*:\s*'([^']+)'\}/g,
    (_, cond, a, b) => `className={cls(styles, ${cond.trim()} ? '${a}' : '${b}')}`,
  )
  out = out.replace(
    /className=\{([^}?]+)\?\s*"([^"]+)"\s*:\s*"([^"]+)"\}/g,
    (_, cond, a, b) => `className={cls(styles, ${cond.trim()} ? '${a}' : '${b}')}`,
  )

  // Array join pattern left as-is (manual fixes)
  return { changed: out !== src, src: out }
}

const files = [
  ...walk(path.join(repoRoot, 'src/views')),
  path.join(repoRoot, 'src/molecules/catalog/richTooltipSections.tsx'),
]

let changed = 0
for (const file of files) {
  if (!fs.existsSync(file)) continue
  const src = fs.readFileSync(file, 'utf8')
  const result = transformSource(src, file)
  if (result.changed) {
    fs.writeFileSync(file, result.src)
    changed++
  }
}
console.log('TSX files updated:', changed)