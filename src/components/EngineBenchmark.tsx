import { useEffect, useRef, useState } from 'react'
import { createEngineProcess, type EngineProcess } from '../engine/engineProcess'
import { engineStartupTimeoutMs } from '../engine/engineStartup'
import { parseInfoLine } from '../hooks/useStockfishEngine'
import { nativeRuntime, type EngineProfile } from '../engine/profiles'
import { IconBarChart } from './icons'
import build from '../engine/localStockfishBuild.json'

// Stockfish 19 benchmark.cpp, first three orthodox positions.
const suite = [
  'startpos',
  'fen r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 10',
  'fen 8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 11',
]

export function EngineBenchmark({ profile }: { profile: EngineProfile }) {
  const active = useRef<EngineProcess | null>(null)
  const [running, setRunning] = useState(false)
  const [samples, setSamples] = useState<number[]>([])
  const [score, setScore] = useState<number | null>(null)
  const stopped = useRef(false)
  const [message, setMessage] = useState('')
  useEffect(() => () => { active.current?.terminate(); active.current = null }, [])
  async function benchmark() {
    stopped.current = false
    setSamples([])
    setScore(null)
    setRunning(true)
    setMessage('Starting benchmark…')
    try {
      const engine = createEngineProcess(profile)
      active.current = engine
      const boot = performance.now()
      engine.send('uci')
      await engine.await(line => line === 'uciok', engineStartupTimeoutMs(profile), 'engine')
      const startup = Math.round(performance.now() - boot)
      engine.send('setoption name Threads value 1')
      engine.send('setoption name Hash value 16')
      const readings = []
      for (const fen of suite) {
        setMessage(`Testing position ${readings.length + 1} of 3…`)
        engine.lines.length = 0
        engine.send('ucinewgame')
        engine.send('isready')
        await engine.await(line => line === 'readyok', 5000, 'ready')
        engine.send('position ' + fen)
        engine.send('go nodes 100000 movetime 10000')
        await engine.await(line => line.startsWith('bestmove '), 15000, 'benchmark search')
        const info = engine.lines.map(parseInfoLine).filter(Boolean).at(-1)
        if (!info?.time || !info.nodes) throw new Error('Incomplete search data.')
        const rate = Math.round(info.nodes * 1000 / info.time)
        setSamples(previous => [...previous, rate])
        readings.push({ nodes: info.nodes, time: info.time })
      }
      const nodes = readings.reduce((n, item) => n + item.nodes, 0)
      const time = readings.reduce((n, item) => n + item.time, 0)
      setScore(Math.round(nodes * 1000 / time))
      setMessage(`${profile.name} · ${nativeRuntime?.version ?? build.version} · ${navigator.hardwareConcurrency} logical cores · startup ${startup} ms · ${nodes.toLocaleString()} nodes in ${time} ms · ${Math.round(nodes * 1000 / time).toLocaleString()} nodes/s`)
    } catch (error) {
      setMessage(stopped.current ? 'Benchmark stopped.' : error instanceof Error ? error.message : 'Benchmark failed.')
    } finally {
      active.current?.terminate()
      active.current = null
      setRunning(false)
    }
  }
  return <details>
    <summary><IconBarChart aria-hidden="true"/><span>Device benchmark</span></summary>
    <p>Test three positions with one thread and 16 MB of hash. Each stops at 100,000 nodes or 10 seconds. {profile.source === 'cdn' ? 'Full may download 99 MB.' : ''}</p>
    <button className="lab-run" type="button" onClick={() => {
      if (!running) void benchmark()
      else { stopped.current = true; active.current?.terminate() }
    }}>{running ? 'Stop benchmark' : 'Run device benchmark'}</button>
    {running && <progress aria-label="Positions tested" value={samples.length} max={3}/>}
    {score !== null && <div className="bench-results">
      <strong>{score.toLocaleString()} nodes/s</strong>
      {samples.map((sample,i) => <div key={i}>
        <span>{['Opening','Middlegame','Endgame'][i]}</span>
        <span className="bench-track"><span style={{width: (100 * sample / Math.max(...samples)) + '%'}} /></span>
        <span>{sample.toLocaleString()}</span>
      </div>)}
    </div>}
    <p role="status">{message}</p>
  </details>
}
