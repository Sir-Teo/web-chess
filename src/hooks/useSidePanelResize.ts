import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, RefObject, SetStateAction, Dispatch } from 'react'
import { isCompositionKey, isPlainShortcut } from '../components/shortcutKeys'
import { DEFAULT_LEFT_PANEL_WIDTH, resizeSidePanel, type FittedPanels, type PanelWidths } from '../engine/panelSizing'

/** Enter or Space, once per press, on something that is not a button. */
export function activateOnKeyboard(event: ReactKeyboardEvent<HTMLElement>, action: () => void) {
  if (event.defaultPrevented || !isPlainShortcut(event.nativeEvent) || isCompositionKey(event.nativeEvent)
    || (event.key !== 'Enter' && event.key !== ' ')) return
  event.preventDefault()
  if (!event.repeat) action()
}

type Options = {
  fittedPanels: FittedPanels
  leftPanelUnavailable: boolean
  setLeftWidth: Dispatch<SetStateAction<number>>
  setRightWidth: Dispatch<SetStateAction<number>>
  /** The widths a collapsed panel opens back to. */
  preferredLeftWidthRef: RefObject<number>
  preferredRightWidthRef: RefObject<number>
}

/** The two handles beside the board: dragging, the arrow keys, and collapsing. */
export function useSidePanelResize({
  fittedPanels, leftPanelUnavailable, setLeftWidth, setRightWidth, preferredLeftWidthRef, preferredRightWidthRef,
}: Options) {
  const { left: layoutLeftWidth, right: layoutRightWidth } = fittedPanels
  const DEFAULT_LEFT = DEFAULT_LEFT_PANEL_WIDTH
  const DEFAULT_RIGHT = 320
  const keyboardResizeStep = 40

  const applyPanelResize = (side: keyof PanelWidths, width: number) => {
    const next = resizeSidePanel(fittedPanels, side, width)
    if (!leftPanelUnavailable) setLeftWidth(next.left)
    setRightWidth(next.right)
  }

  const toggleLeftPanel = () => setLeftWidth(value => (value === 0 ? preferredLeftWidthRef.current : 0))
  const toggleRightPanel = () => setRightWidth(value => (value === 0 ? preferredRightWidthRef.current : 0))

  const handleLeftResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || !isPlainShortcut(event.nativeEvent) || isCompositionKey(event.nativeEvent)) return
    if (event.key === 'Enter' || event.key === ' ') {
      activateOnKeyboard(event, toggleLeftPanel)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      setLeftWidth(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      applyPanelResize('left', DEFAULT_LEFT)
      return
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      applyPanelResize('left', layoutLeftWidth - keyboardResizeStep)
      return
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      applyPanelResize('left', layoutLeftWidth + keyboardResizeStep)
    }
  }

  const handleRightResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || !isPlainShortcut(event.nativeEvent) || isCompositionKey(event.nativeEvent)) return
    if (event.key === 'Enter' || event.key === ' ') {
      activateOnKeyboard(event, toggleRightPanel)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      setRightWidth(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      applyPanelResize('right', DEFAULT_RIGHT)
      return
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      applyPanelResize('right', layoutRightWidth + keyboardResizeStep)
      return
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      applyPanelResize('right', layoutRightWidth - keyboardResizeStep)
    }
  }

  const startLeftResize = (e: ReactMouseEvent) => {
    e.preventDefault()
    document.body.classList.add('resizing')
    const startX = e.clientX
    const startW = layoutLeftWidth
    const onMove = (mv: MouseEvent) => {
      const w = startW + mv.clientX - startX
      applyPanelResize('left', w)
    }
    const onUp = () => {
      document.body.classList.remove('resizing')
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }

  const startRightResize = (e: ReactMouseEvent) => {
    e.preventDefault()
    document.body.classList.add('resizing')
    const startX = e.clientX
    const startW = layoutRightWidth
    const onMove = (mv: MouseEvent) => {
      const w = startW - (mv.clientX - startX)
      applyPanelResize('right', w)
    }
    const onUp = () => {
      document.body.classList.remove('resizing')
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }

  return { handleLeftResizeKeyDown, handleRightResizeKeyDown, startLeftResize, startRightResize }
}
