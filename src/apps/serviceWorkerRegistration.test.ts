/** @vitest-environment jsdom */
import { describe, expect, test, vi } from 'vitest'

describe('serviceWorkerRegistration', () => {
  test('registers when service workers are supported in production', async () => {
    vi.stubEnv('PROD', true)
    const register = vi.fn(async () => ({}))
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register },
    })
    Object.defineProperty(document, 'readyState', { configurable: true, value: 'complete' })
    const { registerServiceWorker } = await import('../plugs/browser/serviceWorkerRegistration.ts')
    registerServiceWorker()
    expect(register).toHaveBeenCalled()
    vi.unstubAllEnvs()
  })
})