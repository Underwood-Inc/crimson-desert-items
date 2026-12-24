import { readFileSync, writeFileSync } from 'node:fs'

const files = [
  'sectionViewSoldBy.test.ts',
  'sectionViewSoldByB.test.ts',
  'sectionViewPresentation.test.ts',
  'sectionViewPresentationB.test.ts',
]

const utilImport = `import { describe, expect, test } from 'vitest'
import {
  catalog,
  detail,
  section,
  priceContextFor,
  soldByPresented,
  tokenVisible,
  tokenVisibleInPresentation,
  shownText,
} from './sectionViewTestHarness.ts'
`

for (const file of files) {
  const path = new URL(`../src/apps/${file}`, import.meta.url).pathname
  const src = readFileSync(path, 'utf8')
  const describeIdx = src.indexOf("describe('section view")
  if (describeIdx < 0) throw new Error(`no describe in ${file}`)
  writeFileSync(path, `${utilImport}\n${src.slice(describeIdx)}`)
  console.log(file, 'lines', readFileSync(path, 'utf8').split('\n').length)
}