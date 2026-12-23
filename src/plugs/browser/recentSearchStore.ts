import type { RecentSearchStore } from '../../sockets/RecentSearchStore.ts'
import {
  clearRecentSearches,
  readRecentSearches,
  rememberSearch,
  removeRecentSearch,
} from './recentSearches.ts'

export const browserRecentSearches: RecentSearchStore = {
  read: readRecentSearches,
  remember: rememberSearch,
  remove: removeRecentSearch,
  clear: clearRecentSearches,
}
