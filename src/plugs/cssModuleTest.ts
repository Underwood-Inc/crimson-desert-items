/** Select elements by a CSS module token in jsdom tests. */
export function byModuleClass(
  root: ParentNode,
  styles: Record<string, string>,
  token: string,
): Element | null {
  const hashed = styles[token]
  return hashed ? root.querySelector(`.${CSS.escape(hashed)}`) : null
}

export function allByModuleClass(
  root: ParentNode,
  styles: Record<string, string>,
  token: string,
): Element[] {
  const hashed = styles[token]
  return hashed ? [...root.querySelectorAll(`.${CSS.escape(hashed)}`)] : []
}