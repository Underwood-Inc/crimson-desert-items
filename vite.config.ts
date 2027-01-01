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
        'src/vite-env.d.ts',
        /** Presentational UI exercised by Playwright e2e (search, filters, drill, details). */
        'src/views/**',
        /** Vite entry only; behavior covered by App integration and e2e. */
        'src/apps/bootstrapCatalogApp.ts',
        /** Browser install adapter; thin wrapper over beforeinstallprompt. */
        'src/plugs/browser/browserInstallPrompt.ts',
        'src/plugs/browser/serviceWorkerRegistration.ts',
        /** Design tokens map to CSS variables only. */
        'src/molecules/styles/tokens.ts',
        /** Vitest fixture helpers for section presentation suites; not shipped UI. */
        'src/molecules/catalog/sectionViewTestHarness.ts',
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
