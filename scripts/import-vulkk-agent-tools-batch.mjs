/**
 * Import the N most recently modified agent-tools/*.txt artifacts.
 * Usage: node scripts/import-vulkk-agent-tools-batch.mjs [count]
 */
import { readdirSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const count = Number(process.argv[2] ?? 20)
const toolsDir =
  process.env.CURSOR_AGENT_TOOLS_DIR ??
  fileURLToPath(new URL('../../.cursor/projects/workspace/agent-tools/', import.meta.url))

const files = readdirSync(toolsDir)
  .filter((f) => f.endsWith('.txt'))
  .map((f) => {
    const p = `${toolsDir}/${f}`
    return { p, mtime: statSync(p).mtimeMs }
  })
  .sort((a, b) => b.mtime - a.mtime)
  .slice(0, count)
  .map((x) => x.p)

if (!files.length) {
  console.error('no artifact files')
  process.exit(0)
}

const script = fileURLToPath(new URL('./import-vulkk-fetch-artifacts.mjs', import.meta.url))
execFileSync('node', [script, ...files], { stdio: 'inherit' })