/** @vitest-environment jsdom */
import { beforeEach, describe, expect, test, vi } from 'vitest'

describe('installPrompt browser adapter', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  test('tracks deferred prompt events and prompts when available', async () => {
    const {
      canPromptInstall,
      promptInstall,
      subscribeInstallPrompt,
    } = await import('../plugs/browser/installPrompt.ts')

    expect(canPromptInstall()).toBe(false)

    const seen: boolean[] = []
    const unsubscribe = subscribeInstallPrompt(() => seen.push(canPromptInstall()))

    const prompt = vi.fn(async () => {})
    const event = {
      preventDefault: vi.fn(),
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    }
    window.dispatchEvent(
      Object.assign(new Event('beforeinstallprompt'), event),
    )
    expect(canPromptInstall()).toBe(true)
    expect(seen.length).toBeGreaterThan(0)

    await expect(promptInstall()).resolves.toBe('accepted')
    expect(prompt).toHaveBeenCalled()
    expect(canPromptInstall()).toBe(false)
    unsubscribe()
  })

  test('returns unavailable when promptInstall runs with no deferred event', async () => {
    const { promptInstall } = await import('../plugs/browser/installPrompt.ts')
    await expect(promptInstall()).resolves.toBe('unavailable')
  })
})