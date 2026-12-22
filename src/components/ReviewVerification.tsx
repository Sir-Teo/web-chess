import { useEffect, useRef, useState } from 'react'
import type { Move } from 'chess.js'
import { buildReviewRows, isReviewEvaluationSufficient, type EvalSnapshot, type ReviewRow } from '../engine/analysis'
import { planBatchReview } from '../engine/batchReview'
import type { ReviewSnapshot } from '../engine/reviewSession'
import { runReviewPool, type ReviewPoolRun } from '../engine/reviewPoolRunner'
import { REVIEW_HASH_MB } from '../engine/reviewPool'
import { REVIEW_SEARCH_CAP_MS } from '../engine/searchCaps'
import { assetFor } from '../engine/installedEngine'
import { engineFiles } from '../engine/engineFiles'
import { nativeRuntime, engineProfiles, profileById } from '../engine/profiles'
import manifest from '../engine/localStockfishBuild.json'

type Props = {
  report: ReviewSnapshot
  nodes: Array<{ fen: string; uci: string }>
  history: Move[]
  rows: ReviewRow[]
  onLower: () => void
}

export function ReviewVerification({ report, nodes, history, rows, onLower }: Props) {
  const running = useRef<ReviewPoolRun | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [answers, setAnswers] = useState<string[]>([])
  useEffect(() => () => { running.current?.cancel(); running.current = null }, [])
  const costly = rows.filter(row => row.quality === 'mistake' || row.quality === 'blunder')
  const selected = nativeRuntime ? rows : report.complete ? costly : rows.filter(row => row.quality === 'pending')
  const depth = Math.max(10, report.settings.depth)

  async function verify() {
    const targets = new Set(selected.flatMap(row => [nodes[row.ply - 1].fen, nodes[row.ply].fen]))
    const queue = planBatchReview(nodes, nodes[0].fen, new Map(), depth).queue.filter(t => targets.has(t.fen))
    const values = new Map<string, EvalSnapshot>()
    setBusy(true)
    setAnswers([])
    setStatus(nativeRuntime ? 'Starting native review…' : 'Starting Full Single…')
    let count = 0
    const run = runReviewPool({
      targets: queue, depth, showWdl: true, profile: profileById('full-single-cdn'),
      plan: { workers: 1, threadsPerWorker: 1, hashMbPerWorker: REVIEW_HASH_MB },
      callbacks: {
        onResult(fen, reading) {
          if (isReviewEvaluationSufficient(reading, depth)) values.set(fen, reading)
        },
        onProgress() { setStatus(`Checked ${++count} of ${queue.length} positions`) },
      },
    })
    running.current = run
    try {
      await run.done
      if (running.current !== run) return
      const full = buildReviewRows(history, values, nodes[0].fen)
      setAnswers(selected.map(row => {
        const check = full[row.ply - 1]
        const detail = check.quality === 'pending' ? 'no conclusive score' : `${check.quality} · best ${check.bestMoveSan ?? '—'}`
        return `${row.moveNumber}${row.sideToMove === 'w' ? '.' : '…'} ${row.san} · ${row.quality} → ${detail}`
      }))
      setStatus(`${nativeRuntime?.name ?? 'Full Single'} · depth ${depth} · ${values.size}/${queue.length} accepted. Original grades and deck unchanged.`)
    } catch (error) {
      if (running.current === run) setStatus(error instanceof Error ? error.message : 'Verification failed.')
    } finally {
      if (running.current === run) { running.current = null; setBusy(false) }
    }
  }

  function download() {
    const { engine } = report.settings
    const profile = engineProfiles.find(p => p.id === engine.profile)
    const known = profile && engine.version === manifest.version
    const data = {
      settings: report.settings, complete: report.complete, incomplete: report.incomplete,
      startedAt: report.startedAt, finishedAt: report.finishedAt, reused: report.reused,
      root: nodes[0].fen, moves: nodes.slice(1).map(node => node.uci),
      manifest: nativeRuntime && engine.version === nativeRuntime.version ? {
        network: nativeRuntime.network, binary: nativeRuntime.binary, tables: nativeRuntime.tables, commit: nativeRuntime.commit,
      } : known ? {
        network: profile.strength === 'lite' ? manifest.liteNet : manifest.fullNet,
        wasm: assetFor(engineFiles(profile).wasm).sha256,
        loader: assetFor(engineFiles(profile).script).sha256,
      } : undefined,
      readings: [...report.evaluations.entries()].map(([fen, reading]) => ({
        fen, ...reading,
        ...(reading.reviewRegime ? { threads: 1, multiPv: 1, hashMb: REVIEW_HASH_MB, capMs: engine.profile === 'native' ? null : REVIEW_SEARCH_CAP_MS } : {}),
      })),
    }
    const anchor = document.createElement('a')
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    anchor.download = 'review-searches.json'
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000)
  }

  return <details className="engine-lab-card">
    <summary>Verify grades and inspect searches</summary>
    {!report.complete && <p className="panel-copy small">Missing positions can result from a bound, a time limit or an interruption. Resume the review or start again at a lower depth.</p>}
    {report.incomplete?.map(({ fen, reading }) => {
      const ply = nodes.findIndex(node => node.fen === fen)
      const reason = !reading ? 'No completed search' : reading.scoreBound ? reading.scoreBound + ' bound'
        : reading.engine?.profile !== 'native' && (reading.time ?? 0) >= REVIEW_SEARCH_CAP_MS ? 'Time limit' : 'Below target'
      return <p key={fen} className="panel-copy small">
        {ply > 0 ? 'After ' + ply + ' plies' : 'Start'} · {reason}{reading && ' · depth ' + (reading.depth ?? 'unknown')}
      </p>
    })}
    {selected.length > 0 && <>
      {nativeRuntime ? <p className="panel-copy small">Recheck the whole line with native Stockfish. Results stay separate.</p> : <p className="panel-copy small">Check both positions around each {report.complete ? 'mistake or blunder' : 'pending move'} with Full Single. May download 99 MB. Results stay separate.</p>}
      <button type="button" onClick={() => {
        if (running.current) {
          running.current.cancel()
          running.current = null
          setBusy(false)
          setStatus('Verification cancelled.')
        } else void verify()
      }}>{busy ? 'Cancel verification' : nativeRuntime ? 'Check all with native Stockfish' : `Check ${selected.length} with Full`}</button>
    </>}
    <p role="status" className="panel-copy small">{status}</p>
    {answers.map((answer, index) => <p className="panel-copy small" key={index}>{answer}</p>)}
    <div className="inline-actions">
      {!report.complete && depth > 10 && <button type="button" disabled={busy} onClick={onLower}>Review at depth 10</button>}
      <button type="button" onClick={download}>Download search data</button>
    </div>
  </details>
}
