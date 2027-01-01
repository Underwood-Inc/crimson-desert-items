import { render, screen, waitFor, within } from '@testing-library/react'
import { expect } from 'vitest'
import type { RenderResult } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import App from '../views/App.tsx'
import { browserRecentSearches } from '../plugs/browser/recentSearchStore.ts'
import { clearRecentSearches } from '../plugs/browser/recentSearches.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import type { ItemCatalog } from '../sockets/ItemCatalog.ts'

export const SORCERERS_STAFF_ID = 'sorcerers-staff'

export const installPromptStub = {
  canPrompt: () => false,
  subscribe: () => () => {},
  prompt: async () => 'unavailable' as const,
}

function matchMediaStub(matches = false) {
  return {
    matches,
    media: '',
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }
}

export function stubCatalogBrowserLayout(options?: {
  mobile?: boolean
  narrowTable?: boolean
}) {
  const mobile = options?.mobile ?? false
  const narrowTable = options?.narrowTable ?? false
  globalThis.matchMedia = (query: string) => {
    if (mobile && query.includes('max-width: 767px')) return matchMediaStub(true)
    if (narrowTable && query.includes('max-width: 1100px')) return matchMediaStub(true)
    return matchMediaStub(false)
  }
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as typeof ResizeObserver
}

/** TanStack Virtual needs a non-zero scrollport in jsdom before item rows mount. */
export function ensureCatalogListViewport() {
  const list = screen.getByRole('list')
  Object.defineProperty(list, 'clientHeight', { configurable: true, value: 640 })
  Object.defineProperty(list, 'offsetHeight', { configurable: true, value: 640 })
  Object.defineProperty(list, 'clientWidth', { configurable: true, value: 960 })
}

export function renderCatalogApp(
  openCatalog: () => Promise<ItemCatalog>,
  options?: { installPrompt?: typeof installPromptStub },
): RenderResult {
  return render(
    <App
      openCatalog={openCatalog}
      recentSearches={browserRecentSearches}
      installPrompt={options?.installPrompt ?? installPromptStub}
      assetBaseUrl="/"
    />,
  )
}

export async function waitForCatalogReady() {
  await waitFor(
    () => expect(screen.getByRole('button', { name: 'Crafting helper' })).toBeEnabled(),
    { timeout: 60_000 },
  )
}

export async function waitForItemTable() {
  await waitFor(
    () => expect(screen.getByRole('button', { name: 'Name' })).toBeInTheDocument(),
    { timeout: 90_000 },
  )
}

export async function drillAbyssGearTable(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: /Abyss Gear.*items/i }))
  await user.click(await screen.findByRole('button', { name: /No slot/i }))
  await waitForItemTable()
}

export async function pickFilterOption(
  user: UserEvent,
  selectLabel: string,
  optionPattern: RegExp,
  options?: { searchInMenu?: string },
) {
  const triggers = screen.getAllByRole('button', { name: selectLabel })
  await user.click(triggers[0]!)
  await waitFor(() => expect(screen.getAllByRole('listbox').length).toBeGreaterThan(0))
  const listbox = screen.getAllByRole('listbox').at(-1)!
  if (options?.searchInMenu) {
    const search = within(listbox).queryByPlaceholderText(/search/i)
    if (search) {
      await user.type(search, options.searchInMenu)
    }
  }
  let option: HTMLElement | undefined
  await waitFor(
    () => {
      option = within(listbox)
        .getAllByRole('option')
        .find((entry) => optionPattern.test(entry.textContent ?? ''))
      expect(option).toBeTruthy()
    },
    { timeout: 10_000 },
  )
  await user.click(option!)
}

export function catalogTableSortButton(name: RegExp | string) {
  const nameHeader = screen.getByRole('button', { name: 'Name' })
  const header = nameHeader.closest('[role="row"]')
  if (!header) {
    throw new Error('Catalog table header row not found')
  }
  return within(header as HTMLElement).getByRole('button', { name })
}

export function firstCatalogItemRowTrigger() {
  const trigger = document.querySelector<HTMLElement>('[data-detail-trigger]')
  if (!trigger) {
    throw new Error('No catalog item row in the virtualized table')
  }
  return trigger
}

export function itemRowPinButton(rowTrigger: HTMLElement) {
  const shell = rowTrigger.closest('[data-item-row]')
  if (!shell) {
    throw new Error('Item row shell missing')
  }
  return within(shell as HTMLElement).getByRole('button', { name: CATALOG_COPY.pinItem })
}

export function resetCatalogTestStorage() {
  clearRecentSearches()
  window.location.hash = ''
  window.history.replaceState({}, '', '/')
  try {
    window.localStorage.clear()
  } catch {
    // ignore
  }
}

export function catalogSearchInput() {
  return screen.getByPlaceholderText(CATALOG_COPY.searchPlaceholder)
}