import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFileSync, statSync, createReadStream } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { WebSocketServer } from 'ws'
import { configuration } from './runtime.js'
import { Session } from './protocol.js'

const types = {'.html':'text/html', '.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.ico':'image/x-icon','.txt':'text/plain','.mp3':'audio/mpeg','.webp':'image/webp','.wav':'audio/wav'}
const host = '127.0.0.1'
const prefix = '/web-chess/'

export async function launch(config = configuration(), port = Number(process.env.PORT ?? 4174)) {
  const root = resolve('dist')
  const nonce = randomBytes(32).toString('hex')
  const info = JSON.stringify({...config.meta, nonce}).replaceAll('<','\\u003c')
  // Vite replaces hashed asset names on each build. A running launcher must
  // serve the current HTML even when a new dist was built after it started.
  const renderIndex = () => readFileSync(resolve(root,'index.html'),'utf8').replace('<head>',`<head><script>window.__webChessNative=${info}</script>`)
  if (!renderIndex().includes(nonce)) throw Error('Build the app first with npm run build.')
  const worker = readFileSync(new URL('worker.js',import.meta.url))
  let address
  const server = createServer((req,res) => {
    const end = (status,body='') => { res.writeHead(status); res.end(body) }
    if (req.headers.host !== address || !['GET','HEAD'].includes(req.method)) return end(403)
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Cross-Origin-Opener-Policy','same-origin')
    res.setHeader('Cross-Origin-Embedder-Policy','require-corp')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',`connect-src 'self' ws://${address} blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'`)
    let path
    try { path = decodeURIComponent(new URL(req.url,'http://'+address).pathname) } catch {return end(400)}
    if (path === '/' || path === '/web-chess') { res.setHeader('Location',prefix); return end(302) }
    if (!path.startsWith(prefix)) return end(404)
    const name = path.slice(prefix.length) || 'index.html'
    const file = resolve(root,name)
    if (!file.startsWith(root+sep) || /[\0\\:]/.test(name)) return end(403)
    res.setHeader('Content-Type',types[extname(file)] || 'application/octet-stream')
    if (name === 'index.html') {
      try {
        const html = renderIndex()
        if (html.includes(nonce)) return end(200,html)
      } catch { /* A rebuild may briefly remove dist. */ }
      return end(503,'The local build is being replaced. Reload after the build completes.')
    }
    if (name === 'native-worker.js') return end(200,worker)
    if (name === 'sw.js' || !statSync(file,{throwIfNoEntry:false})?.isFile()) return end(404)
    createReadStream(file).on('error',()=>res.destroy()).pipe(res)
  })

  const wss = new WebSocketServer({noServer:true,maxPayload:131072,perMessageDeflate:false})
  server.on('upgrade',(req,socket,head) => {
    if (req.url !== '/uci' || req.headers.host !== address || req.headers.origin !== 'http://'+address ||
        req.headers['sec-websocket-protocol'] !== nonce || wss.clients.size >= 10) return socket.destroy()
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws))
  })
  wss.on('connection',ws => {
    const child = spawn(config.bin, [], {stdio:['pipe','pipe','inherit'],windowsHide:true})
    const send = line => {
      if (ws.readyState === 1) {
        if (ws.bufferedAmount > 8*1024*1024) ws.terminate()
        else ws.send(line)
      }
    }
    function fail() {
      send('__BOOT_ERROR__:Native engine stopped. Check the native launcher.')
      ws.close(1011)
    }
    const session = new Session(config.meta, command => child.stdin.write(command+'\n'),send)
    child.stdin.on('error',fail)
    child.on('error',fail)
    child.on('exit',()=>{ if (ws.readyState === 1) fail() })
    ws.on('error',()=>ws.terminate())
    ws.once('close',()=>{
      child.stdin.destroy()
      child.kill()
      const force = setTimeout(()=>child.kill('SIGKILL'),1500)
      force.unref()
      child.once('exit',()=>clearTimeout(force))
    })
    const reader = createInterface({input:child.stdout,crlfDelay:Infinity})
    reader.on('line',line => {
      // Hide write-capable file options. The launcher owns them.
      if (/^option name (Debug Log File|NumaPolicy|SyzygyPath) /.test(line)) return
      for (const [name,cap] of [['Threads',config.meta.threads],['Hash',config.meta.hash]]) {
        if (line.startsWith('option name '+name+' ')) line = line.replace(/ max \d+$/, ' max '+cap)
      }
      if (line.startsWith('option name EvalFile ')) line = 'option name EvalFile type string default nn-'+config.meta.network.slice(0,12)+'.nnue'
      session.output(line)
    })
    for (const command of config.setup) child.stdin.write(command+'\n')
    ws.on('message',(data,binary) => {
      try {
        if (binary) throw Error('Only UCI text is supported')
        session.input(data.toString())
      } catch (error) {
        send('__BOOT_ERROR__:'+error.message)
        ws.close(1008)
      }
    })
  })
  await new Promise((ok,fail)=>server.once('error',fail).listen(port,host,ok))
  address = host + ':' + server.address().port
  return {
    url:'http://'+address+prefix,
    clients:wss.clients,
    async close(){
      for (const ws of wss.clients) ws.terminate()
      wss.close()
      await new Promise(ok=>{server.close(ok);server.closeAllConnections()})
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = configuration()
  const app = await launch(config)
  console.log(config.meta.name,config.meta.version,config.meta.tables)
  console.log('Local Web Chess',app.url)
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>app.close())
}
