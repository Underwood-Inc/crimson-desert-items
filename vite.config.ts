import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const TIMING_TEST = 'catalogSearchPerf'

export default defineConfig({
  plugins: [react()],
  base: './',
  optimizeDeps: {
    exclude: ['@sqlite.org/sqlite-wasm'],
  },
  test: {
    environment: 'node',
    maxWorkers: 4,
    exclude: ['**/node_modules/**', '**/.perf-main-worktree/**'],
    setupFiles: ['./src/plugs/testSetup.ts'],
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: [`**/!(${TIMING_TEST}).{test,spec}.?(c|m)[jt]s?(x)`],
          exclude: ['**/*.e2e.test.ts'],
          sequence: { groupOrder: 0 },
        },
      },
      {
        // Wall-clock budgets are only meaningful once the other workers have finished.
        extends: true,
        test: {
          name: 'timing',
          include: [`src/**/${TIMING_TEST}.test.ts`],
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        test: {
          name: 'e2e',
          include: ['**/*.e2e.test.ts'],
          maxWorkers: 2,
          sequence: { groupOrder: 2 },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'json-summary'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/generated/**',
        /** Shared fixture helpers for sectionView integration sweeps (not imported by the app). */
        'src/molecules/catalog/sectionViewTestHarness.ts',
        'src/vite-env.d.ts',
      ],
      thresholds: {
        statements: 90,
        lines: 90,
        functions: 90,
        branches: 90,
      },
    },
  },
})