/** How far to scroll one axis so an item shows, by `scrollIntoView`'s "nearest" rule. */
export function nearestScrollDelta(itemStart: number, itemEnd: number, viewStart: number, viewEnd: number): number {
  const startsBefore = itemStart < viewStart
  const endsAfter = itemEnd > viewEnd
  // In view already, or so large that it covers the view.
  if (startsBefore === endsAfter) return 0
  const larger = itemEnd - itemStart > viewEnd - viewStart
  return startsBefore !== larger ? itemStart - viewStart : itemEnd - viewEnd
}

/**
 * Reveal a nested item without moving the workspace around its scroller.
 *
 * Measured rather than left to `scrollIntoView`, which moves every scroller
 * outside this one too: undoing that meant reading and writing each ancestor's
 * scroll position, on every arrow key.
 */
function scrollWithinContainer(container: HTMLElement, element: HTMLElement) {
  const box = container.getBoundingClientRect()
  const item = element.getBoundingClientRect()
  const top = box.top + container.clientTop
  const left = box.left + container.clientLeft
  const down = nearestScrollDelta(item.top, item.bottom, top, top + container.clientHeight)
  const across = nearestScrollDelta(item.left, item.right, left, left + container.clientWidth)
  // Less than a pixel is rounding, not a hidden item.
  if (Math.abs(down) >= 1) container.scrollTop += down
  if (Math.abs(across) >= 1) container.scrollLeft += across
}

/**
 * {@link scrollWithinContainer} just before the next paint; returns a cancel.
 * Measuring in the effect itself laid the page out, then the engine's reset and
 * the board's animation changed it and it was laid out again for the same frame.
 */
export function revealInNextFrame(container: HTMLElement, element: HTMLElement): () => void {
  const frame = requestAnimationFrame(() => scrollWithinContainer(container, element))
  return () => cancelAnimationFrame(frame)
}
