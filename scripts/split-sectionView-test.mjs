import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'

const soldByPath = new URL('../src/apps/sectionViewSoldBy.test.ts', import.meta.url).pathname
const presPath = new URL('../src/apps/sectionViewPresentation.test.ts', import.meta.url).pathname
const utilPath = new URL('../src/apps/sectionViewTestUtils.ts', import.meta.url).pathname

function extractHarness(path) {
  const src = readFileSync(path, 'utf8')
  const idx = src.indexOf('describe(')
  return { harness: src.slice(0, idx), body: src.slice(idx) }
}

const a = extractHarness(soldByPath)
const harness = a.harness
writeFileSync(
  utilPath,
  `${harness.replace(
    /import \{ describe, expect, test \} from 'vitest'\n/,
    "import { expect } from 'vitest'\n",
  )}export { catalog, detail, section, priceContextFor, tokenVisibleInPresentation, shownText }\n`,
)

const importUtil = `import { describe, expect, test } from 'vitest'\nimport {\n  catalog,\n  detail,\n  section,\n  priceContextFor,\n  tokenVisibleInPresentation,\n  shownText,\n} from './sectionViewTestUtils.ts'\n`
const restImport = harness.replace(/import \{ describe, expect, test \} from 'vitest'\n/, '').trimStart()

function testsFrom(body) {
  const chunks = body.split(/\n  test\(/).slice(1).map((t) => `  test(${t}`)
  return chunks
}

const soldByTests = testsFrom(a.body)
const b = extractHarness(presPath)
const presTests = testsFrom(b.body)

function writeSuite(file, describeName, tests) {
  writeFileSync(file, `${importUtil}${restImport}\n${describeName}\n${tests.join('\n')}})\n`)
}

const mid = Math.ceil(soldByTests.length / 2)
writeSuite(soldByPath, "describe('section view sold by a', () => {", soldByTests.slice(0, mid))
writeFileSync(
  new URL('../src/apps/sectionViewSoldByB.test.ts', import.meta.url).pathname,
  `${importUtil}${restImport}\n\ndescribe('section view sold by b', () => {\n${soldByTests.slice(mid).join('\n')}})\n`,
)

const mid2 = Math.ceil(presTests.length / 2)
writeSuite(presPath, "describe('section view presentation a', () => {", presTests.slice(0, mid2))
writeFileSync(
  new URL('../src/apps/sectionViewPresentationB.test.ts', import.meta.url).pathname,
  `${importUtil}${restImport}\n\ndescribe('section view presentation b', () => {\n${presTests.slice(mid2).join('\n')}})\n`,
)

console.log('utils', readFileSync(utilPath, 'utf8').split('\n').length)
for (const f of ['sectionViewSoldBy.test.ts', 'sectionViewSoldByB.test.ts', 'sectionViewPresentation.test.ts', 'sectionViewPresentationB.test.ts']) {
  const p = new URL(`../src/apps/${f}`, import.meta.url).pathname
  console.log(f, readFileSync(p, 'utf8').split('\n').length)
}