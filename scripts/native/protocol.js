// File names, executable paths and NUMA policy belong to the launch environment.
// The browser can submit one bounded UCI command per message.
const moves = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const limits = {
  'Threads': [1, 1024], 'Hash': [1, 33554432], 'MultiPV': [1, 256], 'Skill Level': [0, 20],
  'Move Overhead': [0, 5000], 'nodestime': [0, 10000], 'UCI_Elo': [1320, 3190],
  'SyzygyProbeDepth': [1, 100], 'SyzygyProbeLimit': [0, 7],
}
function allowedOption(line, meta) {
  if (line === 'setoption name Clear Hash') return true
  const match = /^setoption name (.+?) value (\S+)$/.exec(line)
  if (!match) return false
  const [, name, value] = match
  if (['Ponder','UCI_Chess960','UCI_LimitStrength','UCI_ShowWDL','Syzygy50MoveRule'].includes(name)) return /^(true|false)$/.test(value)
  if (!Object.hasOwn(limits,name) || !/^\d{1,9}$/.test(value)) return false
  const [lo,hi] = limits[name]
  const max = name === 'Threads' ? meta.threads : name === 'Hash' ? meta.hash : hi
  return +value >= lo && +value <= max
}
export function permitted(line, meta) {
  if (!line || line.length > 65536 || /[^\x20-\x7e]/.test(line)) return false
  if (/^(uci|isready|ucinewgame|stop|ponderhit|quit|d|eval|compiler|flip|help|license)$/.test(line)) return true
  if (line.startsWith('setoption ')) return allowedOption(line, meta)
  if (/^position (startpos|fen [prnbqkPRNBQK1-8/]+ [wb] [a-hA-HKQkq-]+ (-|[a-h][36])( \d{1,8} \d{1,8})?)( moves( [a-h][1-8][a-h][1-8][qrbn]?)+)?$/.test(line)) return true
  if (line.startsWith('go ')) {
    const words = line.split(' ')
    for (let i=1;i<words.length;i++) {
      const k = words[i]
      if (k === 'ponder' || k === 'infinite') continue
      if (k === 'searchmoves') return i+1 < words.length && words.slice(i+1).every(m => moves.test(m))
      if (!/^(wtime|btime|winc|binc|movestogo|depth|mate|nodes|movetime|perft)$/.test(k)) return false
      const n = words[++i]
      if (!/^\d{1,12}$/.test(n) || (+n > 2147483647 && k !== 'nodes') || (k === 'perft' && (+n < 1 || +n > 7))) return false
    }
    return true
  }
  return false
}

// Manage a single stdin/stdout pair. During speculative search, consume every
// reply locally until ponderhit. A miss must drain bestmove before reusing stdin.
export class Session {
  queue = []
  state = 'idle'
  predicted = ''
  activePlay = null
  constructor(meta, write, emit) {
    this.meta = meta
    this.write = write
    this.emit = emit
  }
  input(raw) {
    let cmd = raw
    if (raw.startsWith('@play ')) {
      const { position, go } = JSON.parse(raw.slice(6))
      if (typeof position !== 'string' || typeof go !== 'string' ||
          !position.startsWith('position ') || !/^go (movetime|wtime) /.test(go) ||
          !permitted(position,this.meta) || !permitted(go,this.meta)) throw Error('Invalid play request')
      cmd = { position, go }
    } else if (!permitted(raw, this.meta)) throw Error('Unsupported native command or resource limit')
    if (this.queue.length > 256) throw Error('Native engine queue is full')
    this.queue.push(cmd)
    this.flush()
  }
  flush() {
    while (this.queue.length) {
      if (this.state === 'draining') return
      const cmd = this.queue[0]
      if (this.state === 'ponder') {
        if (typeof cmd === 'object' && cmd.position === this.predicted && cmd.go.split(' ')[1] === this.ponderMode) {
          this.queue.shift()
          this.state = 'search'
          this.activePlay = cmd
          this.write('ponderhit')
          this.emit('info string Native ponder hit')
          continue
        }
        this.state = 'draining'
        this.write('stop')
        return
      }
      if (this.state === 'search' && !['isready','ponderhit','stop','quit'].includes(cmd)) {
        if (!this.stopping) {
          this.write('stop')
          this.stopping = true
          this.activePlay = null
        }
        return
      }
      this.queue.shift()
      if (typeof cmd === 'object') {
        this.activePlay = cmd
        this.state = 'search'
        this.write(cmd.position)
        this.write(cmd.go)
      } else {
        if (cmd === 'stop') {
          this.activePlay = null
          this.stopping = true
        }
        if (cmd.startsWith('go ')) {
          this.state = 'search'
          this.stopping = false
        }
        this.write(cmd)
      }
    }
  }
  output(line) {
    const hidden = this.state === 'ponder' || this.state === 'draining'
    if (!hidden || line.includes('CRITICAL ERROR')) this.emit(line)
    if (!line.startsWith('bestmove ') && !line.startsWith('Nodes searched:')) return
    const turn = this.activePlay
    this.activePlay = null
    this.state = 'idle'
    this.stopping = false
    const [,move,word,prediction] = line.split(' ')
    if (turn && !this.queue.length && word === 'ponder' && moves.test(move) && moves.test(prediction)) {
      this.predicted = turn.position + (turn.position.includes(' moves ') ? ' ' : ' moves ') + move + ' ' + prediction
      this.ponderMode = turn.go.split(' ')[1]
      this.state = 'ponder'
      this.write(this.predicted)
      this.write(turn.go.replace('go ','go ponder '))
    }
    this.flush()
  }
}
