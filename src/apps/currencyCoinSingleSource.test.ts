import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const srcRoot = path.join(repoRoot, 'src')
const canonicalFile = path.join(srcRoot, 'views/components/Price.tsx')

const COIN_MARKERS = ['coin_silver.svg', 'coin_bronze.svg'] as const

function walkTsFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) out.push(...walkTsFiles(full))
    else if (/\.(tsx?|scss)$/.test(entry) && !/\.test\.(tsx?)$/.test(entry)) out.push(full)
  }
  return out
}

function filesReferencingCoinIcons(): string[] {
  return walkTsFiles(srcRoot).filter((file) => {
    const text = readFileSync(file, 'utf8')
    return COIN_MARKERS.some((marker) => text.includes(marker))
  })
}

describe('currency coin icon single source', () => {
  test('only Price.tsx references bundled coin SVG paths under src/', () => {
    const hits = filesReferencingCoinIcons()
    expect(hits).toEqual([canonicalFile])
  })
})