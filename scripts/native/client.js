// Shared regression harness. Each command is awaited through its actual
// acknowledgement, including bestmove after a cancellation.
import { createInterface } from 'node:readline'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import assert from 'node:assert/strict'

export async function client(config, app) {
  let write, close, source, event
  if (app) {
    const page = await (await fetch(app.url)).text()
    const nonce = page.match(/"nonce":"([a-f0-9]+)"/)?.[1]
    const origin = new URL(app.url).origin
    const ws = new WebSocket(origin.replace('http:','ws:')+'/uci',nonce,{origin})
    await once(ws,'open')
    source = ws
    event = 'message'
    write = line => ws.send(line)
    close = () => ws.close()
  } else {
    const child = spawn(config.bin,[],{stdio:['pipe','pipe','inherit']})
    source = createInterface({input:child.stdout})
    event = 'line'
    write = line => child.stdin.write(line+'\n')
    close = () => child.kill()
    config.setup.forEach(write)
  }
  const lines = []
  let check
  source.on(event,raw=>{ lines.push(raw.toString()); check?.() })
  const wait = (until,timeout=45000) => new Promise((ok,fail)=>{
    const timer = setTimeout(()=>fail(Error(`Deadline for ${until}: ${lines.slice(-3)}`)),timeout)
    check = () => {
      const i = lines.findIndex(s=>s.startsWith(until) || s.startsWith('__BOOT_ERROR__'))
      if (i<0) return
      check = null
      clearTimeout(timer)
      const chunk=lines.splice(0,i+1)
      if (chunk.at(-1).startsWith('__BOOT_ERROR__')) fail(Error(chunk.at(-1)))
      else ok(chunk)
    }
    check()
  })
  const run = async (commands, until='readyok') => {
    for (const command of commands) write(command)
    return wait(until)
  }
  const search = async (position,go) => {
    const start = performance.now()
    const output = await run([position,go],'bestmove ')
    const elapsed = performance.now()-start
    const bestmove = output.at(-1)
    const info = output.findLast(s=>s.includes(' score ') && s.includes(' pv ') && s.includes(' multipv 1 '))
    assert(info,bestmove)
    const main = info.replace(/ (time|nps) \d+/g,'')
    return { bestmove, main, elapsed, ms: +info.match(/ time (\d+)/)[1], nodes: +info.match(/ nodes (\d+)/)[1] }
  }
  try {
    const uci = await run(['uci'],'uciok')
    assert(uci.includes('id name '+config.meta.name))
    await run(['setoption name Threads value 1','setoption name Hash value 16','setoption name UCI_ShowWDL value true','isready'])
    return { run, search, write, wait, close, uci, pending: lines }
  } catch (error) {
    close()
    throw error
  }
}
