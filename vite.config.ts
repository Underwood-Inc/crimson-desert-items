import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  base: './',
  optimizeDeps: {
    exclude: ['@sqlite.org/sqlite-wasm'],
  },
  test: {
    environment: 'node',
    maxWorkers: 4,
    setupFiles: ['./src/plugs/testSetup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'json-summary'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/generated/**',
        'src/plugs/sqlite/catalogSlice.worker.ts',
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