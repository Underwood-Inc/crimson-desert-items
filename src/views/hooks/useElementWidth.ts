import { useEffect, useState, type RefObject } from 'react'

/** Tracks `clientWidth` via ResizeObserver. Pass a ref whose `current` may attach after mount. */
export function useElementWidth(ref: RefObject<HTMLElement | null>, enabled = true): number {
  const [width, setWidth] = useState(0)

  useEffect(() => {
    if (!enabled) {
      setWidth(0)
      return
    }

    let observer: ResizeObserver | undefined
    let frame = 0

    const attach = () => {
      const element = ref.current
      if (!element) {
        frame = window.requestAnimationFrame(attach)
        return
      }
      const update = () => setWidth(element.clientWidth)
      update()
      observer = new ResizeObserver(() => update())
      observer.observe(element)
    }

    attach()
    return () => {
      window.cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [enabled, ref])

  return width
}