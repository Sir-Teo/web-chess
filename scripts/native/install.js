// Pin both the archive and its NNUE. No download ever happens at play time.
import { statSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { basename, join } from 'node:path'
import { base, buildName, checkNetwork, executable, sha } from './runtime.js'
import builds from './builds.json' with { type: 'json' }
import tables from './tables.json' with { type: 'json' }

const build = builds[buildName]
const os = { win32:'windows', darwin:'macos', linux:'linux' }[process.platform]
const arch = process.arch === 'x64' ? 'x86-64' : process.arch
const asset = 'stockfish-' + os + (os === 'macos' ? '' : '-' + arch) + '-universal.' + (os === 'windows' ? 'zip' : 'tar.gz')
if (!build.archives[asset]) throw Error('No official pinned build for this system. See docs/native.md for source builds.')
mkdirSync(base, { recursive:true })
const tmp = mkdtempSync(join(base, 'install-'))
function download(url, target, digest) {
  execFileSync('curl', ['--proto','=https','--proto-redir','=https','--fail','--silent','--show-error','--location','--retry','2','--max-time','240','--output',target,url])
  if (sha(readFileSync(target)) !== digest) throw Error('Download checksum mismatch for ' + basename(target))
}
try {
  const target = join(base, buildName)
  mkdirSync(target, {recursive:true})
  const archive = process.env.STOCKFISH_ARCHIVE || join(tmp, asset)
  console.log('Checking', build.tag, asset)
  if (process.env.STOCKFISH_ARCHIVE) {
    if (sha(readFileSync(archive)) !== build.archives[asset]) throw Error('Archive checksum mismatch')
  } else {
    download(`https://github.com/official-stockfish/Stockfish/releases/download/${build.tag}/${asset}`, archive, build.archives[asset])
  }
  // The Windows inbox tar also understands zip.
  execFileSync('tar', ['-xf',archive,'-C',tmp])
  const candidate = readdirSync(tmp, {recursive:true}).find(name => [asset.replace(/\.(zip|tar.gz)$/, os === 'windows' ? '.exe' : ''),executable].includes(basename(name)) && statSync(join(tmp,name)).isFile())
  if (!candidate) throw Error('No executable found in pinned archive')
  const file = join(tmp,candidate)
  const image = readFileSync(file)
  checkNetwork(image, build)
  chmodSync(file, 0o755)
  renameSync(file, join(target, executable))
  writeFileSync(join(target,'sha256'),sha(image)+'\n')
  console.log('Verified native executable and NNUE',build.network)
  if (!process.argv.includes('--no-tables')) {
    const dir = join(base,'syzygy')
    mkdirSync(dir,{recursive:true})
    for (const [name,digest] of Object.entries(tables.files)) {
      const dest = join(dir,name)
      if (existsSync(dest) && sha(readFileSync(dest)) === digest) continue
      const staged = join(tmp,name)
      download(`https://raw.githubusercontent.com/niklasf/python-chess/${tables.commit}/data/syzygy/regular/${name}`, staged, digest)
      renameSync(staged,dest)
    }
    console.log('Verified 35 three- and four-piece WDL/DTZ pairs.')
  }
} finally {
  rmSync(tmp,{recursive:true,force:true})
}
