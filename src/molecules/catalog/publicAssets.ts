export function publicAssetUrl(path: string, baseUrl: string): string {
  return `${baseUrl}${path.replace(/^\//, '')}`
}

export function iconUrl(icon: string | null, baseUrl: string): string | null {
  if (!icon) return null
  return publicAssetUrl(icon, baseUrl)
}
