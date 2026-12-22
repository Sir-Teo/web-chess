// Build a pinned upstream tree in a disposable checkout. Never change the
// caller's Stockfish checkout and never replace the official binary.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { base, buildName, checkNetwork, executable, sha } from './runtime.js'
import { download } from './download.js'
import builds from './builds.json' with { type: 'json' }
const build = builds[buildName]
mkdirSync(base,{recursive:true})
const temp = mkdtempSync(join(base,'compile-'))
const target = join(base,buildName+'-source')
const repo = process.env.STOCKFISH_REPO || 'https://github.com/official-stockfish/Stockfish.git'
const jobs = process.env.JOBS || '2'
if (!/^[1-9]\d?$/.test(jobs)) throw Error('Set JOBS to an integer from 1 to 99')
try {
  const git = (...args) => execFileSync('git',args,{cwd:temp,encoding:'utf8'})
  git('init','-q')
  git('fetch','-q','--depth=1',repo,build.commit)
  git('checkout','-q','--detach','FETCH_HEAD')
  if (git('rev-parse','HEAD').trim() !== build.commit) throw Error('Wrong source revision')
  const src=join(temp,'src')
  const net=join(src,'nn-'+build.network.slice(0,12)+'.nnue')
  if (process.env.STOCKFISH_NET_FILE) {
    const bytes=readFileSync(process.env.STOCKFISH_NET_FILE)
    if (sha(bytes)!==build.network) throw Error('Untrusted weights')
    writeFileSync(net,bytes)
  } else {
    // The installed binary carries the network. Without one, take it from
    // Stockfish's network server; the pinned digest decides either way.
    const installed=join(base,buildName,executable)
    if (existsSync(installed)) writeFileSync(net,checkNetwork(readFileSync(installed),build))
    else download(`https://tests.stockfishchess.org/api/nn/nn-${build.network.slice(0,12)}.nnue`,net,build.network)
  }
  execFileSync('make',['-j'+jobs,process.argv.includes('--pgo')?'profile-build':'build','ARCH=native'],{cwd:src,stdio:'inherit'})
  const compiled=join(src,executable)
  const image=readFileSync(compiled)
  checkNetwork(image,build)
  mkdirSync(target,{recursive:true})
  renameSync(compiled,join(target,executable))
  writeFileSync(join(target,'sha256'),sha(image)+'\n')
  console.log('Built',build.commit,'NNUE',build.network,'SHA256',sha(image))
} finally {
  rmSync(temp,{recursive:true,force:true})
}
