export interface InstallPrompt {
  canPrompt(): boolean
  prompt(): Promise<'accepted' | 'dismissed' | 'unavailable'>
  subscribe(listener: () => void): () => void
}
