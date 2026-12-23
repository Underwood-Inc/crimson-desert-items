import { beforeEach, describe, expect, test } from 'vitest'
import {
  clearRecentSearches,
  readRecentSearches,
  rememberSearch,
  removeRecentSearch,
} from '../plugs/browser/recentSearches.ts'

function installMemoryStorage() {
  const store = new Map<string, string>()
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: localStorage,
  })
}

describe('recent searches', () => {
  beforeEach(() => {
    installMemoryStorage()
  })

  test('stores, reorders, removes, and clears recent searches', () => {
    expect(rememberSearch('  iron ore  ')).toEqual(['iron ore'])
    expect(rememberSearch('@weapons')).toEqual(['@weapons', 'iron ore'])
    expect(rememberSearch('IRON ORE')).toEqual(['IRON ORE', '@weapons'])
    expect(removeRecentSearch('@weapons')).toEqual(['IRON ORE'])
    expect(clearRecentSearches()).toEqual([])
    expect(readRecentSearches()).toEqual([])
  })
})
