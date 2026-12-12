// Paired games against a direct instance of the exact same executable.
// Intended to find bridge errors, time losses and illegal moves, not estimate Elo.
import { Chess } from 'chess.js'
import { configuration } from './runtime.js'
import { client } from './client.js'
import { launch } from './server.js'
const config = configuration()
const app = await launch(config,0)
const opens = [
  'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6',
  'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7',
  'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4',
  'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6',
]
function setting(name,fallback) {
  const n=Number(process.env[name] ?? fallback)
  if (!Number.isSafeInteger(n) || n<1) throw Error('Expected a positive integer '+name)
  return n
}
const base=setting('MATCH_MS',2500), inc=setting('MATCH_INCREMENT',30)
const pairs=setting('MATCH_PAIRS',4)
const total = {W:0,D:0,L:0,flags:0,capped:0}
let a,b
try {
  a=await client(config,app)
  b=await client(config)
  console.log(JSON.stringify({version:config.meta.version,base,inc,pairs,threads:1,hash:16}))
  for (let i=0;i<pairs;i++) for(const side of ['w','b']) {
    await Promise.all([a,b].map(c=>c.run(['ucinewgame','isready'])))
    const game=new Chess(), history=opens[i%opens.length].split(' ')
    for(const move of history) game.move(move)
    const clock={w:base,b:base}
    let flag
    while(!game.isGameOver() && history.length<300) {
      const turn=game.turn()
      const player=turn===side?a:b
      const result=await player.search('position startpos moves '+history.join(' '),`go wtime ${Math.floor(clock.w)} btime ${Math.floor(clock.b)} winc ${inc} binc ${inc}`)
      clock[turn]-=result.elapsed
      if(clock[turn]<=0){ flag=turn;total.flags++;break }
      const move=result.bestmove.split(' ')[1]
      game.move(move)
      history.push(move)
      clock[turn]+=inc
    }
    const loser=flag ?? (game.isCheckmate()?game.turn():undefined)
    if(!flag && !game.isGameOver()) total.capped++
    const outcome=loser===undefined?'D':loser===side?'L':'W'
    total[outcome]++
    console.log(JSON.stringify({pair:i+1,side,outcome,flag,clock,plies:history.length,moves:history.join(' ')}))
  }
  console.log(JSON.stringify(total))
} finally {
  a?.close()
  b?.close()
  await app.close()
}
