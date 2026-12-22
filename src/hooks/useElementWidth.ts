import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

/**
 * Track an element's content width.
 *
 * Measures when the element mounts, then observes its size. ResizeObserver
 * catches layout settling after that first reading without forcing layout
 * again on every unrelated engine update.
 *
 * Safe here because the observed element is sized by its panel, not by what we
 * render inside it — observing a content-sized box and then sizing its content
 * from the result would feed back on itself.
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  return useElementExtent(ref, fallback, 'clientWidth')
}

/**
 * Track an element's content height. Same caveat as {@link useElementWidth}:
 * only observe a box whose height its own contents do not decide.
 */
export function useElementHeight(ref: RefObject<HTMLElement | null>, fallback: number, options?: ExtentOptions): number {
  return useElementExtent(ref, fallback, 'clientHeight', options)
}

/** Every reading is a render of whatever uses it, so a caller can say which readings matter, and how soon. */
type ExtentOptions = {
  /**
   * What to keep of a reading. Readings that lead to the same layout should
   * give the same number, so that none of them causes a render. Keep its
   * identity until the answer could change: a new function measures again.
   */
  settle?: (extent: number) => number
  /** Leave the first reading to the observer, after the first paint. For what nothing on screen waits for. */
  afterPaint?: boolean
}

function useElementExtent(
  ref: RefObject<HTMLElement | null>,
  fallback: number,
  axis: 'clientWidth' | 'clientHeight',
  { settle, afterPaint = false }: ExtentOptions = {},
): number {
  const [extent, setExtent] = useState(fallback)
  // The ref can attach later or move to a different element (for example when
  // a graph gains its first point). Check its identity on every render, but
  // leave an existing observer and its last measurement alone.
  const observedRef = useRef<HTMLElement | null>(null)
  const observerRef = useRef<ResizeObserver | null>(null)
  const measurementFrameRef = useRef<number | null>(null)
  const settleRef = useRef(settle)

  useLayoutEffect(() => {
    if (settleRef.current === settle) return
    settleRef.current = settle
    const next = observedRef.current?.[axis] ?? 0
    if (next > 0) setExtent(settle ? settle(next) : next)
  }, [axis, settle])

  useLayoutEffect(() => {
    const el = ref.current
    if (observedRef.current === el && observerRef.current) return

    observerRef.current?.disconnect()
    observerRef.current = null
    if (measurementFrameRef.current !== null) {
      cancelAnimationFrame(measurementFrameRef.current)
      measurementFrameRef.current = null
    }
    observedRef.current = el
    if (!el) return

    const measure = () => {
      const reading = el[axis]
      const next = reading > 0 ? settleRef.current?.(reading) ?? reading : 0
      if (next > 0) setExtent(previous => (previous === next ? previous : next))
    }
    const observes = typeof ResizeObserver !== 'undefined'
    if (!afterPaint || !observes) measure()

    // Older hosts without ResizeObserver retain render-time measurements.
    if (!observes) return

    // Updating layout during resize delivery can feed another observation in
    // the same cycle. Read the latest size once in the next frame instead.
    const observer = new ResizeObserver(() => {
      if (measurementFrameRef.current !== null) return
      measurementFrameRef.current = requestAnimationFrame(() => {
        measurementFrameRef.current = null
        measure()
      })
    })
    observer.observe(el)
    observerRef.current = observer
  })

  // Unmount only: the effect above hands the observer over when the element
  // changes, so the only disconnect left to do is the last one.
  useEffect(() => () => {
    observerRef.current?.disconnect()
    if (measurementFrameRef.current !== null) cancelAnimationFrame(measurementFrameRef.current)
    measurementFrameRef.current = null
    observerRef.current = null
    observedRef.current = null
  }, [])

  return extent
}
