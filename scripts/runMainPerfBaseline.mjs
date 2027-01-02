#!/usr/bin/env node
/**
 * Builds `main` in a git worktree, runs catalogPerfBenchmark on main vs current dist.
 * Usage: node scripts/runMainPerfBaseline.mjs
 */
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const worktree = path.join(repoRoot, '.perf-main-worktree')

function pickPort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close((error) => (error ? reject(error) : resolve(port)))
    })
    server.on('error', reject)
  })
}

function run(cmd, args, cwd, inherit = false) {
  const result = spawnSync(cmd, args, { cwd, stdio: inherit ? 'inherit' : 'pipe', encoding: 'utf8' })
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed: ${result.stderr || result.stdout}`)
  }
  return result.stdout
}

async function previewBenchmark(label, projectRoot) {
  const port = await pickPort()
  const proc = spawn(
    'pnpm',
    ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
    { cwd: projectRoot, stdio: 'pipe' },
  )
  await new Promise((r) => setTimeout(r, 2500))
  try {
    const out = run('node', ['scripts/catalogPerfBenchmark.mjs', `http://127.0.0.1:${port}/`, label], repoRoot)
    return JSON.parse(out)
  } finally {
    proc.kill('SIGTERM')
  }
}

if (!existsSync(worktree)) {
  run('git', ['worktree', 'add', worktree, 'main'], repoRoot, true)
}
const worktreeDb = path.join(worktree, 'public/data/crimson-desert-items.sqlite')
const repoDb = path.join(repoRoot, 'public/data/crimson-desert-items.sqlite')
run('cp', ['-f', repoDb, worktreeDb], repoRoot)
run('pnpm', ['install'], worktree, true)
run('pnpm', ['build'], worktree, true)

if (!existsSync(path.join(repoRoot, 'dist/index.html'))) {
  run('pnpm', ['build'], repoRoot, true)
}

const mainRows = await previewBenchmark('main', worktree)
const branchRows = await previewBenchmark('branch', repoRoot)

console.log(JSON.stringify({ main: mainRows, branch: branchRows }, null, 2))