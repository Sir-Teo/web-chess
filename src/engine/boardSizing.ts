/**
 * How wide the board is drawn.
 *
 * The board is sized in JavaScript, not by CSS, because it has to stay square
 * inside a row whose height is decided by everything else on the page. So
 * anything that sits beside or above it has to be subtracted here, and the
 * figures below have to match the stylesheet — see the constants they name.
 *
 * All of it is rem-based, so it grows with the reader's text size; fixed pixel
 * allowances are outgrown at 150% text and the board runs under the bottom bar.
 */

/**
 * Board chrome, in rem — keep in sync with `--stage-pad-x`, `--board-frame`,
 * `--eval-col-w` and `--eval-col-gap` in `index.css`. The mobile and landscape
 * figures are the `@media (max-width: 900px)` overrides.
 */
export const BOARD_CHROME = {
  desktop: { stagePadX: 1.25, stagePadY: 1.35, frame: 0.55 },
  mobile: { stagePadX: 0.5, stagePadY: 0.35, frame: 0.25 },
  landscape: { stagePadX: 0.5, stagePadY: 0.125, frame: 0.25 },
} as const

export const EVAL_COLUMN_REM = 1.625 + 0.5
export const BOARD_FRAME_BORDER = 1
/**
 * Everything stacked with the board inside the stage: the meta strip and the
 * gap above it. The stage's own padding is per-breakpoint, so it lives in
 * {@link BOARD_CHROME} beside the horizontal figures.
 */
export const BOARD_STACK_REM = 2.25 + 0.55

/**
 * The same, sideways on a phone. The strip there holds one line of text: the
 * drawing controls, whose 44px target made it two lines tall, live in the
 * bottom bar in that layout. **Measured** at 740x375: a 30px strip and 4px
 * above the board, against the 45px {@link BOARD_STACK_REM} reserves.
 */
export const LANDSCAPE_BOARD_STACK_REM = 1.875 + 0.25

/** Below this the layout stacks; above it the board sits between two panels. */
export const MOBILE_BREAKPOINT_PX = 900
/** Match the landscape CSS: narrower windows need a scrolling stacked layout. */
export const MIN_LANDSCAPE_PHONE_WIDTH_PX = 540
export const MAX_LANDSCAPE_PHONE_WIDTH_PX = 1000
/** The desktop board never shrinks past this, however narrow the window. */
export const MIN_DESKTOP_BOARD_PX = 260
/** Nor grows past this, however wide. */
export const MAX_BOARD_PX = 800
/**
 * The smallest board a finger is still owed: eight squares of 24px, which is
 * WCAG 2.5.8's target minimum.
 *
 * A phone short enough to need less than this cannot have both a board that
 * fits the screen and squares that can be hit, and the choice is made here in
 * favour of hitting them -- the board runs past the fold and the container
 * scrolls, which is what it did at every size before.
 */
export const MIN_TOUCH_BOARD_PX = 8 * 24

export type BoardViewport = {
  width: number
  height: number
  /** The root font size, so every rem figure above is real pixels. */
  rem: number
  /** Classic scrollbars take layout width; overlay scrollbars take none. */
  scrollbar: number
}

export type BoardSizingInput = {
  viewport: BoardViewport
  /** The stage's measured height: the space the board actually has. */
  stageHeight: number
  /**
   * The scrolling container the stage sits in, measured.
   *
   * On a phone the stage is `flex: none` and its height comes from the board
   * inside it, so {@link stageHeight} answers "how tall did we draw it" rather
   * than "how much room is there" -- it cannot cap anything without chasing its
   * own tail. The container is `flex: 1` between the two bars, so its height is
   * the room, and nothing the board does changes it.
   */
  containerHeight: number
  leftPanelWidth: number
  rightPanelWidth: number
  /** The evaluation column sits in flow beside the board when it is shown. */
  showEvalColumn: boolean
  /** Extra rows above the board, measured independently of its square size. */
  extraStackHeight?: number
  quickStart?: boolean
}

export function isMobileViewport(viewport: {width: number; height?: number}): boolean {
  return viewport.width <= MOBILE_BREAKPOINT_PX
    || (viewport.width <= MAX_LANDSCAPE_PHONE_WIDTH_PX && (viewport.height ?? Infinity) <= 520)
}

/** Board beside the panels, with its own scroller when height is scarce. */
export function isLandscapePhoneViewport(viewport: Pick<BoardViewport, 'width' | 'height'>): boolean {
  return isMobileViewport(viewport) && viewport.width >= MIN_LANDSCAPE_PHONE_WIDTH_PX
    && viewport.height <= 520 && viewport.width > viewport.height
}

