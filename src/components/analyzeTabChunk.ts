import type { PersistedAppSettings } from '../engine/appSettings'
import { analysisRowsChunk } from './analysisRowsChunk'
import { lazyChunk } from './lazyChunk'

/**
 * The Analyze tab (`AnalyzeTab.tsx`), on demand because the app opens in
 * Play. Its own module so that `main.tsx`, which waits for it when the first
 * screen is the Analyze tab, and `App.tsx`, which shows it, share one fetch.
 */
export const analyzeTabChunk = lazyChunk(() =>
  Promise.all([import('./AnalyzeTab'), analysisRowsChunk.load()]).then(([tab]) => tab))

/**
 * Whether the first screen shows the Analyze tab: the reader left the app in
 * Analysis on that tab, or opens a shared position, which starts in Analysis
 * on whichever tab was last used.
 */
export function firstScreenShowsAnalyzeTab(
  settings: Pick<PersistedAppSettings, 'workspaceMode' | 'analysisTab'>,
  opensASharedPosition: boolean,
): boolean {
  return (settings.workspaceMode === 'analysis' || opensASharedPosition) && settings.analysisTab === 'analyze'
}
