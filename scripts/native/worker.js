// One isolated native process per worker. No connection attempts in static builds.
const endpoint = new URL('/uci', self.location.href)
endpoint.protocol = 'ws:'
const socket = new WebSocket(endpoint, self.location.hash.slice(1))
const pending = []
let done = false
function fail() {
  if (!done) self.postMessage('__BOOT_ERROR__:Native Stockfish disconnected. Check the local launcher and retry.')
  done = true
  socket.close()
}
self.onmessage = ({data}) => {
  if (done) return
  if (data === 'quit') {
    done = true
    socket.close()
    self.close()
  } else if (socket.readyState === WebSocket.OPEN) socket.send(data)
  else pending.push(data)
}
socket.onopen = () => {
  for (const command of pending.splice(0)) socket.send(command)
}
socket.onmessage = event => self.postMessage(event.data)
socket.onerror = socket.onclose = fail