export function boardChromeFor(viewport: Pick<BoardViewport, 'width' | 'height'>) {
  if (isLandscapePhoneViewport(viewport)) return BOARD_CHROME.landscape
  return isMobileViewport(viewport) ? BOARD_CHROME.mobile : BOARD_CHROME.desktop
}

/**
 * The width the board can never have: stage padding, the frame drawn around it,
 * and the evaluation column beside it.
 */
export function boardChromeWidth(
  viewport: BoardViewport,
  showEvalColumn: boolean,
): number {
  const chrome = boardChromeFor(viewport)
  return viewport.rem * (
    2 * chrome.stagePadX
    + 2 * chrome.frame
    + (showEvalColumn ? EVAL_COLUMN_REM : 0)
  ) + 2 * BOARD_FRAME_BORDER
}

/** What stands above the board inside the stage, for this layout. */
export function boardStackRem(viewport: Pick<BoardViewport, 'width' | 'height'>): number {
  return isLandscapePhoneViewport(viewport) ? LANDSCAPE_BOARD_STACK_REM : BOARD_STACK_REM
}

/** The height the board has, measured rather than guessed at. */
export function boardHeightBudget(viewport: BoardViewport, stageHeight: number, extraStackHeight = 0): number {
  const chrome = boardChromeFor(viewport)
  return stageHeight
    - viewport.rem * (2 * chrome.stagePadY + boardStackRem(viewport) + 2 * chrome.frame)
    - 2 * BOARD_FRAME_BORDER
    - extraStackHeight
}

/** How tall the board may be on an upright phone, room or no room. */
function portraitBoardLimit(viewport: Pick<BoardViewport, 'height'>): number {
  return Math.max(300, Math.round(viewport.height * 0.46))
}

/**
 * Whether the stage and its container, on an upright phone, leave the board
 * its full size however tall exactly they are. Measuring them can then change
 * nothing: the stage's own height is never read there, and the container only
 * caps a board it is too short for. `ABOVE_BOARD_ALLOWANCE_REM` is more than
 * any row above the board or reserved below it takes.
 */
export function portraitBoardHasRoom(viewport: BoardViewport, containerHeight: number): boolean {
  return isMobileViewport(viewport) && !isLandscapePhoneViewport(viewport)
    && boardHeightBudget(viewport, containerHeight, ABOVE_BOARD_ALLOWANCE_REM * viewport.rem) >= portraitBoardLimit(viewport)
}
const ABOVE_BOARD_ALLOWANCE_REM = 9

/**
 * The width to draw the board at. `rendered` is that width with the desktop
 * floor of {@link MIN_DESKTOP_BOARD_PX} applied; it is 0 only in a viewport
 * with no room at all, such as a collapsed window, and never negative.
 */
export function boardSizing({
  viewport,
  stageHeight,
  containerHeight,
  leftPanelWidth,
  rightPanelWidth,
  showEvalColumn,
  extraStackHeight = 0,
  quickStart = false,
}: BoardSizingInput): { width: number; rendered: number; notationFontSizePx: number } {
  const mobile = isMobileViewport(viewport)
  const chromeWidth = boardChromeWidth(viewport, showEvalColumn)
  const heightBudget = boardHeightBudget(viewport, stageHeight, extraStackHeight)

  const roomForBoard = boardHeightBudget(viewport, containerHeight, extraStackHeight)
  // On a short upright phone reserve a tappable first row under the board.
  // Keep the full board preference when the controls already have room.
  const portraitRoom = roomForBoard - (quickStart && viewport.height <= 720 ? 5.5 * viewport.rem : 0)
  const mobileWidth = Math.min(
    Math.max(0, viewport.width - viewport.scrollbar - chromeWidth),
    isLandscapePhoneViewport(viewport)
      // Leave the other half for analysis tools in nearly square windows.
      ? Math.max(MIN_TOUCH_BOARD_PX, Math.min(heightBudget, viewport.width / 2 - chromeWidth))
      : Math.max(
        MIN_TOUCH_BOARD_PX,
        Math.min(portraitBoardLimit(viewport), portraitRoom),
      ),
  )

  const width = Math.floor(mobile
    ? mobileWidth
    : Math.min(
      viewport.width - leftPanelWidth - rightPanelWidth - chromeWidth,
      heightBudget,
      MAX_BOARD_PX,
    ))

  const rendered = mobile ? width : Math.max(MIN_DESKTOP_BOARD_PX, width)

  return {
    width,
    rendered,
    notationFontSizePx: Math.round(Math.max(10, Math.min(13, rendered / 32))),
  }
}
