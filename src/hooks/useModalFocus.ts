import { useEffect, useRef, type RefObject } from 'react'
import { isCompositionKey, isPlainShortcut } from '../components/shortcutKeys'

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  /*
   * A `<details>` disclosure is focusable and the browser tabs to it, but it
   * is none of the above and carries no `tabindex`. A trap that disagrees with
   * the browser about what is focusable wraps at the wrong element: in Settings
   * the "Advanced engine options" summary is the last control, and Tab from it
   * would leave the modal for `<body>`.
   *
   * `isFocusable` below still does the deciding: a second `<summary>` in the
   * same `<details>` is not the disclosure and reports `tabIndex === -1`,
   * which it already rejects.
   */
  'details > summary',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

/**
 * Where focus goes when the dialog's own choice is not available.
 *
 * On a touch screen, focusing a text field opens the on-screen keyboard. The
 * Library asks for its name field, which is unavailable until there is a game to
 * save, and the first focusable thing after it is the search box: opening the
 * Library on a phone threw a keyboard over half the sheet before anyone asked
 * to type. A field a dialog names on purpose still gets focus; the fallback
 * skips text entry when the device has no hover, i.e. no keyboard to speak of.
 */
function firstFallbackFocus(focusable: HTMLElement[]): HTMLElement | undefined {
  const touchOnly = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches
  if (!touchOnly) return focusable[0]
  return focusable.find(el => !el.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea'))
    ?? focusable[0]
}

type Options = {
  /** Selector for the element to focus first; falls back to the first focusable. */
  initialFocus?: string
  /** False when dismissing would discard data and requires an explicit choice. */
  closeOnEscape?: boolean
  /**
   * Keep Tab inside the panel. True for a modal; false for a popover, which the
   * user should be able to tab out of.
   */
  trapFocus?: boolean
}

/**
 * The dialog behaviour every overlay in the app needs: move focus inside on
 * open, close on Escape, and hand focus back to whatever opened it — plus a Tab
 * trap when the overlay is modal.
 */
export function useModalFocus(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  options: Options = {},
) {
  const { initialFocus, trapFocus = true, closeOnEscape = true } = options

  // Held in a ref so it stays out of the effect's dependencies. Callers rebuild
  // `onClose` on most renders, and an overlay's owner re-renders constantly —
  // engine status alone ticks several times a second. Re-running the effect
  // would pull focus back to the first control while the reader tabs, and
  // return focus to <body> rather than to whatever opened the overlay.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const panelEl = panelRef.current
    if (!panelEl) return

    const previouslyFocused = document.activeElement as HTMLElement | null

    // A panel can hold controls its breakpoint lays away — the settings sheet
    // hides its header on wide screens — and a zero-size element cannot take
    // focus, so initial focus or a Tab cycle landing on one goes nowhere.
    // Measured rather than asked: `checkVisibility({ checkOpacity: true })`
    // reports false here for controls that are plainly on screen.
    const isFocusable = (el: HTMLElement) => {
      if (el.hasAttribute('disabled') || el.tabIndex === -1) return false
      // `visibility: hidden` still measures, so the rect alone would let one
      // through; a zero-size box still returns a rect, so the style alone would
      // too. Both checks are needed.
      const style = window.getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden') return false
      const rect = el.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }

    const getFocusable = () =>
      Array.from(panelEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isFocusable)

    const revealFocusedControl = (event: FocusEvent) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      // A short dialog scrolls as one panel. Native focus in Firefox can leave
      // a large choice partly clipped even when it fits in that panel.
      const overflow = window.getComputedStyle(panelEl).overflowY
      if (overflow !== 'auto' && overflow !== 'scroll') return
      const rect = target.getBoundingClientRect()
      const panel = panelEl.getBoundingClientRect()
      if (rect.top < panel.top || rect.bottom > panel.bottom
        || rect.left < panel.left || rect.right > panel.right) {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
      }
    }
    panelEl.addEventListener('focusin', revealFocusedControl)

    // A viewport change can clip a field that already has focus, so there is
    // no new focusin event for the browser or the handler above to respond to.
    // Wait for layout, reveal that same control, and cancel on close so a late
    // callback cannot move the underlying page after its dialog is gone.
    let resizeFrame: number | null = null
    const revealAfterResize = () => {
      if (resizeFrame !== null) return
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = null
        const active = document.activeElement
        if (active instanceof HTMLElement && panelEl.isConnected && panelEl.contains(active)) {
          active.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
        }
      })
    }
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(revealAfterResize)
    resizeObserver?.observe(panelEl)
    // Headers and footers can grow while the panel itself stays at max-height.
    for (const child of panelEl.children) resizeObserver?.observe(child)
    window.addEventListener('resize', revealAfterResize)

    /*
     * Which way the reader is walking, for the net below.
     */
    let steppingBackwards = false

    /*
     * The net under the Tab handler, because the handler alone assumes the
     * browser will tab where `getFocusable` says, and one browser does not.
     *
     * Safari, with "Press Tab to highlight each item" off -- its default, and
     * there is no other engine on iOS -- tabs to text fields and disclosures
     * and skips every button. So the ends of the cycle the reader walks are
     * not this list's first and last, and the handler, which only speaks at the
     * ends, would let focus step out of an `aria-modal` dialog.
     *
     * Rather than seize Tab and march through this list, which would impose
     * one browser's convention on another inside a dialog and nowhere else,
     * let each browser step where it likes and catch what falls out: focus
     * that lands outside the panel goes to the end it was heading for.
     *
     * Nothing else in the app moves focus out of an open modal. A click on a
     * backdrop closes it, and this is torn down before the close hands focus
     * back to whatever opened it.
     */
    const containFocus = (event: FocusEvent) => {
      if (!trapFocus) return
      const target = event.target
      if (target instanceof Node && panelEl.contains(target)) return
      const focusable = getFocusable()
      if (!focusable.length) return
      const edge = steppingBackwards ? focusable[focusable.length - 1]! : focusable[0]!
      edge.focus()
    }
    document.addEventListener('focusin', containFocus)

    const preferredEl = initialFocus ? panelEl.querySelector<HTMLElement>(initialFocus) : null
    const preferred = preferredEl && isFocusable(preferredEl) ? preferredEl : null
    ;(preferred ?? firstFallbackFocus(getFocusable()))?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isCompositionKey(event)) return
      if (event.key === 'Escape') {
        if (!isPlainShortcut(event)) return
        event.preventDefault()
        if (closeOnEscape) onCloseRef.current()
        return
      }

      if (!trapFocus || event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return
      steppingBackwards = event.shiftKey
      const focusable = getFocusable()
      if (!focusable.length) return

      const first = focusable[0]!
      const last = focusable[focusable.length - 1]!
      const active = document.activeElement as HTMLElement | null

      if (event.shiftKey) {
        if (active === first || !panelEl.contains(active)) {
          event.preventDefault()
          last.focus()
        }
        return
      }

      if (active === last || !panelEl.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', revealAfterResize)
      if (resizeFrame !== null) cancelAnimationFrame(resizeFrame)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('focusin', containFocus)
      panelEl.removeEventListener('focusin', revealFocusedControl)
      // Whatever opened the overlay may itself be gone by the time it closes —
      // a dialog opened from another dialog, a control the close re-rendered
      // away. Focusing a detached node silently drops focus to <body>.
      // Passive cleanup may also run after the reader has focused something
      // else. That newer focus no longer belongs to the closing dialog.
      const active = document.activeElement
      if (previouslyFocused && document.contains(previouslyFocused)
        && (active === document.body || (active !== null && panelEl.contains(active)))) {
        previouslyFocused.focus?.()
      }
    }
  }, [closeOnEscape, initialFocus, open, panelRef, trapFocus])
}
