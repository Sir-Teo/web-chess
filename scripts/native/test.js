import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { configuration } from './runtime.js'
import { client } from './client.js'
import { launch } from './server.js'
import { permitted } from './protocol.js'

const config = configuration()
const { meta } = config
const app = await launch(config,0)
const deep = process.argv.includes('--extended')
let direct, bridge, browser
try {
  console.log(meta)
  for (const command of ['export_net ./weights','setoption name EvalFile value ./file','setoption name Debug Log File value x','setoption name Threads value 999999','setoption name Hash value 99999999','position startpos\nquit']) {
    assert(!permitted(command,meta))
  }
  direct = await client(config)
  bridge = await client(config,app)
  assert(bridge.uci.some(s=>s.includes('default nn-'+meta.network.slice(0,12))))
  assert(bridge.uci.some(s=>s.includes('SyzygyProbeLimit')))
  const reset = c => c.run(['ucinewgame','isready'])
  const tests = readFileSync('tests/engine/stockfish19-positions.txt','utf8').trim().split('\n').slice(0,deep?45:5)
  const controls = deep ? ['go depth 16','go nodes 100000'] : ['go depth 12','go nodes 10000']
  for (const go of controls) {
    let nodes = 0, engineTime=0, elapsed=0
    for (const fen of tests) {
      await Promise.all([reset(bridge),reset(direct)])
      const position = 'position fen '+fen
      const ref = await direct.search(position,go)
      const test = await bridge.search(position,go)
      assert.equal(test.main,ref.main,fen)
      assert.equal(test.bestmove,ref.bestmove,fen)
      nodes += test.nodes
      engineTime += test.ms
      elapsed += test.elapsed
    }
    console.log(go,tests.length,'exact native comparisons, nodes',nodes,'engine ms',engineTime,'client ms',Math.round(elapsed))
  }
  const root = 'position fen rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1 moves '
  for (const path of ['g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1','g1f3 g8h6 f3g5 h6g4 g5f3 g4f6 f3g1']) {
    await reset(bridge)
    const result = await bridge.search(root+path,'go depth 14')
    console.log('History',result.main)
    if (path.startsWith('g1f3 g8f6')) assert.match(result.main,/score cp 0 .* pv f6g8/)
    else assert.match(result.main,/score cp -\d+/)
  }
  if (config.setup.some(s=>s.includes('SyzygyPath'))) {
    const tb = await bridge.search('position fen 8/8/8/8/8/8/4K2R/k7 w - - 0 1','go depth 10')
    console.log('Syzygy',tb.main)
    assert.match(tb.main,/ tbhits [1-9]/)
    if (process.argv.includes("--expanded")) {
      for (const fen of ["k6r/8/8/8/8/8/8/1KQR4", "5rrk/8/8/8/8/8/8/KRR5", "k6r/8/8/8/8/8/8/1KRRRR2"]) {
        await reset(bridge)
        const probe = await bridge.search("position fen " + fen + " w - - 0 1", "go depth 10")
        console.log("Syzygy", fen, probe.main)
        assert.match(probe.main, / tbhits [1-9]/)
      }
    }
  }
  const perft = await bridge.run(['setoption name UCI_Chess960 value true','position fen 1rqbkrbn/1ppppp1p/1n6/p1N3p1/8/2P4P/PP1PPPP1/1RQBKRBN w FBfb - 0 9','go perft 3'],'Nodes searched:')
  assert.equal(perft.at(-1),'Nodes searched: 14569')
  if (deep) {
    const { createServer } = await import('vite')
    const vite = await createServer({configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom'})
    try {
      const { chess960Start } = await vite.ssrLoadModule('/src/engine/chess960.ts')
      const distinct = new Set()
      let total = 0
      await direct.run(['setoption name UCI_Chess960 value true','isready'])
      for (let index = 0; index < 960; index++) {
        const fen = chess960Start(index)
        distinct.add(fen)
        const compare = c => c.run(['position fen '+fen,'go perft 3'],'Nodes searched:')
        const [a,b] = await Promise.all([compare(bridge),compare(direct)])
        assert.deepEqual(a.filter(s=>/^[a-h][1-8]|^Nodes searched:/.test(s)), b.filter(s=>/^[a-h][1-8]|^Nodes searched:/.test(s)))
        total += Number(a.at(-1).split(': ')[1])
      }
      assert.equal(total,8224968)
      assert.equal(distinct.size,960)
      console.log('All 960 app starting layouts matched at perft 3 including root move counts, total',total)
    } finally { await vite.close() }
  }
  await bridge.run(['setoption name UCI_Chess960 value false','setoption name Ponder value true','ucinewgame','isready'])
  bridge.write('position startpos')
  bridge.write('go ponder depth 10')
  await bridge.wait('info depth 10 ')
  await new Promise(ok=>setTimeout(ok,100))
  assert(!bridge.pending.some(s=>s.startsWith('bestmove ')), 'Native ponder ended before ponderhit')
  bridge.write('ponderhit')
  await bridge.wait('bestmove ')
  const play = position => '@play ' + JSON.stringify({position, go:'go movetime 150'})
  const turn = await bridge.run([play('position startpos')],'bestmove ')
  const [,,keyword,next] = turn.at(-1).split(' ')
  assert.equal(keyword,'ponder')
  const predicted = 'position startpos moves '+turn.at(-1).split(' ')[1]+' '+next
  const hit = await bridge.run([play(predicted)],'bestmove ')
  assert(hit.includes('info string Native ponder hit'))
  const miss = await bridge.run([play('position startpos')],'bestmove ')
  assert(!miss.includes('info string Native ponder hit'))
  await bridge.run(['setoption name Ponder value false','ucinewgame','isready'])
  await bridge.run(['position startpos','go infinite'],'info depth 4 ')
  await bridge.run(['stop'],'bestmove ')
  console.log('Chess960 perft, ponder hit, ponder miss, stop and restart passed')
  direct.close()
  bridge.close()
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined})
  const page = await browser.newPage()
  const errors=[], external=[], commands=[]
  page.setDefaultTimeout(25000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{
    if (req.url().startsWith('https:') || req.url().includes('.wasm')) external.push(req.url())
  })
  page.on('websocket',ws=>ws.on('framesent',({payload})=>commands.push(payload.toString())))
  await page.addInitScript(()=>{
    localStorage.setItem('webchess:analysis-settings:v1',JSON.stringify({workspaceMode:'analysis',analysisExperience:'pro',autoAnalyze:true,analyzeMode:'deep',searchDepth:12,multiPv:1,engineProfile:'lite-single-local'}))
  })
  await page.goto(app.url)
  await page.getByRole('button',{name:'Engine Lab',exact:true}).click()
  await page.getByText(meta.name+' · Native',{exact:true}).first().waitFor()
  await page.getByText('Device benchmark',{exact:true}).click()
  await page.getByRole('button',{name:'Run device benchmark'}).click()
  await page.getByText(/nodes\/s/).filter({hasText:/startup/}).first().waitFor()
  await page.getByText('Chess960 board',{exact:true}).click()
  await page.locator('.variant-board').getByRole('button',{name:'Hint'}).click()
  await page.getByText(/Stockfish suggests/).first().waitFor()
  assert(!await page.evaluate(()=>navigator.serviceWorker.controller))
  assert.deepEqual(errors,[])
  assert.deepEqual(external,[])
  console.log('Chromium native benchmark and Chess960 passed, external/WASM requests',external.length,'frames',commands.length)
  await page.close()
} finally {
  direct?.close()
  bridge?.close()
  await browser?.close()
  await app.close()
}
