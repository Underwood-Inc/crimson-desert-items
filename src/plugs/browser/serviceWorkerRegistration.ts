export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  const register = () => {
    const swUrl = new URL('sw.js', document.baseURI)
    const scope = new URL('./', document.baseURI)
    void navigator.serviceWorker.register(swUrl, { scope: scope.pathname }).catch((error: unknown) => {
      console.warn('[sw] registration failed', error)
    })
  }

  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}
