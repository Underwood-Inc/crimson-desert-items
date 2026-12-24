/**
 * Estimate live service worker install cost from published sw.js (no browser).
 */
const swUrl = process.argv[2] ?? 'https://underwood-inc.github.io/crimson-desert-items/sw.js'
const res = await fetch(swUrl)
const text = await res.text()
const match = text.match(/PRECACHE\s*=\s*(\[[\s\S]*?\])\s*\n/)
if (!match) {
  console.error('Could not parse PRECACHE')
  process.exit(1)
}
const precache = JSON.parse(match[1])

const nojekyll = precache.find((p) => p.includes('nojekyll'))
const icons = precache.filter((p) => p.includes('/icons/') && p.endsWith('.webp'))
const shell = precache.filter((p) => !p.includes('/icons/'))

console.log(
  JSON.stringify(
    {
      swUrl,
      swBytes: text.length,
      precacheTotal: precache.length,
      shellEntries: shell.length,
      iconWebpEntries: icons.length,
      includesNojekyll: Boolean(nojekyll),
      sampleShell: shell.slice(0, 12),
    },
    null,
    2,
  ),
)

if (nojekyll) {
  const nj = await fetch(new URL(nojekyll.replace(/^\.\//, ''), swUrl.replace(/sw\.js$/, '')))
  console.log('\n.nojekyll fetch:', nj.status, nj.statusText)
}