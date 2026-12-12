// Direct console access for the owner, including commands that touch files.
import { spawn } from 'node:child_process'
import { configuration } from './runtime.js'
const { bin, setup } = configuration()
const engine = spawn(bin, [], {stdio:['pipe','inherit','inherit']})
for (const command of setup) engine.stdin.write(command+'\n')
process.stdin.pipe(engine.stdin)
engine.stdin.on('error', error => { if (error.code !== 'EPIPE') throw error })
engine.once('exit', code => {
  process.stdin.unpipe(engine.stdin)
  process.stdin.pause()
  process.exitCode = code ?? 1
})
