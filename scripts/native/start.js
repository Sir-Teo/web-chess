// The portable bundle includes dist and ws. A source checkout can build on first use.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { base, buildName, executable, configuration } from './runtime.js'
const args=process.argv.slice(2)
if (!existsSync('dist/index.html')) {
  if (!process.env.npm_execpath) throw Error('Run npm ci and npm start in the source directory.')
  execFileSync(process.execPath,[process.env.npm_execpath,'run','build'],{stdio:'inherit'})
}
if (!process.env.STOCKFISH_NATIVE && !args.includes('--source') && !existsSync(join(base,buildName,executable))) {
  console.log('Installing the pinned official Stockfish executable and local tables…')
  await import('./install.js')
}
if (args.includes('--expanded') && !args.includes('--eco')) {
  execFileSync(process.execPath,['scripts/native/extra-tables.js'],{stdio:'inherit'})
}
const { launch }=await import('./server.js')
const config=configuration()
const app=await launch(config)
console.log(config.meta.name,config.meta.version,config.meta.tables)
console.log('Per engine limits', config.meta.threads, 'threads,', config.meta.hash, 'MB hash')
console.log('Local Web Chess',app.url)
for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>app.close())
