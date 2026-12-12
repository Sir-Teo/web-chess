import { readFileSync } from 'node:fs'
import { configuration } from './runtime.js'
import { client } from './client.js'
import { launch } from './server.js'
const config = configuration()
const app = await launch(config,0)
let bridge, direct
try {
  bridge = await client(config,app)
  direct = await client(config)
  const positions = readFileSync('tests/engine/stockfish19-positions.txt','utf8').trim().split('\n')
  const totals = { direct:0, bridge:0, moves:0, count:0 }
  for(const agent of [bridge,direct]) await agent.search('position startpos','go nodes 100000')
  for (const [index,fen] of positions.entries()) {
    const result={}
    for(const label of index % 2 ? ['direct','bridge'] : ['bridge','direct']) {
      const agent=label==='direct'?direct:bridge
      await agent.run(['ucinewgame','isready'])
      result[label]=await agent.search('position fen '+fen,'go movetime 500')
      totals[label]+=result[label].nodes
    }
    totals.count++
    if(result.direct.bestmove.split(' ')[1]===result.bridge.bestmove.split(' ')[1]) totals.moves++
    console.log(JSON.stringify({fen,...result}))
  }
  console.log(JSON.stringify({...totals,relativeNodes:totals.bridge/totals.direct}))
} finally {
  bridge?.close()
  direct?.close()
  await app.close()
}
