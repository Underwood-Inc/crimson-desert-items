export interface RecentSearchStore {
  read(): string[]
  remember(query: string): string[]
  remove(query: string): string[]
  clear(): string[]
}
