import type { EvalSnapshot } from './analysis'
import localStockfishBuild from './localStockfishBuild.json'

/**
 * What a review's searches actually reached, for the Pro report.
 *
 * The report named the target depth and the engine build. Two reviews of the
 * same game at the same target can still differ, because the searches stop
 * at different depths on different devices and the full and lite builds use
 * different networks. This is the part of that a reader can compare: the
 * depths reached, the nodes searched and, where the build records it, the
 * network that scored them.
 */
export type ReviewSearchSummary = {
  positions: number
  minDepth: number
  medianDepth: number
  maxDepth: number
  /** Null when any position's search did not report its nodes. */
  nodes: number | null
  /** The NNUE network, when every position was scored by a build that names it. */
  net: string | null
}

const LITE_NET: string | null = (localStockfishBuild as { liteNet?: string }).liteNet ?? null

export function summarizeReviewSearch(snapshots: Array<EvalSnapshot | undefined>): ReviewSearchSummary | null {
  const searched = snapshots.filter((snapshot): snapshot is EvalSnapshot =>
    Boolean(snapshot && typeof snapshot.depth === 'number' && Number.isFinite(snapshot.depth)))
  if (searched.length === 0) return null
  const depths = searched.map(snapshot => snapshot.depth!).sort((a, b) => a - b)
  const middle = Math.floor(depths.length / 2)
  const medianDepth = depths.length % 2 === 1 ? depths[middle]! : Math.round((depths[middle - 1]! + depths[middle]!) / 2)
  const nodes = searched.every(snapshot => typeof snapshot.nodes === 'number' && Number.isFinite(snapshot.nodes))
    ? searched.reduce((total, snapshot) => total + snapshot.nodes!, 0)
    : null
  // The lite builds' network is known only for the version this app ships.
  const observed = searched[0].network
  const knownLite = searched.every(snapshot => !snapshot.network
    && snapshot.engine?.profile.startsWith('lite-') && snapshot.engine.version === localStockfishBuild.version)
  const net = observed && searched.every(snapshot => snapshot.network === observed)
    ? observed
    : knownLite ? LITE_NET : null
  return { positions: searched.length, minDepth: depths[0]!, medianDepth, maxDepth: depths[depths.length - 1]!, nodes, net }
}

function compactCount(value: number): string {
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)}B`
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}k`
  return String(value)
}

/** One line: "Depth 14–22, median 18 · 12.4M nodes over 34 positions · Net nn-61e7af4bb97d". */
export function formatReviewSearch(summary: ReviewSearchSummary): string {
  const depth = summary.minDepth === summary.maxDepth
    ? `Depth ${summary.minDepth}`
    : `Depth ${summary.minDepth}–${summary.maxDepth}, median ${summary.medianDepth}`
  const positions = `${summary.positions} position${summary.positions === 1 ? '' : 's'}`
  const nodes = summary.nodes === null ? `over ${positions}` : `${compactCount(summary.nodes)} nodes over ${positions}`
  return [depth, nodes, summary.net ? `Net ${summary.net}` : null].filter(Boolean).join(' · ')
}
