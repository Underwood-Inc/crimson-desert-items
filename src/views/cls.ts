type StyleModule = Record<string, string>
type ClassPart = string | false | null | undefined | boolean

const STRICT_CLS =
  typeof import.meta !== 'undefined' &&
  (import.meta.env?.DEV === true || import.meta.env?.MODE === 'test')

function isStyleModule(value: unknown): value is StyleModule {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function moduleExport(styles: StyleModule, token: string): string | undefined {
  const hashed = styles[token]
  if (typeof hashed === 'string' && hashed.length > 0) return hashed
  return undefined
}

function describeModule(styles: StyleModule): string {
  const keys = Object.keys(styles)
  if (keys.length > 0) return keys.sort().join(', ')
  return '(css module; exports resolved at access time)'
}

function resolveToken(styles: StyleModule, token: string): string | undefined {
  const hashed = moduleExport(styles, token)
  if (hashed) return hashed
  if (STRICT_CLS) {
    throw new Error(
      `CSS module class "${token}" is missing from ${describeModule(styles)}`,
    )
  }
  return undefined
}

/** Join already-resolved class strings (e.g. module hash + optional prop). */
export function joinClasses(...parts: Array<string | false | null | undefined>): string {
  return parts.filter((p): p is string => Boolean(p)).join(' ')
}

/** Resolve CSS module tokens. Throws in dev/test when a token is not exported. */
export function cls(styles: StyleModule, ...parts: ClassPart[]): string {
  const out: string[] = []
  for (const part of parts) {
    if (part === false || part == null || part === true) continue
    for (const token of part.trim().split(/\s+/)) {
      if (!token) continue
      const hashed = resolveToken(styles, token)
      if (hashed) out.push(hashed)
    }
  }
  return out.join(' ')
}

/** Resolve tokens against one or more CSS modules; `rarity-*` tokens pass through as globals. */
export function clsAllowGlobal(...args: Array<StyleModule | ClassPart>): string {
  const maps: StyleModule[] = []
  const parts: ClassPart[] = []
  for (const arg of args) {
    if (isStyleModule(arg)) maps.push(arg)
    else parts.push(arg)
  }
  const out: string[] = []
  for (const part of parts) {
    if (part === false || part == null || part === true) continue
    for (const token of part.trim().split(/\s+/)) {
      if (!token) continue
      let hashed: string | undefined
      for (const map of maps) {
        hashed = moduleExport(map, token)
        if (hashed) break
      }
      if (hashed) {
        out.push(hashed)
        continue
      }
      if (STRICT_CLS && /^rarity-/.test(token)) {
        out.push(token)
        continue
      }
      if (STRICT_CLS) {
        const mapHint = maps.map((m, i) => `#${i}:${describeModule(m)}`).join(' ')
        throw new Error(
          `CSS module class "${token}" is missing from supplied modules (${mapHint})`,
        )
      }
      out.push(token)
    }
  }
  return out.join(' ')
}