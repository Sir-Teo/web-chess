import { lazyChunk } from './lazyChunk'

/**
 * The rows both analysis tabs show, and the board strip's exercise pills.
 * Each tab's own chunk waits for this one, so a row never suspends by itself.
 */
export const analysisRowsChunk = lazyChunk(() => import('./analysisRows'))
