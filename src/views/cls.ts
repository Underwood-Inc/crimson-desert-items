type StyleModule = Record<string, string>
type ClassPart = string | false | null | undefined | boolean

function isStyleModule(value: unknown): value is StyleModule {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Resolve CSS module tokens; unknown tokens are omitted (catch missing migrations in dev). */
export function cls(styles: StyleModule, ...parts: ClassPart[]): string {
  const out: string[] = []
  for (const part of parts) {
    if (part === false || part == null || part === true) continue
    for (const token of part.trim().split(/\s+/)) {
      if (!token) continue
      const hashed = styles[token]
      if (hashed) out.push(hashed)
    }
  }
  return out.join(' ')
}

/** Resolve tokens against one or more CSS modules; unknown tokens pass through verbatim. */
export function clsAllowGlobal(...args: Array<StyleModule | ClassPart>): string {
  const maps: StyleModule[] = []
  const parts: ClassPart[] = []
  for (const arg of args) {
    if (isStyleModule(arg)) maps.push(arg)
    else parts.push(arg)
  }
  const merged = Object.assign({}, ...maps) as StyleModule
  const out: string[] = []
  for (const part of parts) {
    if (part === false || part == null || part === true) continue
    for (const token of part.trim().split(/\s+/)) {
      if (!token) continue
      out.push(merged[token] ?? token)
    }
  }
  return out.join(' ')
}